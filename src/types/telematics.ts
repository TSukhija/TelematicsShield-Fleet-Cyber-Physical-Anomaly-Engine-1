export type VehicleStatus = 'Normal' | 'Jammed' | 'Spoofed' | 'Disconnected';

export type ThreatSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface LocationTelemetry {
  latitude: number;
  longitude: number;
  altitude_m: number;
  hdop: number;
  satellites_visible: number;
}

export interface EngineTelemetry {
  wheel_speed_kmh: number; // J1939 physical wheel speed
  speed_gps_kmh: number;   // Calculated from GNSS delta / receiver fix
  engine_rpm: number;
  odometer_km: number;
  fuel_level_pct: number;
  ignition_status: 'ON' | 'OFF';
}

export interface DeviceTelemetry {
  tamper_switch: boolean;
  external_power_volts: number;
  backup_battery_pct: number;
}

export interface TelemetryPacket {
  event_id: string;
  vehicle_id: string;
  timestamp_utc: string;
  location: LocationTelemetry;
  engine: EngineTelemetry;
  device: DeviceTelemetry;
  anomaly_flags: {
    is_jammed: boolean;
    is_spoofed: boolean;
    is_power_tampered: boolean;
    is_hdop_spiked: boolean;
    is_impossible_travel: boolean;
  };
  calculated_speed_delta_kmh: number;
  anomaly_risk_score: number; // 0 to 100
}

export interface Vehicle {
  id: string;
  name: string;
  vin: string;
  model: string;
  driver_name: string;
  cargo_type: string;
  cargo_value_usd: number;
  route_origin: string;
  route_destination: string;
  corridor: string;
  status: VehicleStatus;
  current_telemetry: TelemetryPacket;
  history: TelemetryPacket[];
  last_alert?: IncidentAlert;
}

export type CaseStatus = 'Open' | 'Investigating' | 'Escalated' | 'Resolved';

export interface DispatcherNote {
  id: string;
  timestamp_utc: string;
  author: string;
  text: string;
}

export interface IncidentAlert {
  id: string;
  vehicle_id: string;
  vehicle_name: string;
  timestamp_utc: string;
  threat_type: 'GPS Jamming' | 'GNSS Spoofing' | 'Port Disconnect / Power Cut' | 'Constellation Collapse';
  severity: ThreatSeverity;
  headline: string;
  physical_evidence: string;
  kinematic_delta: string;
  sop_actions: string[];
  llm_analysis?: string;
  is_acknowledged: boolean;
  case_status?: CaseStatus;
  completed_sops?: number[];
  dispatcher_notes?: DispatcherNote[];
}

export interface FleetMetricsData {
  total_vehicles: number;
  normal_count: number;
  jammed_count: number;
  spoofed_count: number;
  disconnected_count: number;
  total_cargo_at_risk_usd: number;
  average_risk_score: number;
  active_alerts_count: number;
}

export interface SimulationState {
  is_streaming: boolean;
  interval_ms: number;
  tick_count: number;
  last_tick_time: string;
}

export interface DetectionThresholds {
  jammingDeltaKmh: number;
  jammingMinRpm: number;
  spoofingMaxSpeedKmh: number;
  hdopSpikeThreshold: number;
  minBusVoltage: number;
}

export interface CustomTelemetryInjection {
  vehicleId: string;
  wheelSpeedKmh: number;
  gpsSpeedKmh: number;
  engineRpm: number;
  satellitesVisible: number;
  hdop: number;
  externalPowerVolts: number;
  latOffsetDeg: number;
  lonOffsetDeg: number;
}

export interface ReplayFrame {
  frame_index: number;
  timestamp_utc: string;
  vehicles: Vehicle[];
  alerts: IncidentAlert[];
  has_anomaly: boolean;
}

export interface ReplaySession {
  id: string;
  name: string;
  source_type: 'csv' | 'json' | 'sample' | 'snapshot';
  created_at: string;
  frames: ReplayFrame[];
  total_packets_parsed: number;
}

export interface SavedSessionRecord {
  id: string;
  name: string;
  saved_at: string;
  vehicle_count: number;
  active_threats: number;
  session: ReplaySession;
}

export type WebhookChannel = 'Slack' | 'Microsoft Teams' | 'PagerDuty' | 'Custom Webhook';

export interface WebhookRule {
  id: string;
  name: string;
  channel: WebhookChannel;
  endpoint_url: string;
  enabled: boolean;
  min_severity: ThreatSeverity;
  min_cargo_value_usd: number;
  live_post: boolean;
}

export interface WebhookDeliveryLog {
  id: string;
  rule_id: string;
  rule_name: string;
  channel: WebhookChannel;
  vehicle_id: string;
  alert_headline: string;
  timestamp_utc: string;
  status: 'simulated' | 'dispatched' | 'failed';
  payload_preview: string;
}
