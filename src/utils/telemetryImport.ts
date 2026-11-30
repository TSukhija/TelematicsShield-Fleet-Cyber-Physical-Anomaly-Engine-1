import {
  Vehicle,
  TelemetryPacket,
  IncidentAlert,
  ReplaySession,
  ReplayFrame,
  SavedSessionRecord,
  DetectionThresholds,
  VehicleStatus,
} from '../types/telematics';
import {
  DEFAULT_DETECTION_THRESHOLDS,
  evaluateKinematicSanity,
} from './kinematics';

const SAVED_SESSIONS_KEY = 'telematicsshield_saved_sessions_v1';

interface RawTelemetryRow {
  timestamp_utc: string;
  event_id?: string;
  vehicle_id: string;
  latitude: number;
  longitude: number;
  wheel_speed_kmh: number;
  speed_gps_kmh: number;
  engine_rpm: number;
  odometer_km: number;
  hdop: number;
  satellites_visible: number;
  external_power_volts: number;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumnIndex(normalizedHeaders: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const idx = normalizedHeaders.findIndex((h) => h === alias || h.includes(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseNumeric(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseCsvRows(content: string): RawTelemetryRow[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 2) {
    throw new Error('CSV must contain a header row and at least one telemetry record.');
  }

  const headers = parseCsvLine(lines[0]).map(normalizeHeader);

  const idxTs = findColumnIndex(headers, ['timestamputc', 'timestamp', 'time', 'utc']);
  const idxEvt = findColumnIndex(headers, ['eventid']);
  const idxVeh = findColumnIndex(headers, ['vehicleid', 'truckid', 'assetid', 'vehicle']);
  const idxLat = findColumnIndex(headers, ['latitude', 'lat']);
  const idxLon = findColumnIndex(headers, ['longitude', 'lon', 'lng', 'long']);
  const idxWheel = findColumnIndex(headers, ['j1939wheelspeedkmh', 'wheelspeedkmh', 'wheelspeed', 'obdspeed']);
  const idxGps = findColumnIndex(headers, ['gnssreportedspeedkmh', 'speedgpskmh', 'gpsspeed']);
  const idxRpm = findColumnIndex(headers, ['enginerpm', 'rpm']);
  const idxOdo = findColumnIndex(headers, ['odometerkm', 'odometer']);
  const idxHdop = findColumnIndex(headers, ['hdop']);
  const idxSats = findColumnIndex(headers, ['satellitesvisible', 'satellites', 'sats']);
  const idxVolt = findColumnIndex(headers, ['busvoltagev', 'externalpowervolts', 'voltage', 'powervolts']);

  if (idxVeh === -1 || idxLat === -1 || idxLon === -1) {
    throw new Error('CSV is missing required columns (Vehicle ID, Latitude, Longitude).');
  }

  const rows: RawTelemetryRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 3) continue;

    const vehicleId = cols[idxVeh] || 'TRUCK-101';
    const rawTs = idxTs !== -1 ? cols[idxTs] : '';
    const parsedTs = rawTs && !Number.isNaN(Date.parse(rawTs))
      ? new Date(rawTs).toISOString()
      : new Date(Date.now() + i * 3000).toISOString();

    rows.push({
      timestamp_utc: parsedTs,
      event_id: idxEvt !== -1 ? cols[idxEvt] : undefined,
      vehicle_id: vehicleId,
      latitude: parseNumeric(cols[idxLat], 39.8283),
      longitude: parseNumeric(cols[idxLon], -88.5795),
      wheel_speed_kmh: parseNumeric(idxWheel !== -1 ? cols[idxWheel] : undefined, 88),
      speed_gps_kmh: parseNumeric(idxGps !== -1 ? cols[idxGps] : undefined, 88),
      engine_rpm: Math.round(parseNumeric(idxRpm !== -1 ? cols[idxRpm] : undefined, 1380)),
      odometer_km: parseNumeric(idxOdo !== -1 ? cols[idxOdo] : undefined, 120000 + i * 0.1),
      hdop: parseNumeric(idxHdop !== -1 ? cols[idxHdop] : undefined, 1.1),
      satellites_visible: Math.round(parseNumeric(idxSats !== -1 ? cols[idxSats] : undefined, 10)),
      external_power_volts: parseNumeric(idxVolt !== -1 ? cols[idxVolt] : undefined, 13.8),
    });
  }

  if (rows.length === 0) {
    throw new Error('No valid telemetry rows could be extracted from CSV.');
  }

  return rows;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readNum(obj: Record<string, unknown>, keys: string[], fallback: number): number {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
      return Number(v);
    }
  }
  return fallback;
}

function readStr(obj: Record<string, unknown>, keys: string[], fallback: string): string {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'string' && v.trim() !== '') return v;
  }
  return fallback;
}

function buildReplayFramesFromRows(
  rows: RawTelemetryRow[],
  baseVehicles: Vehicle[],
  thresholds: DetectionThresholds
): ReplayFrame[] {
  const sorted = [...rows].sort(
    (a, b) => new Date(a.timestamp_utc).getTime() - new Date(b.timestamp_utc).getTime()
  );

  // Group into chronological buckets by exact timestamp (or 1-row steps if timestamps match)
  const buckets: { timestamp: string; rows: RawTelemetryRow[] }[] = [];
  for (const row of sorted) {
    const last = buckets[buckets.length - 1];
    if (last && last.timestamp === row.timestamp_utc && !last.rows.some((r) => r.vehicle_id === row.vehicle_id)) {
      last.rows.push(row);
    } else {
      buckets.push({ timestamp: row.timestamp_utc, rows: [row] });
    }
  }

  // Clone base vehicles cleanly as clean starting state
  let currentVehicles: Vehicle[] = baseVehicles.map((v) => ({
    ...v,
    status: 'Normal',
    history: [],
    current_telemetry: {
      ...v.current_telemetry,
      anomaly_flags: {
        is_jammed: false,
        is_spoofed: false,
        is_power_tampered: false,
        is_hdop_spiked: false,
        is_impossible_travel: false,
      },
      calculated_speed_delta_kmh: 0.2,
      anomaly_risk_score: 2,
    },
  }));

  let runningAlerts: IncidentAlert[] = [];
  const frames: ReplayFrame[] = [];

  buckets.forEach((bucket, bucketIndex) => {
    let frameHasAnomaly = false;

    for (const row of bucket.rows) {
      let existingIdx = currentVehicles.findIndex(
        (v) => v.id.toLowerCase() === row.vehicle_id.toLowerCase()
      );

      if (existingIdx === -1) {
        // Create synthetic vehicle profile for unknown imported vehicle IDs
        const fallbackVehicle: Vehicle = {
          id: row.vehicle_id,
          name: `Imported Asset ${row.vehicle_id}`,
          vin: `IMP${row.vehicle_id.replace(/[^A-Z0-9]/gi, '').padEnd(14, '0').slice(0, 14)}`,
          model: 'Class 8 Telemetry Unit',
          driver_name: 'Imported Telemetry Log',
          cargo_type: 'Commercial Freight',
          cargo_value_usd: 500000,
          route_origin: 'Imported Origin',
          route_destination: 'Imported Destination',
          corridor: 'Imported Log Stream',
          status: 'Normal',
          current_telemetry: {
            event_id: row.event_id || `imp_${bucketIndex}`,
            vehicle_id: row.vehicle_id,
            timestamp_utc: row.timestamp_utc,
            location: {
              latitude: row.latitude,
              longitude: row.longitude,
              altitude_m: 220,
              hdop: row.hdop,
              satellites_visible: row.satellites_visible,
            },
            engine: {
              wheel_speed_kmh: row.wheel_speed_kmh,
              speed_gps_kmh: row.speed_gps_kmh,
              engine_rpm: row.engine_rpm,
              odometer_km: row.odometer_km,
              fuel_level_pct: 78,
              ignition_status: row.engine_rpm > 0 ? 'ON' : 'OFF',
            },
            device: {
              tamper_switch: row.external_power_volts < thresholds.minBusVoltage,
              external_power_volts: row.external_power_volts,
              backup_battery_pct: row.external_power_volts < thresholds.minBusVoltage ? 82 : 100,
            },
            anomaly_flags: {
              is_jammed: false,
              is_spoofed: false,
              is_power_tampered: false,
              is_hdop_spiked: false,
              is_impossible_travel: false,
            },
            calculated_speed_delta_kmh: 0,
            anomaly_risk_score: 0,
          },
          history: [],
        };
        currentVehicles = [...currentVehicles, fallbackVehicle];
        existingIdx = currentVehicles.length - 1;
      }

      const target = currentVehicles[existingIdx];
      const prevPacket = target.history[target.history.length - 1];

      const draftPacket: TelemetryPacket = {
        event_id: row.event_id || `imp_${target.id.toLowerCase()}_${bucketIndex}`,
        vehicle_id: target.id,
        timestamp_utc: row.timestamp_utc,
        location: {
          latitude: row.latitude,
          longitude: row.longitude,
          altitude_m: target.current_telemetry.location.altitude_m,
          hdop: row.hdop,
          satellites_visible: row.satellites_visible,
        },
        engine: {
          wheel_speed_kmh: row.wheel_speed_kmh,
          speed_gps_kmh: row.speed_gps_kmh,
          engine_rpm: row.engine_rpm,
          odometer_km: row.odometer_km,
          fuel_level_pct: target.current_telemetry.engine.fuel_level_pct,
          ignition_status: row.engine_rpm > 0 || row.wheel_speed_kmh > 0 ? 'ON' : 'OFF',
        },
        device: {
          tamper_switch: row.external_power_volts < thresholds.minBusVoltage,
          external_power_volts: row.external_power_volts,
          backup_battery_pct: row.external_power_volts < thresholds.minBusVoltage ? 80 : 100,
        },
        anomaly_flags: {
          is_jammed: false,
          is_spoofed: false,
          is_power_tampered: false,
          is_hdop_spiked: false,
          is_impossible_travel: false,
        },
        calculated_speed_delta_kmh: Math.abs(row.wheel_speed_kmh - row.speed_gps_kmh),
        anomaly_risk_score: 0,
      };

      const evalResult = evaluateKinematicSanity(draftPacket, prevPacket, thresholds);

      const evaluatedPacket: TelemetryPacket = {
        ...draftPacket,
        anomaly_flags: {
          is_jammed: evalResult.is_jammed,
          is_spoofed: evalResult.is_spoofed,
          is_power_tampered: evalResult.is_power_tampered,
          is_hdop_spiked: evalResult.is_hdop_spiked,
          is_impossible_travel: evalResult.is_impossible_travel,
        },
        calculated_speed_delta_kmh: Math.round(evalResult.speed_delta_kmh * 10) / 10,
        anomaly_risk_score: evalResult.risk_score,
      };

      const derivedStatus: VehicleStatus = evalResult.is_power_tampered
        ? 'Disconnected'
        : evalResult.is_spoofed || evalResult.is_impossible_travel
        ? 'Spoofed'
        : evalResult.is_jammed
        ? 'Jammed'
        : 'Normal';

      let alertObj: IncidentAlert | undefined = target.last_alert;
      if (evalResult.new_alert) {
        frameHasAnomaly = true;
        const createdAlert: IncidentAlert = {
          ...evalResult.new_alert,
          vehicle_name: target.name,
          id: `imp_alt_${target.id}_${bucketIndex}`,
          is_acknowledged: false,
          case_status: 'Open',
          completed_sops: [],
          dispatcher_notes: [],
        };
        alertObj = createdAlert;
        // Avoid spamming identical alert types back-to-back on consecutive packets
        const latestForVehicle = runningAlerts.find((a) => a.vehicle_id === target.id);
        if (!latestForVehicle || latestForVehicle.threat_type !== createdAlert.threat_type) {
          runningAlerts = [createdAlert, ...runningAlerts];
        }
      }

      if (derivedStatus !== 'Normal') {
        frameHasAnomaly = true;
      }

      currentVehicles = currentVehicles.map((v, idx) =>
        idx === existingIdx
          ? {
              ...v,
              status: derivedStatus,
              current_telemetry: evaluatedPacket,
              history: [...v.history, evaluatedPacket].slice(-30),
              last_alert: alertObj,
            }
          : v
      );
    }

    frames.push({
      frame_index: bucketIndex,
      timestamp_utc: bucket.timestamp,
      vehicles: currentVehicles.map((v) => ({ ...v, history: [...v.history] })),
      alerts: [...runningAlerts],
      has_anomaly: frameHasAnomaly,
    });
  });

  return frames;
}

export function parseTelemetryFile(
  fileName: string,
  content: string,
  baseVehicles: Vehicle[],
  thresholds: DetectionThresholds = DEFAULT_DETECTION_THRESHOLDS
): ReplaySession {
  const isJson = fileName.toLowerCase().endsWith('.json') || content.trim().startsWith('{') || content.trim().startsWith('[');

  if (isJson) {
    const parsed: unknown = JSON.parse(content);

    // Case 1: TelematicsShield snapshot JSON format
    if (isObjectRecord(parsed) && Array.isArray(parsed.vehicles)) {
      const snapshotVehicles = parsed.vehicles.map((rawV, idx): Vehicle => {
        if (!isObjectRecord(rawV)) {
          return baseVehicles[idx % baseVehicles.length];
        }
        const rawId = readStr(rawV, ['id'], `TRUCK-${100 + idx}`);
        const baseMatch = baseVehicles.find((b) => b.id === rawId) || baseVehicles[0];
        const rawTelemetry = isObjectRecord(rawV.current_telemetry) ? rawV.current_telemetry : null;
        const rawLoc = rawTelemetry && isObjectRecord(rawTelemetry.location) ? rawTelemetry.location : {};
        const rawEng = rawTelemetry && isObjectRecord(rawTelemetry.engine) ? rawTelemetry.engine : {};
        const rawDev = rawTelemetry && isObjectRecord(rawTelemetry.device) ? rawTelemetry.device : {};

        const packet: TelemetryPacket = {
          event_id: readStr(rawTelemetry || {}, ['event_id'], `snap_${rawId}_${idx}`),
          vehicle_id: rawId,
          timestamp_utc: readStr(rawTelemetry || {}, ['timestamp_utc'], new Date().toISOString()),
          location: {
            latitude: readNum(rawLoc, ['latitude'], baseMatch.current_telemetry.location.latitude),
            longitude: readNum(rawLoc, ['longitude'], baseMatch.current_telemetry.location.longitude),
            altitude_m: readNum(rawLoc, ['altitude_m'], 220),
            hdop: readNum(rawLoc, ['hdop'], 1.1),
            satellites_visible: Math.round(readNum(rawLoc, ['satellites_visible'], 10)),
          },
          engine: {
            wheel_speed_kmh: readNum(rawEng, ['wheel_speed_kmh'], 88),
            speed_gps_kmh: readNum(rawEng, ['speed_gps_kmh'], 88),
            engine_rpm: Math.round(readNum(rawEng, ['engine_rpm'], 1380)),
            odometer_km: readNum(rawEng, ['odometer_km'], baseMatch.current_telemetry.engine.odometer_km),
            fuel_level_pct: readNum(rawEng, ['fuel_level_pct'], 75),
            ignition_status: readStr(rawEng, ['ignition_status'], 'ON') === 'OFF' ? 'OFF' : 'ON',
          },
          device: {
            tamper_switch: Boolean(rawDev.tamper_switch),
            external_power_volts: readNum(rawDev, ['external_power_volts'], 13.8),
            backup_battery_pct: readNum(rawDev, ['backup_battery_pct'], 100),
          },
          anomaly_flags: baseMatch.current_telemetry.anomaly_flags,
          calculated_speed_delta_kmh: readNum(rawTelemetry || {}, ['calculated_speed_delta_kmh'], 0),
          anomaly_risk_score: readNum(rawTelemetry || {}, ['anomaly_risk_score'], 0),
        };

        const evalRes = evaluateKinematicSanity(packet, undefined, thresholds);
        const status: VehicleStatus =
          readStr(rawV, ['status'], 'Normal') as VehicleStatus;

        return {
          ...baseMatch,
          id: rawId,
          name: readStr(rawV, ['name'], baseMatch.name),
          vin: readStr(rawV, ['vin'], baseMatch.vin),
          driver_name: readStr(rawV, ['driver', 'driver_name'], baseMatch.driver_name),
          cargo_type: readStr(rawV, ['cargo', 'cargo_type'], baseMatch.cargo_type),
          status,
          current_telemetry: {
            ...packet,
            anomaly_flags: {
              is_jammed: evalRes.is_jammed || status === 'Jammed',
              is_spoofed: evalRes.is_spoofed || status === 'Spoofed',
              is_power_tampered: evalRes.is_power_tampered || status === 'Disconnected',
              is_hdop_spiked: evalRes.is_hdop_spiked,
              is_impossible_travel: evalRes.is_impossible_travel,
            },
            calculated_speed_delta_kmh: Math.round(evalRes.speed_delta_kmh * 10) / 10,
            anomaly_risk_score: Math.max(evalRes.risk_score, packet.anomaly_risk_score),
          },
          history: [packet],
        };
      });

      const snapshotAlerts = Array.isArray(parsed.incidents)
        ? (parsed.incidents as IncidentAlert[])
        : [];

      return {
        id: `replay_json_${Date.now()}`,
        name: fileName,
        source_type: 'json',
        created_at: new Date().toISOString(),
        total_packets_parsed: snapshotVehicles.length,
        frames: [
          {
            frame_index: 0,
            timestamp_utc: readStr(parsed, ['generated_at'], new Date().toISOString()),
            vehicles: snapshotVehicles,
            alerts: snapshotAlerts,
            has_anomaly: snapshotVehicles.some((v) => v.status !== 'Normal'),
          },
        ],
      };
    }

    // Case 2: JSON array of telemetry packets
    const rowList = Array.isArray(parsed)
      ? parsed
      : isObjectRecord(parsed) && Array.isArray(parsed.packets)
      ? parsed.packets
      : null;

    if (!rowList || rowList.length === 0) {
      throw new Error('JSON file must be a TelematicsShield snapshot or an array of telemetry packets.');
    }

    const rows: RawTelemetryRow[] = rowList.filter(isObjectRecord).map((r, idx) => ({
      timestamp_utc: readStr(r, ['timestamp_utc', 'timestamp', 'time'], new Date(Date.now() + idx * 3000).toISOString()),
      event_id: readStr(r, ['event_id'], `json_evt_${idx}`),
      vehicle_id: readStr(r, ['vehicle_id', 'truck_id'], 'TRUCK-101'),
      latitude: readNum(r, ['latitude', 'lat'], 39.8283),
      longitude: readNum(r, ['longitude', 'lon', 'lng'], -88.5795),
      wheel_speed_kmh: readNum(r, ['wheel_speed_kmh', 'wheel_speed'], 88),
      speed_gps_kmh: readNum(r, ['speed_gps_kmh', 'gps_speed'], 88),
      engine_rpm: Math.round(readNum(r, ['engine_rpm', 'rpm'], 1380)),
      odometer_km: readNum(r, ['odometer_km', 'odometer'], 120000 + idx * 0.1),
      hdop: readNum(r, ['hdop'], 1.1),
      satellites_visible: Math.round(readNum(r, ['satellites_visible', 'satellites'], 10)),
      external_power_volts: readNum(r, ['external_power_volts', 'voltage'], 13.8),
    }));

    const frames = buildReplayFramesFromRows(rows, baseVehicles, thresholds);
    return {
      id: `replay_json_${Date.now()}`,
      name: fileName,
      source_type: 'json',
      created_at: new Date().toISOString(),
      frames,
      total_packets_parsed: rows.length,
    };
  }

  // CSV parsing path
  const csvRows = parseCsvRows(content);
  const frames = buildReplayFramesFromRows(csvRows, baseVehicles, thresholds);
  return {
    id: `replay_csv_${Date.now()}`,
    name: fileName,
    source_type: 'csv',
    created_at: new Date().toISOString(),
    frames,
    total_packets_parsed: csvRows.length,
  };
}

export function generateSampleEldTamperTrace(
  baseVehicles: Vehicle[],
  thresholds: DetectionThresholds = DEFAULT_DETECTION_THRESHOLDS
): ReplaySession {
  const startMs = Date.now() - 18 * 3000;
  const rows: RawTelemetryRow[] = [];

  const t101 = baseVehicles.find((v) => v.id === 'TRUCK-101') || baseVehicles[0];
  const t204 = baseVehicles.find((v) => v.id === 'TRUCK-204') || baseVehicles[1];
  const t512 = baseVehicles.find((v) => v.id === 'TRUCK-512') || baseVehicles[2];

  for (let i = 0; i < 16; i++) {
    const ts = new Date(startMs + i * 3000).toISOString();

    // TRUCK-101: Normal frames 0-3, Privacy-plug L1 GPS Jamming frames 4-11, Recovery 12-15
    const is101Jammed = i >= 4 && i <= 11;
    rows.push({
      timestamp_utc: ts,
      vehicle_id: t101.id,
      latitude: t101.current_telemetry.location.latitude + (is101Jammed ? 4 * 0.0004 : i * 0.0004),
      longitude: t101.current_telemetry.location.longitude + (is101Jammed ? 4 * 0.0004 : i * 0.0004),
      wheel_speed_kmh: 94.2 + (i % 3) * 0.6,
      speed_gps_kmh: is101Jammed ? 0.0 : 94.0 + (i % 3) * 0.5,
      engine_rpm: 1460,
      odometer_km: t101.current_telemetry.engine.odometer_km + i * 0.08,
      hdop: is101Jammed ? 7.2 : 1.0,
      satellites_visible: is101Jammed ? 0 : 11,
      external_power_volts: 13.8,
    });

    // TRUCK-204: Normal frames 0-7, SDR Coordinate Spoofing frames 8-13, Recovery 14-15
    const is204Spoofed = i >= 8 && i <= 13;
    rows.push({
      timestamp_utc: ts,
      vehicle_id: t204.id,
      latitude: t204.current_telemetry.location.latitude + i * 0.0003 + (is204Spoofed ? (i - 7) * 0.35 : 0),
      longitude: t204.current_telemetry.location.longitude + i * 0.0003 + (is204Spoofed ? (i - 7) * 0.42 : 0),
      wheel_speed_kmh: 89.0,
      speed_gps_kmh: is204Spoofed ? 310.0 : 88.8,
      engine_rpm: 1390,
      odometer_km: t204.current_telemetry.engine.odometer_km + i * 0.075,
      hdop: is204Spoofed ? 3.4 : 1.1,
      satellites_visible: is204Spoofed ? 8 : 10,
      external_power_volts: 13.9,
    });

    // TRUCK-512: Normal frames 0-10, OBD-II Port Power Tamper frames 11-15
    const is512Tamper = i >= 11;
    rows.push({
      timestamp_utc: ts,
      vehicle_id: t512.id,
      latitude: t512.current_telemetry.location.latitude + i * 0.0003,
      longitude: t512.current_telemetry.location.longitude + i * 0.0003,
      wheel_speed_kmh: 90.5,
      speed_gps_kmh: 90.2,
      engine_rpm: 1410,
      odometer_km: t512.current_telemetry.engine.odometer_km + i * 0.075,
      hdop: is512Tamper ? 5.6 : 1.0,
      satellites_visible: is512Tamper ? 2 : 12,
      external_power_volts: is512Tamper ? 3.9 : 14.0,
    });
  }

  const frames = buildReplayFramesFromRows(rows, baseVehicles, thresholds);
  return {
    id: `sample_eld_trace_${Date.now()}`,
    name: 'Sample ELD Tamper & SDR Spoof Trace (16 Frames)',
    source_type: 'sample',
    created_at: new Date().toISOString(),
    frames,
    total_packets_parsed: rows.length,
  };
}

export function loadSavedSessionsFromStorage(): SavedSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(SAVED_SESSIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSessionRecordToStorage(
  name: string,
  vehicles: Vehicle[],
  alerts: IncidentAlert[]
): SavedSessionRecord[] {
  const existing = loadSavedSessionsFromStorage();
  const record: SavedSessionRecord = {
    id: `saved_${Date.now()}`,
    name,
    saved_at: new Date().toISOString(),
    vehicle_count: vehicles.length,
    active_threats: vehicles.filter((v) => v.status !== 'Normal').length,
    session: {
      id: `snap_${Date.now()}`,
      name,
      source_type: 'snapshot',
      created_at: new Date().toISOString(),
      total_packets_parsed: vehicles.reduce((acc, v) => acc + Math.max(1, v.history.length), 0),
      frames: [
        {
          frame_index: 0,
          timestamp_utc: new Date().toISOString(),
          vehicles: vehicles.map((v) => ({ ...v, history: [...v.history] })),
          alerts: [...alerts],
          has_anomaly: vehicles.some((v) => v.status !== 'Normal'),
        },
      ],
    },
  };

  const next = [record, ...existing].slice(0, 8);
  try {
    window.localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors safely
  }
  return next;
}

export function deleteSavedSessionFromStorage(id: string): SavedSessionRecord[] {
  const next = loadSavedSessionsFromStorage().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
