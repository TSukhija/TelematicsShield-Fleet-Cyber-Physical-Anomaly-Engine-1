import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Vehicle,
  TelemetryPacket,
  IncidentAlert,
  SimulationState,
  VehicleStatus,
  ReplaySession,
  SavedSessionRecord,
  DetectionThresholds,
  CustomTelemetryInjection,
  CaseStatus,
  WebhookRule,
  WebhookDeliveryLog,
} from '../types/telematics';
import { INITIAL_VEHICLES } from '../data/initialVehicles';
import {
  DEFAULT_DETECTION_THRESHOLDS,
  evaluateKinematicSanity,
} from '../utils/kinematics';
import {
  parseTelemetryFile,
  generateSampleEldTamperTrace,
  loadSavedSessionsFromStorage,
  saveSessionRecordToStorage,
  deleteSavedSessionFromStorage,
} from '../utils/telemetryImport';
import {
  loadWebhookRulesFromStorage,
  saveWebhookRulesToStorage,
  createWebhookDeliveryLogs,
} from '../utils/webhookRouter';

export function useTelematicsStream() {
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => INITIAL_VEHICLES);
  const [alerts, setAlerts] = useState<IncidentAlert[]>(() => [
    {
      id: 'alt_init_jam_409',
      vehicle_id: 'TRUCK-409',
      vehicle_name: 'Volvo VNL 860 #409',
      timestamp_utc: new Date().toISOString(),
      threat_type: 'GPS Jamming',
      severity: 'critical',
      headline: 'Kinematic Mismatch: J1939 Wheel Speed (98 km/h) vs GNSS Fix (0 km/h)',
      physical_evidence: 'Physical transmission output speed is active at 98.4 km/h with engine at 1510 RPM, yet GNSS receiver reports 0.0 km/h (Delta: 98.4 km/h). Consistent with L1 RF privacy plug.',
      kinematic_delta: 'Delta: 98 km/h | HDOP: 5.8 | Satellites: 0',
      sop_actions: [
        'Initiate secondary cellular tower triangulation check.',
        'Contact driver via onboard satellite dispatch phone.',
        'Flag FMCSA Electronic Logging Device (ELD) record for audit trail.',
        'Notify regional cargo security dispatch for high-value freight escort.'
      ],
      is_acknowledged: false,
    },
    {
      id: 'alt_init_spf_812',
      vehicle_id: 'TRUCK-812',
      vehicle_name: 'Peterbilt 579 #812',
      timestamp_utc: new Date().toISOString(),
      threat_type: 'GNSS Spoofing',
      severity: 'critical',
      headline: 'Impossible Positional Jump: Synthetic Coordinate Injection Detected',
      physical_evidence: 'Vehicle coordinate step-function jump exceeds physical kinematic maximum. Odometer increment is linear, confirming synthetic orbital packet injection.',
      kinematic_delta: 'Implied Velocity > 310 km/h | Odometer: 204,910.8 km',
      sop_actions: [
        'Lock vehicle electronic cargo seal telemetry.',
        'Alert highway patrol of suspected freight diversion / SDR attack.',
        'Switch navigation routing to internal dead reckoning wheel-tick sensor array.'
      ],
      is_acknowledged: false,
    }
  ]);

  const [simulation, setSimulation] = useState<SimulationState>({
    is_streaming: true,
    interval_ms: 3000,
    tick_count: 0,
    last_tick_time: new Date().toISOString(),
  });

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<DetectionThresholds>(DEFAULT_DETECTION_THRESHOLDS);
  const [replaySession, setReplaySession] = useState<ReplaySession | null>(null);
  const [replayFrameIndex, setReplayFrameIndex] = useState<number>(0);
  const [isReplayPlaying, setIsReplayPlaying] = useState<boolean>(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<SavedSessionRecord[]>(() =>
    loadSavedSessionsFromStorage()
  );
  const [webhookRules, setWebhookRules] = useState<WebhookRule[]>(() =>
    loadWebhookRulesFromStorage()
  );
  const [webhookLogs, setWebhookLogs] = useState<WebhookDeliveryLog[]>([]);

  const vehiclesRef = useRef(vehicles);
  vehiclesRef.current = vehicles;
  const slowDriftMapRef = useRef<Record<string, number>>({});
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const webhookRulesRef = useRef(webhookRules);
  webhookRulesRef.current = webhookRules;
  const dispatchedAlertIdsRef = useRef<Set<string>>(
    new Set(['alt_init_jam_409', 'alt_init_spf_812'])
  );

  // Real-time telemetry generator tick
  const stepSimulation = useCallback(() => {
    const newAlertsFromStep: IncidentAlert[] = [];

    setVehicles((prevVehicles) => {
      const updatedVehicles = prevVehicles.map((vehicle) => {
        const prevTelemetry = vehicle.current_telemetry;
        const now = new Date().toISOString();

        let newStatus: VehicleStatus = vehicle.status;
        let lat = prevTelemetry.location.latitude;
        let lon = prevTelemetry.location.longitude;
        let wheelSpeed = prevTelemetry.engine.wheel_speed_kmh;
        let gpsSpeed = prevTelemetry.engine.speed_gps_kmh;
        let rpm = prevTelemetry.engine.engine_rpm;
        let odometer = prevTelemetry.engine.odometer_km;
        let hdop = prevTelemetry.location.hdop;
        let satellites = prevTelemetry.location.satellites_visible;
        let powerVolts = prevTelemetry.device.external_power_volts;
        let tamperSwitch = prevTelemetry.device.tamper_switch;

        const driftStep = slowDriftMapRef.current[vehicle.id];

        // Normal vehicle continuous realistic physics along corridor (or slow-drift SDR spoofing)
        if (vehicle.status === 'Normal') {
          wheelSpeed = Math.max(70, Math.min(105, wheelSpeed + (Math.random() * 2 - 1)));
          if (driftStep !== undefined) {
            const nextStep = driftStep + 1;
            slowDriftMapRef.current[vehicle.id] = nextStep;
            // Gradual "boiling frog" SDR drift accelerating over consecutive ticks
            gpsSpeed = wheelSpeed + nextStep * 11;
            lat += 0.004 * nextStep;
            lon += 0.005 * nextStep;
            hdop = 1.4 + nextStep * 0.35;
            satellites = 8;
          } else {
            gpsSpeed = wheelSpeed + (Math.random() * 0.8 - 0.4); // GPS closely tracks wheels
            lat += 0.0003 + (Math.random() * 0.0001 - 0.00005);
            lon += 0.0003 + (Math.random() * 0.0001 - 0.00005);
            hdop = 1.0 + Math.random() * 0.3;
            satellites = Math.floor(9 + Math.random() * 3);
          }
          rpm = Math.round(1200 + (wheelSpeed / 100) * 300 + (Math.random() * 20 - 10));
          odometer += (wheelSpeed / 3600) * (simulation.interval_ms / 1000);
          powerVolts = 13.8 + (Math.random() * 0.2 - 0.1);
        } else if (vehicle.status === 'Jammed') {
          // Truck moving fast physically, but GPS is blinded (speed 0, hdop high, 0 satellites)
          wheelSpeed = Math.max(80, Math.min(105, wheelSpeed + (Math.random() * 1.5 - 0.75)));
          gpsSpeed = 0.0;
          rpm = Math.round(1350 + (wheelSpeed / 100) * 250);
          odometer += (wheelSpeed / 3600) * (simulation.interval_ms / 1000);
          hdop = 6.4 + Math.random() * 1.2;
          satellites = 0;
          powerVolts = 13.6 + (Math.random() * 0.2 - 0.1);
        } else if (vehicle.status === 'Spoofed') {
          // Wheel speed normal, but GPS reported speed or position jumps wildly
          wheelSpeed = Math.max(75, Math.min(95, wheelSpeed + (Math.random() * 2 - 1)));
          gpsSpeed = 240.0 + Math.random() * 80; // impossible orbital speed
          rpm = 1400;
          odometer += (wheelSpeed / 3600) * (simulation.interval_ms / 1000);
          lat += 0.02 + Math.random() * 0.01; // drastic positional teleport
          lon += 0.02 + Math.random() * 0.01;
          hdop = 3.2;
          satellites = 8;
        } else if (vehicle.status === 'Disconnected') {
          // Power cut / port disconnect
          wheelSpeed = 0;
          gpsSpeed = 0;
          rpm = 0;
          powerVolts = 4.1;
          tamperSwitch = true;
          hdop = 9.9;
          satellites = 0;
        }

        const draftPacket: TelemetryPacket = {
          event_id: `evt_${vehicle.id.toLowerCase()}_${Date.now().toString().slice(-6)}`,
          vehicle_id: vehicle.id,
          timestamp_utc: now,
          location: {
            latitude: lat,
            longitude: lon,
            altitude_m: 220.0 + Math.random() * 4,
            hdop: Math.round(hdop * 10) / 10,
            satellites_visible: satellites,
          },
          engine: {
            wheel_speed_kmh: Math.round(wheelSpeed * 10) / 10,
            speed_gps_kmh: Math.round(gpsSpeed * 10) / 10,
            engine_rpm: rpm,
            odometer_km: Math.round(odometer * 100) / 100,
            fuel_level_pct: Math.max(10, prevTelemetry.engine.fuel_level_pct - 0.01),
            ignition_status: vehicle.status === 'Disconnected' ? 'OFF' : 'ON',
          },
          device: {
            tamper_switch: tamperSwitch,
            external_power_volts: Math.round(powerVolts * 10) / 10,
            backup_battery_pct: vehicle.status === 'Disconnected' ? 84 : 100,
          },
          anomaly_flags: {
            is_jammed: vehicle.status === 'Jammed',
            is_spoofed: vehicle.status === 'Spoofed',
            is_power_tampered: vehicle.status === 'Disconnected',
            is_hdop_spiked: hdop > thresholdsRef.current.hdopSpikeThreshold,
            is_impossible_travel: vehicle.status === 'Spoofed',
          },
          calculated_speed_delta_kmh: Math.round(Math.abs(wheelSpeed - gpsSpeed) * 10) / 10,
          anomaly_risk_score:
            vehicle.status === 'Jammed'
              ? 94
              : vehicle.status === 'Spoofed'
              ? 98
              : vehicle.status === 'Disconnected'
              ? 90
              : 3,
        };

        let finalPacket = draftPacket;
        let nextAlert = vehicle.last_alert;

        if (driftStep !== undefined && vehicle.status === 'Normal') {
          const evalRes = evaluateKinematicSanity(draftPacket, prevTelemetry, thresholdsRef.current);
          if (evalRes.is_spoofed || evalRes.is_impossible_travel || evalRes.is_jammed) {
            newStatus = evalRes.is_spoofed || evalRes.is_impossible_travel ? 'Spoofed' : 'Jammed';
            finalPacket = {
              ...draftPacket,
              anomaly_flags: {
                is_jammed: evalRes.is_jammed,
                is_spoofed: evalRes.is_spoofed || evalRes.is_impossible_travel,
                is_power_tampered: evalRes.is_power_tampered,
                is_hdop_spiked: evalRes.is_hdop_spiked,
                is_impossible_travel: evalRes.is_impossible_travel,
              },
              calculated_speed_delta_kmh: Math.round(evalRes.speed_delta_kmh * 10) / 10,
              anomaly_risk_score: evalRes.risk_score,
            };
            delete slowDriftMapRef.current[vehicle.id];
            if (evalRes.new_alert) {
              const created: IncidentAlert = {
                ...evalRes.new_alert,
                id: `alt_drift_${vehicle.id}_${Date.now()}`,
                vehicle_name: vehicle.name,
                headline: `Slow-Drift SDR Spoofing Detected on ${vehicle.name}`,
                is_acknowledged: false,
                case_status: 'Open',
                completed_sops: [],
                dispatcher_notes: [],
              };
              nextAlert = created;
              newAlertsFromStep.push(created);
            }
          }
        }

        // Sliding window history (retain last 30 packets)
        const updatedHistory = [...vehicle.history, finalPacket].slice(-30);

        return {
          ...vehicle,
          status: newStatus,
          current_telemetry: finalPacket,
          history: updatedHistory,
          last_alert: nextAlert,
        };
      });

      return updatedVehicles;
    });

    if (newAlertsFromStep.length > 0) {
      setAlerts((prev) => [...newAlertsFromStep, ...prev]);
    }

    setSimulation((prev) => ({
      ...prev,
      tick_count: prev.tick_count + 1,
      last_tick_time: new Date().toISOString(),
    }));
  }, [simulation.interval_ms]);

  // Interval timer for live telematics stream (paused automatically during Replay Mode)
  useEffect(() => {
    if (!simulation.is_streaming || replaySession) return;

    const timer = setInterval(() => {
      stepSimulation();
    }, simulation.interval_ms);

    return () => clearInterval(timer);
  }, [simulation.is_streaming, simulation.interval_ms, stepSimulation, replaySession]);

  // Playback timer for Replay Mode
  useEffect(() => {
    if (!replaySession || !isReplayPlaying) return;
    if (replaySession.frames.length <= 1) return;

    const timer = setInterval(() => {
      setReplayFrameIndex((prev) => {
        if (prev + 1 >= replaySession.frames.length) {
          setIsReplayPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, Math.max(450, Math.round(simulation.interval_ms / 2)));

    return () => clearInterval(timer);
  }, [replaySession, isReplayPlaying, simulation.interval_ms]);

  // Attack Simulators
  const simulateJammingAttack = useCallback((targetVehicleId?: string) => {
    setVehicles((prev) => {
      const candidates = prev.filter((v) => v.status === 'Normal');
      const target = targetVehicleId
        ? prev.find((v) => v.id === targetVehicleId)
        : candidates[Math.floor(Math.random() * candidates.length)] || prev[0];

      if (!target) return prev;

      const now = new Date().toISOString();
      const updatedTelemetry: TelemetryPacket = {
        ...target.current_telemetry,
        timestamp_utc: now,
        engine: {
          ...target.current_telemetry.engine,
          wheel_speed_kmh: 96.5,
          speed_gps_kmh: 0.0,
          engine_rpm: 1480,
        },
        location: {
          ...target.current_telemetry.location,
          hdop: 6.8,
          satellites_visible: 0,
        },
        anomaly_flags: {
          is_jammed: true,
          is_spoofed: false,
          is_power_tampered: false,
          is_hdop_spiked: true,
          is_impossible_travel: false,
        },
        calculated_speed_delta_kmh: 96.5,
        anomaly_risk_score: 95,
      };

      const newAlert: IncidentAlert = {
        id: `alt_jam_${Date.now()}`,
        vehicle_id: target.id,
        vehicle_name: target.name,
        timestamp_utc: now,
        threat_type: 'GPS Jamming',
        severity: 'critical',
        headline: `Kinematic Mismatch: J1939 Wheel Speed (96.5 km/h) vs GNSS Fix (0 km/h)`,
        physical_evidence: `Physical transmission output speed is active at 96.5 km/h with engine at 1480 RPM, yet GNSS receiver reports 0.0 km/h. High-confidence RF L1 jamming active.`,
        kinematic_delta: `Delta: 96.5 km/h | HDOP: 6.8 | Satellites: 0`,
        sop_actions: [
          'Initiate secondary cellular tower triangulation check.',
          'Contact driver via onboard satellite dispatch phone.',
          'Flag FMCSA Electronic Logging Device (ELD) record for audit trail.',
          'Notify regional cargo security dispatch for high-value freight escort.'
        ],
        is_acknowledged: false,
      };

      setAlerts((prevAlerts) => [newAlert, ...prevAlerts]);

      return prev.map((v) =>
        v.id === target.id
          ? {
              ...v,
              status: 'Jammed',
              current_telemetry: updatedTelemetry,
              history: [...v.history, updatedTelemetry].slice(-30),
              last_alert: newAlert,
            }
          : v
      );
    });
  }, []);

  const simulateSpoofingAttack = useCallback((targetVehicleId?: string) => {
    setVehicles((prev) => {
      const candidates = prev.filter((v) => v.status === 'Normal');
      const target = targetVehicleId
        ? prev.find((v) => v.id === targetVehicleId)
        : candidates[Math.floor(Math.random() * candidates.length)] || prev[0];

      if (!target) return prev;

      const now = new Date().toISOString();
      const updatedTelemetry: TelemetryPacket = {
        ...target.current_telemetry,
        timestamp_utc: now,
        location: {
          ...target.current_telemetry.location,
          latitude: target.current_telemetry.location.latitude + 0.65, // sudden 45+ mile jump
          longitude: target.current_telemetry.location.longitude + 0.82,
          hdop: 3.5,
          satellites_visible: 8,
        },
        engine: {
          ...target.current_telemetry.engine,
          speed_gps_kmh: 285.0, // impossible speed
        },
        anomaly_flags: {
          is_jammed: false,
          is_spoofed: true,
          is_power_tampered: false,
          is_hdop_spiked: false,
          is_impossible_travel: true,
        },
        calculated_speed_delta_kmh: 195.0,
        anomaly_risk_score: 98,
      };

      const newAlert: IncidentAlert = {
        id: `alt_spf_${Date.now()}`,
        vehicle_id: target.id,
        vehicle_name: target.name,
        timestamp_utc: now,
        threat_type: 'GNSS Spoofing',
        severity: 'critical',
        headline: `Impossible Positional Jump: Synthetic Coordinate Injection Detected`,
        physical_evidence: `Vehicle coordinate step-function jump of 48 miles in <3 seconds exceeds physical mechanical governors. Odometer increment remains steady.`,
        kinematic_delta: `Implied Velocity > 285 km/h | Lat Jump: +0.65°`,
        sop_actions: [
          'Lock vehicle electronic cargo seal telemetry.',
          'Alert highway patrol of suspected freight diversion / SDR attack.',
          'Switch navigation routing to internal dead reckoning wheel-tick sensor array.'
        ],
        is_acknowledged: false,
      };

      setAlerts((prevAlerts) => [newAlert, ...prevAlerts]);

      return prev.map((v) =>
        v.id === target.id
          ? {
              ...v,
              status: 'Spoofed',
              current_telemetry: updatedTelemetry,
              history: [...v.history, updatedTelemetry].slice(-30),
              last_alert: newAlert,
            }
          : v
      );
    });
  }, []);

  const simulatePowerTamper = useCallback((targetVehicleId?: string) => {
    setVehicles((prev) => {
      const candidates = prev.filter((v) => v.status === 'Normal');
      const target = targetVehicleId
        ? prev.find((v) => v.id === targetVehicleId)
        : candidates[Math.floor(Math.random() * candidates.length)] || prev[0];

      if (!target) return prev;

      const now = new Date().toISOString();
      const updatedTelemetry: TelemetryPacket = {
        ...target.current_telemetry,
        timestamp_utc: now,
        device: {
          tamper_switch: true,
          external_power_volts: 3.8,
          backup_battery_pct: 78,
        },
        anomaly_flags: {
          is_jammed: false,
          is_spoofed: false,
          is_power_tampered: true,
          is_hdop_spiked: true,
          is_impossible_travel: false,
        },
        anomaly_risk_score: 91,
      };

      const newAlert: IncidentAlert = {
        id: `alt_pwr_${Date.now()}`,
        vehicle_id: target.id,
        vehicle_name: target.name,
        timestamp_utc: now,
        threat_type: 'Port Disconnect / Power Cut',
        severity: 'high',
        headline: `Diagnostic Port Power Interruption on ${target.name}`,
        physical_evidence: `OBD-II main power bus cut to 3.8V without prior ignition-off sequence. Backup battery engaged.`,
        kinematic_delta: `Bus Voltage: 3.8V | Tamper Switch: TRIGGERED`,
        sop_actions: [
          'Trigger onboard immobilizer alert.',
          'Audit physical OBD-II diagnostic dongle tamper switch.',
          'Initiate driver safety protocol check.'
        ],
        is_acknowledged: false,
      };

      setAlerts((prevAlerts) => [newAlert, ...prevAlerts]);

      return prev.map((v) =>
        v.id === target.id
          ? {
              ...v,
              status: 'Disconnected',
              current_telemetry: updatedTelemetry,
              history: [...v.history, updatedTelemetry].slice(-30),
              last_alert: newAlert,
            }
          : v
      );
    });
  }, []);

  const resetFleet = useCallback(() => {
    slowDriftMapRef.current = {};
    setVehicles(INITIAL_VEHICLES.map((v) => ({
      ...v,
      status: 'Normal',
      current_telemetry: {
        ...v.current_telemetry,
        engine: {
          ...v.current_telemetry.engine,
          wheel_speed_kmh: 88.5,
          speed_gps_kmh: 88.2,
          engine_rpm: 1380,
          ignition_status: 'ON',
        },
        location: {
          ...v.current_telemetry.location,
          hdop: 1.1,
          satellites_visible: 10,
        },
        device: {
          tamper_switch: false,
          external_power_volts: 13.8,
          backup_battery_pct: 100,
        },
        anomaly_flags: {
          is_jammed: false,
          is_spoofed: false,
          is_power_tampered: false,
          is_hdop_spiked: false,
          is_impossible_travel: false,
        },
        calculated_speed_delta_kmh: 0.3,
        anomaly_risk_score: 3,
      },
    })));
  }, []);

  const toggleStreaming = useCallback(() => {
    setSimulation((prev) => ({ ...prev, is_streaming: !prev.is_streaming }));
  }, []);

  const setIntervalSpeed = useCallback((ms: number) => {
    setSimulation((prev) => ({ ...prev, interval_ms: ms }));
  }, []);

  const updateAlertList = useCallback(
    (updater: (list: IncidentAlert[]) => IncidentAlert[]) => {
      setAlerts(updater);
      setReplaySession((prevSession) => {
        if (!prevSession) return prevSession;
        return {
          ...prevSession,
          frames: prevSession.frames.map((frame) => ({
            ...frame,
            alerts: updater(frame.alerts),
          })),
        };
      });
    },
    []
  );

  const acknowledgeAlert = useCallback(
    (alertId: string) => {
      updateAlertList((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                is_acknowledged: true,
                case_status: a.case_status && a.case_status !== 'Open' ? a.case_status : 'Investigating',
              }
            : a
        )
      );
    },
    [updateAlertList]
  );

  const updateAlertCaseStatus = useCallback(
    (alertId: string, caseStatus: CaseStatus) => {
      updateAlertList((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                case_status: caseStatus,
                is_acknowledged: caseStatus !== 'Open',
              }
            : a
        )
      );
    },
    [updateAlertList]
  );

  const toggleAlertSopStep = useCallback(
    (alertId: string, sopIndex: number) => {
      updateAlertList((prev) =>
        prev.map((a) => {
          if (a.id !== alertId) return a;
          const existing = a.completed_sops ?? [];
          const nextSops = existing.includes(sopIndex)
            ? existing.filter((i) => i !== sopIndex)
            : [...existing, sopIndex];
          return { ...a, completed_sops: nextSops };
        })
      );
    },
    [updateAlertList]
  );

  const addAlertDispatcherNote = useCallback(
    (alertId: string, text: string, author = 'SOC Dispatcher') => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const newNote = {
        id: `note_${Date.now()}`,
        timestamp_utc: new Date().toISOString(),
        author,
        text: trimmed,
      };
      updateAlertList((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                dispatcher_notes: [...(a.dispatcher_notes ?? []), newNote],
              }
            : a
        )
      );
    },
    [updateAlertList]
  );

  const importTelemetryFile = useCallback(
    (fileName: string, content: string) => {
      try {
        setReplayError(null);
        const session = parseTelemetryFile(fileName, content, INITIAL_VEHICLES, thresholds);
        setReplaySession(session);
        setReplayFrameIndex(0);
        setIsReplayPlaying(session.frames.length > 1);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to parse telemetry file.';
        setReplayError(msg);
      }
    },
    [thresholds]
  );

  const loadSampleReplay = useCallback(() => {
    setReplayError(null);
    const session = generateSampleEldTamperTrace(INITIAL_VEHICLES, thresholds);
    setReplaySession(session);
    setReplayFrameIndex(0);
    setIsReplayPlaying(true);
  }, [thresholds]);

  const saveCurrentSnapshot = useCallback(
    (customName?: string) => {
      const label =
        customName?.trim() ||
        `Fleet Snapshot (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`;
      const next = saveSessionRecordToStorage(label, vehiclesRef.current, alerts);
      setSavedSessions(next);
    },
    [alerts]
  );

  const loadSavedSnapshot = useCallback((recordId: string) => {
    const found = savedSessions.find((s) => s.id === recordId);
    if (!found) return;
    setReplayError(null);
    setReplaySession(found.session);
    setReplayFrameIndex(0);
    setIsReplayPlaying(false);
  }, [savedSessions]);

  const deleteSavedSnapshot = useCallback((recordId: string) => {
    const next = deleteSavedSessionFromStorage(recordId);
    setSavedSessions(next);
  }, []);

  const exitReplayMode = useCallback(() => {
    setReplaySession(null);
    setReplayFrameIndex(0);
    setIsReplayPlaying(false);
    setReplayError(null);
  }, []);

  const toggleReplayPlayback = useCallback(() => {
    setIsReplayPlaying((prev) => {
      if (!prev && replaySession && replayFrameIndex >= replaySession.frames.length - 1) {
        setReplayFrameIndex(0);
      }
      return !prev;
    });
  }, [replaySession, replayFrameIndex]);

  const resetThresholds = useCallback(() => {
    setThresholds(DEFAULT_DETECTION_THRESHOLDS);
  }, []);

  const injectCustomTelemetry = useCallback(
    (injection: CustomTelemetryInjection) => {
      const createdAlerts: IncidentAlert[] = [];

      setVehicles((prev) =>
        prev.map((v) => {
          if (v.id !== injection.vehicleId) return v;

          const now = new Date().toISOString();
          const prevPacket = v.current_telemetry;
          const draftPacket: TelemetryPacket = {
            ...prevPacket,
            event_id: `evt_custom_${v.id.toLowerCase()}_${Date.now().toString().slice(-6)}`,
            timestamp_utc: now,
            location: {
              ...prevPacket.location,
              latitude: prevPacket.location.latitude + injection.latOffsetDeg,
              longitude: prevPacket.location.longitude + injection.lonOffsetDeg,
              hdop: injection.hdop,
              satellites_visible: injection.satellitesVisible,
            },
            engine: {
              ...prevPacket.engine,
              wheel_speed_kmh: injection.wheelSpeedKmh,
              speed_gps_kmh: injection.gpsSpeedKmh,
              engine_rpm: injection.engineRpm,
              ignition_status: injection.engineRpm > 0 || injection.wheelSpeedKmh > 0 ? 'ON' : 'OFF',
            },
            device: {
              ...prevPacket.device,
              tamper_switch: injection.externalPowerVolts < thresholds.minBusVoltage,
              external_power_volts: injection.externalPowerVolts,
              backup_battery_pct:
                injection.externalPowerVolts < thresholds.minBusVoltage ? 79 : 100,
            },
            calculated_speed_delta_kmh: Math.abs(injection.wheelSpeedKmh - injection.gpsSpeedKmh),
          };

          const evalRes = evaluateKinematicSanity(draftPacket, prevPacket, thresholds);
          const derivedStatus: VehicleStatus = evalRes.is_power_tampered
            ? 'Disconnected'
            : evalRes.is_spoofed || evalRes.is_impossible_travel
            ? 'Spoofed'
            : evalRes.is_jammed
            ? 'Jammed'
            : 'Normal';

          const finalPacket: TelemetryPacket = {
            ...draftPacket,
            anomaly_flags: {
              is_jammed: evalRes.is_jammed,
              is_spoofed: evalRes.is_spoofed,
              is_power_tampered: evalRes.is_power_tampered,
              is_hdop_spiked: evalRes.is_hdop_spiked,
              is_impossible_travel: evalRes.is_impossible_travel,
            },
            calculated_speed_delta_kmh: Math.round(evalRes.speed_delta_kmh * 10) / 10,
            anomaly_risk_score: evalRes.risk_score,
          };

          let nextAlert = v.last_alert;
          if (evalRes.new_alert) {
            const created: IncidentAlert = {
              ...evalRes.new_alert,
              id: `alt_cust_${v.id}_${Date.now()}`,
              vehicle_name: v.name,
              is_acknowledged: false,
              case_status: 'Open',
              completed_sops: [],
              dispatcher_notes: [],
            };
            nextAlert = created;
            createdAlerts.push(created);
          }

          return {
            ...v,
            status: derivedStatus,
            current_telemetry: finalPacket,
            history: [...v.history, finalPacket].slice(-30),
            last_alert: nextAlert,
          };
        })
      );

      if (createdAlerts.length > 0) {
        setAlerts((prev) => [...createdAlerts, ...prev]);
      }
    },
    [thresholds]
  );

  const simulateSlowDriftSpoof = useCallback((targetVehicleId?: string) => {
    const candidates = vehiclesRef.current.filter((v) => v.status === 'Normal');
    const target = targetVehicleId
      ? vehiclesRef.current.find((v) => v.id === targetVehicleId)
      : candidates[0] || vehiclesRef.current[0];

    if (!target) return;
    slowDriftMapRef.current[target.id] = 1;
  }, []);

  // Automatically route new live alerts through enabled webhook rules
  useEffect(() => {
    if (replaySession) return;
    const newLogs: WebhookDeliveryLog[] = [];

    for (const alert of alerts) {
      if (dispatchedAlertIdsRef.current.has(alert.id)) continue;
      dispatchedAlertIdsRef.current.add(alert.id);
      const vehicle = vehiclesRef.current.find((v) => v.id === alert.vehicle_id);
      if (!vehicle) continue;

      const logs = createWebhookDeliveryLogs(
        alert,
        vehicle,
        webhookRulesRef.current,
        (logId, finalStatus) => {
          setWebhookLogs((prev) =>
            prev.map((l) => (l.id === logId ? { ...l, status: finalStatus } : l))
          );
        }
      );
      newLogs.push(...logs);
    }

    if (newLogs.length > 0) {
      setWebhookLogs((prev) => [...newLogs, ...prev].slice(0, 50));
    }
  }, [alerts, replaySession]);

  const addWebhookRule = useCallback((rule: Omit<WebhookRule, 'id'>) => {
    const newRule: WebhookRule = {
      ...rule,
      id: `wh_${Date.now()}`,
    };
    setWebhookRules((prev) => {
      const next = [newRule, ...prev];
      saveWebhookRulesToStorage(next);
      return next;
    });
  }, []);

  const toggleWebhookRule = useCallback((ruleId: string) => {
    setWebhookRules((prev) => {
      const next = prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r));
      saveWebhookRulesToStorage(next);
      return next;
    });
  }, []);

  const deleteWebhookRule = useCallback((ruleId: string) => {
    setWebhookRules((prev) => {
      const next = prev.filter((r) => r.id !== ruleId);
      saveWebhookRulesToStorage(next);
      return next;
    });
  }, []);

  const sendTestWebhook = useCallback((ruleId: string) => {
    const rule = webhookRulesRef.current.find((r) => r.id === ruleId);
    if (!rule) return;
    const sampleVehicle =
      vehiclesRef.current.find((v) => v.status !== 'Normal') || vehiclesRef.current[0];
    if (!sampleVehicle) return;

    const testAlert: IncidentAlert = {
      id: `alt_test_${Date.now()}`,
      vehicle_id: sampleVehicle.id,
      vehicle_name: sampleVehicle.name,
      timestamp_utc: new Date().toISOString(),
      threat_type: 'GPS Jamming',
      severity: rule.min_severity,
      headline: `[TEST] Webhook Verification for ${sampleVehicle.name}`,
      physical_evidence: 'Synthetic test payload verifying Slack/Teams/PagerDuty routing rule.',
      kinematic_delta: 'Delta: 95.0 km/h | HDOP: 6.4 | Satellites: 0',
      sop_actions: ['Confirm webhook endpoint connectivity and alert formatting.'],
      is_acknowledged: false,
    };

    const logs = createWebhookDeliveryLogs(
      testAlert,
      { ...sampleVehicle, cargo_value_usd: Math.max(sampleVehicle.cargo_value_usd, rule.min_cargo_value_usd) },
      [{ ...rule, enabled: true }],
      (logId, finalStatus) => {
        setWebhookLogs((prev) =>
          prev.map((l) => (l.id === logId ? { ...l, status: finalStatus } : l))
        );
      }
    );

    if (logs.length > 0) {
      setWebhookLogs((prev) => [...logs, ...prev].slice(0, 50));
    }
  }, []);

  const activeVehicles = replaySession
    ? replaySession.frames[replayFrameIndex]?.vehicles ?? vehicles
    : vehicles;

  const activeAlerts = replaySession
    ? replaySession.frames[replayFrameIndex]?.alerts ?? alerts
    : alerts;

  const selectedVehicle = activeVehicles.find((v) => v.id === selectedVehicleId) || null;

  return {
    vehicles: activeVehicles,
    alerts: activeAlerts,
    simulation,
    selectedVehicle,
    selectedVehicleId,
    setSelectedVehicleId,
    stepSimulation,
    simulateJammingAttack,
    simulateSpoofingAttack,
    simulatePowerTamper,
    simulateSlowDriftSpoof,
    injectCustomTelemetry,
    resetFleet,
    toggleStreaming,
    setIntervalSpeed,
    acknowledgeAlert,
    updateAlertCaseStatus,
    toggleAlertSopStep,
    addAlertDispatcherNote,
    thresholds,
    setThresholds,
    resetThresholds,
    replaySession,
    replayFrameIndex,
    setReplayFrameIndex,
    isReplayPlaying,
    toggleReplayPlayback,
    replayError,
    setReplayError,
    savedSessions,
    importTelemetryFile,
    loadSampleReplay,
    saveCurrentSnapshot,
    loadSavedSnapshot,
    deleteSavedSnapshot,
    exitReplayMode,
    webhookRules,
    webhookLogs,
    addWebhookRule,
    toggleWebhookRule,
    deleteWebhookRule,
    sendTestWebhook,
  };
}
