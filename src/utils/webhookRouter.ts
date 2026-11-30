import {
  IncidentAlert,
  Vehicle,
  WebhookRule,
  WebhookDeliveryLog,
  ThreatSeverity,
} from '../types/telematics';

const WEBHOOK_RULES_KEY = 'telematicsshield_webhook_rules_v1';

const SEVERITY_RANK: Record<ThreatSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export const DEFAULT_WEBHOOK_RULES: WebhookRule[] = [
  {
    id: 'wh_slack_cargo',
    name: 'High-Value Cargo Theft Escalation',
    channel: 'Slack',
    endpoint_url: 'https://hooks.slack.com/services/T000/B000/DEMO-CARGO-SOC',
    enabled: true,
    min_severity: 'high',
    min_cargo_value_usd: 500000,
    live_post: false,
  },
  {
    id: 'wh_pagerduty_crit',
    name: 'Critical RF Jamming / Spoofing Pager',
    channel: 'PagerDuty',
    endpoint_url: 'https://events.pagerduty.com/v2/enqueue',
    enabled: true,
    min_severity: 'critical',
    min_cargo_value_usd: 0,
    live_post: false,
  },
  {
    id: 'wh_teams_eld',
    name: 'FMCSA ELD Tamper Compliance Channel',
    channel: 'Microsoft Teams',
    endpoint_url: 'https://outlook.office.com/webhook/DEMO-COMPLIANCE',
    enabled: false,
    min_severity: 'medium',
    min_cargo_value_usd: 250000,
    live_post: false,
  },
];

export function loadWebhookRulesFromStorage(): WebhookRule[] {
  try {
    const raw = window.localStorage.getItem(WEBHOOK_RULES_KEY);
    if (!raw) return DEFAULT_WEBHOOK_RULES;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as WebhookRule[])
      : DEFAULT_WEBHOOK_RULES;
  } catch {
    return DEFAULT_WEBHOOK_RULES;
  }
}

export function saveWebhookRulesToStorage(rules: WebhookRule[]): void {
  try {
    window.localStorage.setItem(WEBHOOK_RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function buildWebhookPayload(
  rule: WebhookRule,
  alert: IncidentAlert,
  vehicle: Vehicle
): Record<string, unknown> {
  return {
    source: 'TelematicsShield Cyber-Physical SOC',
    channel: rule.channel,
    rule_name: rule.name,
    timestamp_utc: new Date().toISOString(),
    severity: alert.severity.toUpperCase(),
    threat_type: alert.threat_type,
    vehicle: {
      id: vehicle.id,
      name: vehicle.name,
      vin: vehicle.vin,
      corridor: vehicle.corridor,
      driver: vehicle.driver_name,
      cargo_type: vehicle.cargo_type,
      cargo_value_usd: vehicle.cargo_value_usd,
    },
    telemetry_proof: {
      wheel_speed_kmh: vehicle.current_telemetry.engine.wheel_speed_kmh,
      gps_speed_kmh: vehicle.current_telemetry.engine.speed_gps_kmh,
      kinematic_delta: alert.kinematic_delta,
      hdop: vehicle.current_telemetry.location.hdop,
      satellites_visible: vehicle.current_telemetry.location.satellites_visible,
    },
    headline: alert.headline,
    recommended_sop: alert.sop_actions,
  };
}

export function createWebhookDeliveryLogs(
  alert: IncidentAlert,
  vehicle: Vehicle,
  rules: WebhookRule[],
  onLiveResult?: (logId: string, finalStatus: 'dispatched' | 'failed') => void
): WebhookDeliveryLog[] {
  const logs: WebhookDeliveryLog[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (SEVERITY_RANK[alert.severity] < SEVERITY_RANK[rule.min_severity]) continue;
    if (vehicle.cargo_value_usd < rule.min_cargo_value_usd) continue;

    const payload = buildWebhookPayload(rule, alert, vehicle);
    const logId = `whlog_${rule.id}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    const logEntry: WebhookDeliveryLog = {
      id: logId,
      rule_id: rule.id,
      rule_name: rule.name,
      channel: rule.channel,
      vehicle_id: vehicle.id,
      alert_headline: alert.headline,
      timestamp_utc: new Date().toISOString(),
      status: rule.live_post ? 'dispatched' : 'simulated',
      payload_preview: JSON.stringify(payload, null, 2),
    };

    if (rule.live_post && rule.endpoint_url.startsWith('http')) {
      fetch(rule.endpoint_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then((res) => {
          onLiveResult?.(logId, res.ok ? 'dispatched' : 'failed');
        })
        .catch(() => {
          onLiveResult?.(logId, 'failed');
        });
    }

    logs.push(logEntry);
  }

  return logs;
}
