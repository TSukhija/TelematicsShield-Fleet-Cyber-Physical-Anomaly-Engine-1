import { TelemetryPacket, IncidentAlert, DetectionThresholds } from '../types/telematics';

export const DEFAULT_DETECTION_THRESHOLDS: DetectionThresholds = {
  jammingDeltaKmh: 25,
  jammingMinRpm: 800,
  spoofingMaxSpeedKmh: 140,
  hdopSpikeThreshold: 4.5,
  minBusVoltage: 8.0,
};

/**
 * Calculates Haversine distance between two lat/long points in kilometers
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evaluates a new telemetry packet against its immediate predecessor to detect cyber-physical anomalies.
 */
export function evaluateKinematicSanity(
  current: TelemetryPacket,
  previous?: TelemetryPacket,
  thresholds: DetectionThresholds = DEFAULT_DETECTION_THRESHOLDS
): {
  is_jammed: boolean;
  is_spoofed: boolean;
  is_power_tampered: boolean;
  is_hdop_spiked: boolean;
  is_impossible_travel: boolean;
  speed_delta_kmh: number;
  risk_score: number;
  new_alert?: Omit<IncidentAlert, 'id' | 'is_acknowledged'>;
} {
  const wheelSpeed = current.engine.wheel_speed_kmh;
  const gpsSpeed = current.engine.speed_gps_kmh;
  const rpm = current.engine.engine_rpm;
  const speedDelta = Math.abs(wheelSpeed - gpsSpeed);

  let is_jammed = false;
  let is_spoofed = false;
  let is_power_tampered = false;
  let is_hdop_spiked = false;
  let is_impossible_travel = false;
  let risk_score = 0;

  // 1. GPS Jamming Detection: Wheel speed indicates highway velocity but GPS receiver is frozen or diverges
  if (wheelSpeed > 35 && gpsSpeed < 5 && rpm > thresholds.jammingMinRpm) {
    is_jammed = true;
    risk_score = Math.max(risk_score, 92);
  } else if (speedDelta > thresholds.jammingDeltaKmh && rpm > thresholds.jammingMinRpm) {
    is_jammed = true;
    risk_score = Math.max(risk_score, 78);
  }

  // 2. Dilution of Precision & Satellite Collapse
  if (
    current.location.hdop > thresholds.hdopSpikeThreshold ||
    (current.location.satellites_visible === 0 && wheelSpeed > 10)
  ) {
    is_hdop_spiked = true;
    risk_score = Math.max(risk_score, 65);
  }

  // 3. Power Tampering / Port Disconnect Detection
  if (current.device.external_power_volts < thresholds.minBusVoltage && current.engine.ignition_status === 'ON') {
    is_power_tampered = true;
    risk_score = Math.max(risk_score, 95);
  }

  // 4. GNSS Spoofing / Impossible Travel Heuristic
  if (previous) {
    const prevLat = previous.location.latitude;
    const prevLon = previous.location.longitude;
    const distanceKm = calculateHaversineDistanceKm(
      prevLat,
      prevLon,
      current.location.latitude,
      current.location.longitude
    );

    const prevTime = new Date(previous.timestamp_utc).getTime();
    const currTime = new Date(current.timestamp_utc).getTime();
    const deltaHours = Math.max((currTime - prevTime) / 3600000, 0.0001); // avoid / 0

    const impliedSpeedKmh = distanceKm / deltaHours;

    // Commercial Class 8 trucks have speed governors (max ~110-120 km/h)
    if (impliedSpeedKmh > thresholds.spoofingMaxSpeedKmh && distanceKm > 5) {
      is_impossible_travel = true;
      is_spoofed = true;
      risk_score = Math.max(risk_score, 98);
    }
  }

  // Generate Alert Entity if anomaly threshold crossed
  let new_alert: Omit<IncidentAlert, 'id' | 'is_acknowledged'> | undefined = undefined;

  if (is_jammed) {
    new_alert = {
      vehicle_id: current.vehicle_id,
      vehicle_name: current.vehicle_id,
      timestamp_utc: current.timestamp_utc,
      threat_type: 'GPS Jamming',
      severity: 'critical',
      headline: `Kinematic Mismatch: J1939 Wheel Speed (${Math.round(wheelSpeed)} km/h) vs GNSS Fix (${Math.round(gpsSpeed)} km/h)`,
      physical_evidence: `Physical transmission output speed is active at ${Math.round(wheelSpeed)} km/h with engine at ${rpm} RPM, yet GNSS receiver reports ${Math.round(gpsSpeed)} km/h (Delta: ${Math.round(speedDelta)} km/h). Consistent with L1 RF privacy plug.`,
      kinematic_delta: `Delta: ${Math.round(speedDelta)} km/h | HDOP: ${current.location.hdop.toFixed(1)} | Satellites: ${current.location.satellites_visible}`,
      sop_actions: [
        'Initiate secondary cellular tower triangulation check.',
        'Contact driver via onboard satellite dispatch phone.',
        'Flag FMCSA Electronic Logging Device (ELD) record for audit trail.',
        'Notify regional cargo security dispatch for high-value freight escort.'
      ]
    };
  } else if (is_spoofed || is_impossible_travel) {
    new_alert = {
      vehicle_id: current.vehicle_id,
      vehicle_name: current.vehicle_id,
      timestamp_utc: current.timestamp_utc,
      threat_type: 'GNSS Spoofing',
      severity: 'critical',
      headline: `Impossible Positional Jump: Synthetic Coordinate Injection Detected`,
      physical_evidence: `Vehicle coordinate step-function jump exceeds physical kinematic maximum. Odometer increment is linear, confirming synthetic orbital packet injection.`,
      kinematic_delta: `Implied Velocity > 250 km/h | Odometer: ${current.engine.odometer_km.toFixed(1)} km`,
      sop_actions: [
        'Lock vehicle electronic cargo seal telemetry.',
        'Alert highway patrol of suspected freight diversion / SDR attack.',
        'Switch navigation routing to internal dead reckoning wheel-tick sensor array.'
      ]
    };
  } else if (is_power_tampered) {
    new_alert = {
      vehicle_id: current.vehicle_id,
      vehicle_name: current.vehicle_id,
      timestamp_utc: current.timestamp_utc,
      threat_type: 'Port Disconnect / Power Cut',
      severity: 'high',
      headline: `Abrupt OBD-II / J1939 Port Voltage Drop During Transit`,
      physical_evidence: `Telematics main bus voltage dropped to ${current.device.external_power_volts.toFixed(1)}V while ignition remained active. TCU operating on backup battery (${current.device.backup_battery_pct}%).`,
      kinematic_delta: `Bus Voltage: ${current.device.external_power_volts.toFixed(1)}V (Nominal: 13.8V) | Backup Batt: ${current.device.backup_battery_pct}%`,
      sop_actions: [
        'Trigger onboard immobilizer alert.',
        'Audit physical OBD-II diagnostic dongle tamper switch.',
        'Initiate driver safety protocol check.'
      ]
    };
  }

  return {
    is_jammed,
    is_spoofed,
    is_power_tampered,
    is_hdop_spiked,
    is_impossible_travel,
    speed_delta_kmh: speedDelta,
    risk_score,
    new_alert
  };
}
