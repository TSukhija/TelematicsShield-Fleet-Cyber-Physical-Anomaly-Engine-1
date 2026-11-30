import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  DollarSign,
  ShieldCheck,
  BellRing,
  Plus,
  Trash2,
  Send,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  Vehicle,
  IncidentAlert,
  WebhookRule,
  WebhookDeliveryLog,
  WebhookChannel,
  ThreatSeverity,
} from '../../types/telematics';

interface RiskAndWebhooksPanelProps {
  vehicles: Vehicle[];
  alerts: IncidentAlert[];
  webhookRules: WebhookRule[];
  webhookLogs: WebhookDeliveryLog[];
  onAddRule: (rule: Omit<WebhookRule, 'id'>) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onSendTestWebhook: (ruleId: string) => void;
}

export const RiskAndWebhooksPanel: React.FC<RiskAndWebhooksPanelProps> = ({
  vehicles,
  alerts,
  webhookRules,
  webhookLogs,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onSendTestWebhook,
}) => {
  const [ruleName, setRuleName] = useState('');
  const [channel, setChannel] = useState<WebhookChannel>('Slack');
  const [endpointUrl, setEndpointUrl] = useState('https://hooks.slack.com/services/DEMO/SOC/ALERT');
  const [minSeverity, setMinSeverity] = useState<ThreatSeverity>('high');
  const [minCargoValueUsd, setMinCargoValueUsd] = useState<number>(250000);
  const [livePost, setLivePost] = useState<boolean>(false);

  const totalCargoUsd = useMemo(
    () => vehicles.reduce((acc, v) => acc + v.cargo_value_usd, 0),
    [vehicles]
  );

  const compromisedCargoUsd = useMemo(
    () =>
      vehicles
        .filter((v) => v.status !== 'Normal')
        .reduce((acc, v) => acc + v.cargo_value_usd, 0),
    [vehicles]
  );

  const eldCompliancePct = useMemo(() => {
    if (alerts.length === 0) return 100;
    const handled = alerts.filter(
      (a) => a.is_acknowledged || (a.completed_sops?.length ?? 0) > 0 || a.case_status === 'Resolved'
    ).length;
    return Math.round((handled / alerts.length) * 100);
  }, [alerts]);

  const corridorData = useMemo(() => {
    const map = new Map<string, { corridor: string; safeCargoK: number; riskCargoK: number; threats: number }>();

    for (const v of vehicles) {
      const shortCorridor = v.corridor.split(' ')[0] || v.corridor;
      const entry = map.get(shortCorridor) ?? {
        corridor: shortCorridor,
        safeCargoK: 0,
        riskCargoK: 0,
        threats: 0,
      };
      const valueK = Math.round(v.cargo_value_usd / 1000);
      if (v.status === 'Normal') {
        entry.safeCargoK += valueK;
      } else {
        entry.riskCargoK += valueK;
        entry.threats += 1;
      }
      map.set(shortCorridor, entry);
    }

    return Array.from(map.values());
  }, [vehicles]);

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    onAddRule({
      name: ruleName.trim(),
      channel,
      endpoint_url: endpointUrl.trim(),
      enabled: true,
      min_severity: minSeverity,
      min_cargo_value_usd: minCargoValueUsd,
      live_post: livePost,
    });
    setRuleName('');
  };

  return (
    <div className="space-y-6">
      {/* Executive ROI & Cargo Exposure Summary */}
      <div className="bg-editorial-surface rounded-3xl border border-editorial-border p-5 shadow-soft-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-editorial-border-subtle">
          <div>
            <h2 className="font-serif font-bold text-xl text-editorial-ink">
              Executive Cargo Risk, Compliance & ROI Analytics
            </h2>
            <p className="text-xs text-editorial-ink-secondary mt-0.5">
              Corridor exposure breakdown, FMCSA ELD tamper readiness, and theft-interception economics.
            </p>
          </div>
          <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-sage-50 text-sage-800 border border-sage-200 font-semibold w-fit">
            Protected Freight: ${(totalCargoUsd / 1000000).toFixed(2)}M
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
          <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
            <div className="flex items-center justify-between text-editorial-ink-muted text-xs mb-1.5">
              <span className="uppercase font-medium">Total Monitored Cargo</span>
              <DollarSign className="w-4 h-4 text-sage-700" />
            </div>
            <div className="text-2xl font-serif font-bold text-editorial-ink">
              ${(totalCargoUsd / 1000000).toFixed(2)}M
            </div>
            <div className="text-[11px] text-editorial-ink-muted mt-0.5">
              Across {vehicles.length} active heavy transits
            </div>
          </div>

          <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
            <div className="flex items-center justify-between text-terracotta-700 text-xs mb-1.5">
              <span className="uppercase font-medium">Intercepted Risk Exposure</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="text-2xl font-serif font-bold text-terracotta-700">
              ${(compromisedCargoUsd / 1000000).toFixed(2)}M
            </div>
            <div className="text-[11px] text-terracotta-700/80 mt-0.5">
              Flagged by kinematic validation
            </div>
          </div>

          <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
            <div className="flex items-center justify-between text-sage-700 text-xs mb-1.5">
              <span className="uppercase font-medium">ELD Audit Readiness</span>
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="text-2xl font-serif font-bold text-sage-700">{eldCompliancePct}%</div>
            <div className="text-[11px] text-editorial-ink-muted mt-0.5">
              Incidents triaged with SOP audit trail
            </div>
          </div>

          <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
            <div className="flex items-center justify-between text-editorial-ink-muted text-xs mb-1.5">
              <span className="uppercase font-medium">Active Alert Routes</span>
              <TrendingUp className="w-4 h-4 text-ochre-700" />
            </div>
            <div className="text-2xl font-serif font-bold text-editorial-ink">
              {webhookRules.filter((r) => r.enabled).length} / {webhookRules.length}
            </div>
            <div className="text-[11px] text-editorial-ink-muted mt-0.5">
              {webhookLogs.length} webhook payloads logged
            </div>
          </div>
        </div>

        {/* Corridor Cargo Exposure Chart */}
        <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
          <h3 className="font-serif font-bold text-sm text-editorial-ink mb-3">
            Cargo Value & Threat Exposure by Logistics Corridor ($ USD Thousands)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={corridorData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D8" />
                <XAxis dataKey="corridor" tick={{ fontSize: 11, fill: '#544E48' }} />
                <YAxis tick={{ fontSize: 11, fill: '#544E48' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2DDD4',
                    borderRadius: '14px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="safeCargoK" name="Protected Cargo ($K)" fill="#43654C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="riskCargoK" name="At-Risk Cargo ($K)" fill="#C2593F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Automated Webhook Routing & Payload Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Webhook Rules & Creator */}
        <div className="bg-editorial-surface rounded-3xl border border-editorial-border p-5 shadow-soft-sm">
          <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-editorial-border-subtle">
            <BellRing className="w-4 h-4 text-terracotta-600" />
            <div>
              <h3 className="font-serif font-bold text-base text-editorial-ink">
                Automated Alert Webhook Routing Rules
              </h3>
              <p className="text-xs text-editorial-ink-secondary">
                Route high-severity anomalies to Slack, Teams, or PagerDuty based on cargo exposure.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 mb-5">
            {webhookRules.map((rule) => (
              <div
                key={rule.id}
                className="p-3 rounded-2xl bg-editorial-surface-warm border border-editorial-border-subtle flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                        rule.enabled
                          ? 'bg-sage-100 text-sage-800 border-sage-300'
                          : 'bg-editorial-surface text-editorial-ink-muted border-editorial-border'
                      }`}
                    >
                      {rule.enabled ? 'ACTIVE' : 'PAUSED'}
                    </button>
                    <span className="font-serif font-bold text-xs text-editorial-ink">
                      {rule.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSendTestWebhook(rule.id)}
                      className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-editorial-surface hover:bg-editorial-surface-muted border border-editorial-border text-[11px] font-semibold text-editorial-ink"
                    >
                      <Send className="w-3 h-3" />
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      className="p-1.5 rounded-xl text-editorial-ink-muted hover:text-terracotta-700 hover:bg-terracotta-50"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-editorial-ink-secondary font-mono flex flex-wrap gap-x-3 gap-y-1">
                  <span>{rule.channel}</span>
                  <span>Min Severity: {rule.min_severity.toUpperCase()}</span>
                  <span>Cargo &ge; ${(rule.min_cargo_value_usd / 1000).toFixed(0)}K</span>
                  <span>Mode: {rule.live_post ? 'Live HTTP POST' : 'Dry-Run Preview'}</span>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateRule}
            className="p-4 rounded-2xl bg-editorial-surface-warm border border-editorial-border space-y-3 text-xs"
          >
            <div className="font-serif font-bold text-sm text-editorial-ink">
              Add New Routing Rule
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                id="wh-rule-name"
                name="webhookRuleName"
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder="Rule name (e.g., Cold-Chain Spoof Alert)"
                className="bg-editorial-surface px-3 py-1.5 rounded-xl border border-editorial-border text-editorial-ink"
              />
              <select
                id="wh-rule-channel"
                name="webhookChannel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as WebhookChannel)}
                className="bg-editorial-surface px-3 py-1.5 rounded-xl border border-editorial-border text-editorial-ink"
              >
                <option value="Slack">Slack</option>
                <option value="Microsoft Teams">Microsoft Teams</option>
                <option value="PagerDuty">PagerDuty</option>
                <option value="Custom Webhook">Custom Webhook</option>
              </select>
              <input
                id="wh-rule-url"
                name="webhookEndpointUrl"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://hooks.example.com/..."
                className="sm:col-span-2 bg-editorial-surface px-3 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
              />
              <select
                id="wh-rule-severity"
                name="webhookMinSeverity"
                value={minSeverity}
                onChange={(e) => setMinSeverity(e.target.value as ThreatSeverity)}
                className="bg-editorial-surface px-3 py-1.5 rounded-xl border border-editorial-border text-editorial-ink"
              >
                <option value="low">Min Severity: Low</option>
                <option value="medium">Min Severity: Medium</option>
                <option value="high">Min Severity: High</option>
                <option value="critical">Min Severity: Critical</option>
              </select>
              <input
                id="wh-rule-cargo"
                name="webhookMinCargo"
                type="number"
                min={0}
                step={50000}
                value={minCargoValueUsd}
                onChange={(e) => setMinCargoValueUsd(Number(e.target.value))}
                placeholder="Min Cargo USD"
                className="bg-editorial-surface px-3 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center space-x-2 text-editorial-ink-secondary cursor-pointer">
                <input
                  id="wh-rule-live"
                  name="webhookLivePost"
                  type="checkbox"
                  checked={livePost}
                  onChange={(e) => setLivePost(e.target.checked)}
                  className="accent-sage-700"
                />
                <span>Send live HTTP POST (uncheck for safe dry-run)</span>
              </label>

              <button
                type="submit"
                className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-2xl bg-editorial-ink text-editorial-surface font-semibold hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Rule</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Live Webhook Delivery & Payload Log */}
        <div className="bg-editorial-surface rounded-3xl border border-editorial-border p-5 shadow-soft-sm flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-editorial-border-subtle">
            <div>
              <h3 className="font-serif font-bold text-base text-editorial-ink">
                Webhook Delivery & Payload Inspector
              </h3>
              <p className="text-xs text-editorial-ink-secondary">
                Payloads generated automatically when simulated or custom threats cross routing rules.
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-editorial-surface-warm border border-editorial-border text-editorial-ink-secondary">
              {webhookLogs.length} Events
            </span>
          </div>

          {webhookLogs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-editorial-ink-muted">
              <CheckCircle2 className="w-8 h-8 text-sage-600 mb-2" />
              <p className="font-serif font-medium text-sm text-editorial-ink">
                No Webhook Payloads Dispatched Yet
              </p>
              <p className="text-xs mt-1 max-w-xs">
                Click <strong>Test</strong> on any rule or trigger an anomaly in the Simulator to inspect outgoing webhook JSON payloads.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {webhookLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-editorial-surface-warm border border-editorial-border-subtle space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                          log.status === 'failed'
                            ? 'bg-terracotta-100 text-terracotta-800'
                            : log.status === 'dispatched'
                            ? 'bg-sage-100 text-sage-800'
                            : 'bg-ochre-100 text-ochre-800'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="font-semibold text-editorial-ink">{log.rule_name}</span>
                    </div>
                    <span className="font-mono text-[10px] text-editorial-ink-muted">
                      {log.channel} • {new Date(log.timestamp_utc).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-xs text-editorial-ink-secondary">{log.alert_headline}</div>
                  <pre className="bg-editorial-surface p-2.5 rounded-xl border border-editorial-border-subtle text-[10px] font-mono text-editorial-ink overflow-x-auto max-h-40">
                    {log.payload_preview}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
