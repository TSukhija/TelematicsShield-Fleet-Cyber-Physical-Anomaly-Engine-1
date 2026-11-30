import React, { useState } from 'react';
import { Sliders, Send, RotateCcw, TrendingUp } from 'lucide-react';
import {
  Vehicle,
  DetectionThresholds,
  CustomTelemetryInjection,
} from '../../types/telematics';

interface CustomTelemetryLabProps {
  vehicles: Vehicle[];
  thresholds: DetectionThresholds;
  onUpdateThresholds: (next: DetectionThresholds) => void;
  onResetThresholds: () => void;
  onInjectCustomTelemetry: (injection: CustomTelemetryInjection) => void;
  onSimulateSlowDrift: (vehicleId: string) => void;
  disabled?: boolean;
}

export const CustomTelemetryLab: React.FC<CustomTelemetryLabProps> = ({
  vehicles,
  thresholds,
  onUpdateThresholds,
  onResetThresholds,
  onInjectCustomTelemetry,
  onSimulateSlowDrift,
  disabled = false,
}) => {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    vehicles[0]?.id || 'TRUCK-101'
  );
  const [wheelSpeedKmh, setWheelSpeedKmh] = useState<number>(92);
  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number>(18);
  const [engineRpm, setEngineRpm] = useState<number>(1420);
  const [satellitesVisible, setSatellitesVisible] = useState<number>(2);
  const [hdop, setHdop] = useState<number>(5.4);
  const [externalPowerVolts, setExternalPowerVolts] = useState<number>(13.8);
  const [latOffsetDeg, setLatOffsetDeg] = useState<number>(0);
  const [lonOffsetDeg, setLonOffsetDeg] = useState<number>(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleInject = () => {
    onInjectCustomTelemetry({
      vehicleId: selectedVehicleId,
      wheelSpeedKmh,
      gpsSpeedKmh,
      engineRpm,
      satellitesVisible,
      hdop,
      externalPowerVolts,
      latOffsetDeg,
      lonOffsetDeg,
    });
    setFeedback(`Injected custom J1939 + GNSS packet into ${selectedVehicleId}.`);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleSlowDrift = () => {
    onSimulateSlowDrift(selectedVehicleId);
    setFeedback(`Slow-drift SDR spoofing armed on ${selectedVehicleId} — watch next 2–4 ticks.`);
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <div className="mt-4 pt-4 border-t border-editorial-border-subtle grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left: Per-Vehicle Custom Telemetry Packet Injector */}
      <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-serif font-bold text-sm text-editorial-ink">
              Custom Telemetry Packet Injector
            </h3>
            <p className="text-[11px] text-editorial-ink-muted">
              Override J1939 wheel ticks, GNSS fix, and power bus per vehicle.
            </p>
          </div>
          <select
            id="injector-vehicle-select"
            name="injectorVehicleId"
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border text-xs font-mono text-editorial-ink"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} ({v.status})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Wheel (km/h)</span>
            <input
              id="inj-wheel-speed"
              name="injWheelSpeed"
              type="number"
              min={0}
              max={150}
              value={wheelSpeedKmh}
              onChange={(e) => setWheelSpeedKmh(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">GNSS (km/h)</span>
            <input
              id="inj-gps-speed"
              name="injGpsSpeed"
              type="number"
              min={0}
              max={400}
              value={gpsSpeedKmh}
              onChange={(e) => setGpsSpeedKmh(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Engine RPM</span>
            <input
              id="inj-rpm"
              name="injRpm"
              type="number"
              min={0}
              max={3000}
              step={50}
              value={engineRpm}
              onChange={(e) => setEngineRpm(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Satellites</span>
            <input
              id="inj-sats"
              name="injSats"
              type="number"
              min={0}
              max={16}
              value={satellitesVisible}
              onChange={(e) => setSatellitesVisible(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">HDOP</span>
            <input
              id="inj-hdop"
              name="injHdop"
              type="number"
              min={0.5}
              max={15}
              step={0.1}
              value={hdop}
              onChange={(e) => setHdop(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Bus Volts (V)</span>
            <input
              id="inj-volts"
              name="injVolts"
              type="number"
              min={0}
              max={16}
              step={0.1}
              value={externalPowerVolts}
              onChange={(e) => setExternalPowerVolts(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Lat Jump (°)</span>
            <input
              id="inj-lat-offset"
              name="injLatOffset"
              type="number"
              min={-5}
              max={5}
              step={0.05}
              value={latOffsetDeg}
              onChange={(e) => setLatOffsetDeg(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-editorial-ink-muted">Lon Jump (°)</span>
            <input
              id="inj-lon-offset"
              name="injLonOffset"
              type="number"
              min={-5}
              max={5}
              step={0.05}
              value={lonOffsetDeg}
              onChange={(e) => setLonOffsetDeg(Number(e.target.value))}
              className="bg-editorial-surface px-2.5 py-1.5 rounded-xl border border-editorial-border font-mono text-editorial-ink"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={handleInject}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-2xl bg-editorial-ink text-editorial-surface text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Inject Custom Packet</span>
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={handleSlowDrift}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-ochre-50 hover:bg-ochre-100 text-ochre-800 border border-ochre-200 text-xs font-semibold disabled:opacity-40"
              title="Gradually drifts GNSS coordinates over consecutive ticks until Haversine threshold trips"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Slow-Drift Spoof</span>
            </button>
          </div>

          {feedback && (
            <span className="text-[11px] font-medium text-sage-700">{feedback}</span>
          )}
        </div>
      </div>

      {/* Right: Live Detection Threshold Tuning Lab */}
      <div className="bg-editorial-surface-warm p-4 rounded-2xl border border-editorial-border-subtle">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-sage-700" />
            <div>
              <h3 className="font-serif font-bold text-sm text-editorial-ink">
                Kinematic Detection Threshold Tuning
              </h3>
              <p className="text-[11px] text-editorial-ink-muted">
                Tune live rules used by custom injection, drift detection & CSV replay.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetThresholds}
            className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-editorial-surface hover:bg-editorial-surface-muted border border-editorial-border text-[11px] font-medium text-editorial-ink-secondary"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Defaults</span>
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="th-jam-delta" className="text-editorial-ink-secondary w-48">
              Jamming Speed Delta
            </label>
            <input
              id="th-jam-delta"
              name="jammingDeltaKmh"
              type="range"
              min={10}
              max={60}
              value={thresholds.jammingDeltaKmh}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, jammingDeltaKmh: Number(e.target.value) })
              }
              className="flex-1 accent-terracotta-600"
            />
            <span className="font-mono font-bold text-editorial-ink w-20 text-right">
              &gt; {thresholds.jammingDeltaKmh} km/h
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="th-jam-rpm" className="text-editorial-ink-secondary w-48">
              Min Engine RPM (Jam)
            </label>
            <input
              id="th-jam-rpm"
              name="jammingMinRpm"
              type="range"
              min={400}
              max={1400}
              step={50}
              value={thresholds.jammingMinRpm}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, jammingMinRpm: Number(e.target.value) })
              }
              className="flex-1 accent-terracotta-600"
            />
            <span className="font-mono font-bold text-editorial-ink w-20 text-right">
              &gt; {thresholds.jammingMinRpm}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="th-spoof-speed" className="text-editorial-ink-secondary w-48">
              Impossible Travel Max
            </label>
            <input
              id="th-spoof-speed"
              name="spoofingMaxSpeedKmh"
              type="range"
              min={95}
              max={240}
              step={5}
              value={thresholds.spoofingMaxSpeedKmh}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, spoofingMaxSpeedKmh: Number(e.target.value) })
              }
              className="flex-1 accent-ochre-600"
            />
            <span className="font-mono font-bold text-editorial-ink w-20 text-right">
              &gt; {thresholds.spoofingMaxSpeedKmh} km/h
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="th-hdop" className="text-editorial-ink-secondary w-48">
              HDOP Spike Threshold
            </label>
            <input
              id="th-hdop"
              name="hdopSpikeThreshold"
              type="range"
              min={2.0}
              max={9.0}
              step={0.5}
              value={thresholds.hdopSpikeThreshold}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, hdopSpikeThreshold: Number(e.target.value) })
              }
              className="flex-1 accent-sage-600"
            />
            <span className="font-mono font-bold text-editorial-ink w-20 text-right">
              &gt; {thresholds.hdopSpikeThreshold.toFixed(1)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="th-volts" className="text-editorial-ink-secondary w-48">
              Min OBD-II Bus Voltage
            </label>
            <input
              id="th-volts"
              name="minBusVoltage"
              type="range"
              min={5.0}
              max={12.0}
              step={0.5}
              value={thresholds.minBusVoltage}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, minBusVoltage: Number(e.target.value) })
              }
              className="flex-1 accent-slateearth-600"
            />
            <span className="font-mono font-bold text-editorial-ink w-20 text-right">
              &lt; {thresholds.minBusVoltage.toFixed(1)} V
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
