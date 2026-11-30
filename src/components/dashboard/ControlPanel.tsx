import React, { useState } from 'react';
import { Zap, Navigation, PowerOff, RotateCcw, Search, Filter, Sliders } from 'lucide-react';
import {
  VehicleStatus,
  Vehicle,
  DetectionThresholds,
  CustomTelemetryInjection,
} from '../../types/telematics';
import { CustomTelemetryLab } from './CustomTelemetryLab';

interface ControlPanelProps {
  vehicles: Vehicle[];
  thresholds: DetectionThresholds;
  onUpdateThresholds: (next: DetectionThresholds) => void;
  onResetThresholds: () => void;
  onInjectCustomTelemetry: (injection: CustomTelemetryInjection) => void;
  onSimulateSlowDrift: (vehicleId: string) => void;
  isReplayMode?: boolean;
  onSimulateJamming: () => void;
  onSimulateSpoofing: () => void;
  onSimulatePowerTamper: () => void;
  onResetFleet: () => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  statusFilter: VehicleStatus | 'All';
  onStatusFilterChange: (status: VehicleStatus | 'All') => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  vehicles,
  thresholds,
  onUpdateThresholds,
  onResetThresholds,
  onInjectCustomTelemetry,
  onSimulateSlowDrift,
  isReplayMode = false,
  onSimulateJamming,
  onSimulateSpoofing,
  onSimulatePowerTamper,
  onResetFleet,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
}) => {
  const [showCustomLab, setShowCustomLab] = useState(false);
  return (
    <div className="bg-editorial-surface p-5 rounded-3xl border border-editorial-border shadow-soft-sm mb-6">
      {/* Top row: Section title and Threat Simulator Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-editorial-border-subtle">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-lg font-serif font-semibold text-editorial-ink">
              Cyber-Physical Attack Simulation & Filter Lab
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-editorial-surface-muted text-editorial-ink-secondary border border-editorial-border">
              Interactive Testbed
            </span>
          </div>
          <p className="text-xs text-editorial-ink-secondary mt-0.5">
            Inject synthetic RF attacks, evaluate kinematic discrepancy thresholds, and filter live commercial fleet assets.
          </p>
        </div>

        {/* Action Simulator Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Simulate Jamming */}
          <button
            onClick={onSimulateJamming}
            className="flex items-center space-x-2 bg-terracotta-50 hover:bg-terracotta-100 text-terracotta-700 border border-terracotta-200 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all shadow-soft-xs active:scale-[0.98]"
            title="Blinds GPS receiver (speed 0, 0 sats) while vehicle drives at 95+ km/h"
          >
            <Zap className="w-3.5 h-3.5 text-terracotta-600" />
            <span>Simulate Jamming</span>
          </button>

          {/* Simulate Spoofing */}
          <button
            onClick={onSimulateSpoofing}
            className="flex items-center space-x-2 bg-ochre-50 hover:bg-ochre-100 text-ochre-700 border border-ochre-200 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all shadow-soft-xs active:scale-[0.98]"
            title="Teleports coordinates 45+ miles off-route in 3 seconds"
          >
            <Navigation className="w-3.5 h-3.5 text-ochre-600" />
            <span>Simulate Spoofing</span>
          </button>

          {/* Simulate Power Tamper */}
          <button
            onClick={onSimulatePowerTamper}
            className="flex items-center space-x-2 bg-slateearth-50 hover:bg-slateearth-100 text-slateearth-700 border border-slateearth-200 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all shadow-soft-xs active:scale-[0.98]"
            title="Drops main OBD-II bus power during transit"
          >
            <PowerOff className="w-3.5 h-3.5 text-slateearth-600" />
            <span>Simulate Port Tamper</span>
          </button>

          {/* Reset Baseline */}
          <button
            onClick={onResetFleet}
            className="flex items-center space-x-2 bg-editorial-surface hover:bg-editorial-surface-warm text-editorial-ink-secondary hover:text-editorial-ink border border-editorial-border px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all shadow-soft-xs active:scale-[0.98]"
            title="Reset all vehicles to 100% normal operational baseline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Baseline</span>
          </button>

          {/* Toggle Custom Injector & Thresholds Lab */}
          <button
            type="button"
            onClick={() => setShowCustomLab((prev) => !prev)}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all shadow-soft-xs border ${
              showCustomLab
                ? 'bg-editorial-ink text-editorial-surface border-editorial-ink'
                : 'bg-sage-50 hover:bg-sage-100 text-sage-800 border-sage-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Custom Lab & Thresholds</span>
          </button>
        </div>
      </div>

      {/* Bottom row: Search bar and Category Status Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3.5">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-editorial-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="fleet-search-input"
            name="fleetSearch"
            type="text"
            placeholder="Search Vehicle ID, VIN, Driver, Cargo..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-editorial-surface-warm pl-9 pr-3.5 py-2 rounded-2xl border border-editorial-border text-xs text-editorial-ink placeholder-editorial-ink-faint focus:outline-none focus:border-editorial-border-focus focus:bg-editorial-surface transition-all font-sans"
          />
        </div>

        {/* Status Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          <span className="text-[11px] font-medium text-editorial-ink-muted mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" />
            Filter:
          </span>
          {(['All', 'Normal', 'Jammed', 'Spoofed', 'Disconnected'] as const).map((st) => (
            <button
              key={st}
              onClick={() => onStatusFilterChange(st)}
              className={`px-3 py-1.5 rounded-2xl text-xs font-medium transition-all ${
                statusFilter === st
                  ? 'bg-editorial-ink text-editorial-surface shadow-soft-xs font-semibold'
                  : 'bg-editorial-surface-warm hover:bg-editorial-surface text-editorial-ink-secondary border border-editorial-border'
              }`}
            >
              {st === 'All' ? 'All Assets' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Expandable Custom Telemetry Injector & Threshold Lab */}
      {showCustomLab && (
        <CustomTelemetryLab
          vehicles={vehicles}
          thresholds={thresholds}
          onUpdateThresholds={onUpdateThresholds}
          onResetThresholds={onResetThresholds}
          onInjectCustomTelemetry={onInjectCustomTelemetry}
          onSimulateSlowDrift={onSimulateSlowDrift}
          disabled={isReplayMode}
        />
      )}
    </div>
  );
};
