import React, { useState, useEffect } from 'react';
import { Vehicle, IncidentAlert } from '../../types/telematics';
import { 
  X, 
  Download, 
  Activity, 
  BrainCircuit, 
  ShieldAlert, 
  Cpu, 
  CheckCircle, 
  RotateCw,
  Sparkles,
  Printer
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  CartesianGrid
} from 'recharts';
import { generateThreatBriefing, LLMTriageResult } from '../../services/llmTriaging';
import {
  exportVehicleIncidentReportCsv,
  exportVehiclePrintableDossier,
} from '../../utils/exportReport';

interface ForensicInspectorModalProps {
  vehicle: Vehicle | null;
  onClose: () => void;
  latestAlert?: IncidentAlert;
}

export const ForensicInspectorModal: React.FC<ForensicInspectorModalProps> = ({
  vehicle,
  onClose,
  latestAlert,
}) => {
  const [llmResult, setLlmResult] = useState<LLMTriageResult | null>(null);
  const [isLoadingLLM, setIsLoadingLLM] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'kinematics' | 'ai_briefing' | 'raw_packet'>('kinematics');

  useEffect(() => {
    if (vehicle && vehicle.status !== 'Normal') {
      setIsLoadingLLM(true);
      generateThreatBriefing(vehicle, vehicle.current_telemetry)
        .then((res) => {
          setLlmResult(res);
          setIsLoadingLLM(false);
        })
        .catch(() => setIsLoadingLLM(false));
    } else {
      setLlmResult(null);
    }
  }, [vehicle]);

  if (!vehicle) return null;

  // Format historical packets for Recharts
  const chartData = vehicle.history.map((packet, idx) => ({
    time: new Date(packet.timestamp_utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    rawIndex: idx,
    wheelSpeed: packet.engine.wheel_speed_kmh,
    gpsSpeed: packet.engine.speed_gps_kmh,
    rpm: packet.engine.engine_rpm,
    hdop: packet.location.hdop,
    delta: packet.calculated_speed_delta_kmh,
    isAnomalous: packet.anomaly_flags.is_jammed || packet.anomaly_flags.is_spoofed,
  }));

  const isJammed = vehicle.status === 'Jammed';
  const isNormal = vehicle.status === 'Normal';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-editorial-ink/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-editorial-surface w-full max-w-5xl max-h-[92vh] rounded-3xl border border-editorial-border shadow-soft-xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-editorial-border bg-editorial-surface-warm flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-2xl ${
              isNormal 
                ? 'bg-sage-100 text-sage-800' 
                : isJammed 
                ? 'bg-terracotta-100 text-terracotta-800' 
                : 'bg-ochre-100 text-ochre-800'
            }`}>
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-serif font-bold text-editorial-ink">
                  {vehicle.name}
                </h2>
                <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                  isNormal
                    ? 'bg-sage-50 text-sage-800 border-sage-200'
                    : isJammed
                    ? 'bg-terracotta-50 text-terracotta-800 border-terracotta-300 animate-pulse'
                    : 'bg-ochre-50 text-ochre-800 border-ochre-300 animate-pulse'
                }`}>
                  {vehicle.status}
                </span>
                <span className="text-xs font-mono text-editorial-ink-muted">
                  VIN: {vehicle.vin}
                </span>
              </div>
              <p className="text-xs text-editorial-ink-secondary mt-0.5">
                {vehicle.model} • Driver: <strong className="text-editorial-ink font-semibold">{vehicle.driver_name}</strong> • Corridor: {vehicle.corridor}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => exportVehiclePrintableDossier(vehicle, latestAlert, llmResult)}
              className="flex items-center space-x-1.5 bg-editorial-ink hover:opacity-90 text-editorial-surface px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-soft-xs transition-opacity"
              title="Open Printable / PDF Forensic Compliance Dossier"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF Dossier</span>
            </button>
            <button
              onClick={() => exportVehicleIncidentReportCsv(vehicle, latestAlert, llmResult)}
              className="flex items-center space-x-1.5 bg-editorial-surface hover:bg-editorial-surface-warm text-editorial-ink border border-editorial-border px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-soft-xs transition-colors"
              title="Download Incident CSV Dossier"
            >
              <Download className="w-3.5 h-3.5 text-editorial-ink-muted" />
              <span>Export CSV Dossier</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-2xl hover:bg-editorial-surface-muted text-editorial-ink-muted hover:text-editorial-ink transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center space-x-2 px-6 pt-3 border-b border-editorial-border-subtle bg-editorial-surface">
          <button
            onClick={() => setActiveTab('kinematics')}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center space-x-1.5 border-b-2 transition-all ${
              activeTab === 'kinematics'
                ? 'border-editorial-ink text-editorial-ink'
                : 'border-transparent text-editorial-ink-muted hover:text-editorial-ink'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Kinematic Forensics (Recharts)</span>
          </button>
          <button
            onClick={() => setActiveTab('ai_briefing')}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center space-x-1.5 border-b-2 transition-all ${
              activeTab === 'ai_briefing'
                ? 'border-editorial-ink text-editorial-ink'
                : 'border-transparent text-editorial-ink-muted hover:text-editorial-ink'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-ochre-600" />
            <span>AI Threat Intelligence & SOP</span>
          </button>
          <button
            onClick={() => setActiveTab('raw_packet')}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center space-x-1.5 border-b-2 transition-all ${
              activeTab === 'raw_packet'
                ? 'border-editorial-ink text-editorial-ink'
                : 'border-transparent text-editorial-ink-muted hover:text-editorial-ink'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Raw J1939 Telematics JSON</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Diagnostic Metrics Quick Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">J1939 Wheel Speed</span>
              <div className="text-lg font-serif font-bold text-editorial-ink">
                {vehicle.current_telemetry.engine.wheel_speed_kmh.toFixed(1)} km/h
              </div>
            </div>
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">GNSS Speed Delta</span>
              <div className={`text-lg font-serif font-bold ${
                vehicle.current_telemetry.calculated_speed_delta_kmh > 15 ? 'text-terracotta-700' : 'text-editorial-ink'
              }`}>
                {vehicle.current_telemetry.calculated_speed_delta_kmh.toFixed(1)} km/h
              </div>
            </div>
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">Engine RPM</span>
              <div className="text-lg font-serif font-bold text-editorial-ink">
                {vehicle.current_telemetry.engine.engine_rpm}
              </div>
            </div>
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">Satellites & HDOP</span>
              <div className="text-lg font-serif font-bold text-editorial-ink">
                {vehicle.current_telemetry.location.satellites_visible} ({vehicle.current_telemetry.location.hdop.toFixed(1)})
              </div>
            </div>
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">Bus Voltage</span>
              <div className="text-lg font-serif font-bold text-editorial-ink">
                {vehicle.current_telemetry.device.external_power_volts.toFixed(1)}V
              </div>
            </div>
            <div className="bg-editorial-surface-warm p-3 rounded-2xl border border-editorial-border-subtle">
              <span className="text-[10px] uppercase font-mono text-editorial-ink-muted">Cargo Value</span>
              <div className="text-lg font-serif font-bold text-editorial-ink">
                ${(vehicle.cargo_value_usd / 1000).toFixed(0)}k
              </div>
            </div>
          </div>

          {/* TAB 1: Kinematic Time-Series Forensic Recharts Visualization */}
          {activeTab === 'kinematics' && (
            <div className="space-y-4">
              <div className="bg-editorial-surface-warm p-4 rounded-3xl border border-editorial-border">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="font-serif font-bold text-base text-editorial-ink">
                      Dual-Line Kinematic Time-Series (Last 30 Telemetry Packets)
                    </h4>
                    <p className="text-xs text-editorial-ink-secondary">
                      Comparing Physical J1939 CAN Wheel Speed vs Satellite Fix Speed. Divergence &gt; 15 km/h highlights cyber-physical anomalies.
                    </p>
                  </div>
                  <div className="flex items-center space-x-3 text-xs font-mono">
                    <span className="flex items-center gap-1.5 text-editorial-ink">
                      <span className="w-3 h-0.5 bg-[#23211E]"></span> J1939 Wheel Speed
                    </span>
                    <span className="flex items-center gap-1.5 text-terracotta-600">
                      <span className="w-3 h-0.5 bg-[#C2593F]"></span> GNSS Fix Speed
                    </span>
                  </div>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                      <XAxis 
                        dataKey="time" 
                        stroke="#887F75" 
                        fontSize={11} 
                        tickLine={false}
                      />
                      <YAxis 
                        stroke="#887F75" 
                        fontSize={11} 
                        unit=" km/h" 
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E8E4DC',
                          borderRadius: '1rem',
                          boxShadow: '0 10px 25px -4px rgba(35, 33, 30, 0.1)',
                          fontSize: '12px',
                          fontFamily: 'Plus Jakarta Sans',
                        }}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="wheelSpeed"
                        name="J1939 Wheel Speed (km/h)"
                        stroke="#23211E"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: '#23211E' }}
                        activeDot={{ r: 6 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="gpsSpeed"
                        name="GNSS Fix Speed (km/h)"
                        stroke="#C2593F"
                        strokeWidth={2.5}
                        strokeDasharray={isJammed ? '4 4' : undefined}
                        dot={{ r: 3, fill: '#C2593F' }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AI Threat Intelligence & Dispatcher SOP Briefing */}
          {activeTab === 'ai_briefing' && (
            <div className="space-y-4">
              {isLoadingLLM ? (
                <div className="bg-editorial-surface-warm p-10 rounded-3xl border border-editorial-border text-center">
                  <RotateCw className="w-8 h-8 text-ochre-600 animate-spin mx-auto mb-3" />
                  <p className="font-serif font-bold text-editorial-ink text-base">
                    Synthesizing Cyber-Physical Threat Intelligence...
                  </p>
                  <p className="text-xs text-editorial-ink-muted mt-1">
                    Querying multi-provider LLM & kinematic heuristic triage engine
                  </p>
                </div>
              ) : llmResult ? (
                <div className="bg-editorial-surface-warm p-6 rounded-3xl border border-editorial-border space-y-5">
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-editorial-border-subtle">
                    <div>
                      <div className="flex items-center space-x-2">
                        <h4 className="font-serif font-bold text-lg text-editorial-ink">
                          {llmResult.headline}
                        </h4>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-editorial-surface text-editorial-ink-secondary border border-editorial-border">
                          Source: {llmResult.source.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-terracotta-700 font-semibold mt-1">
                        Threat Classification: {llmResult.threat_classification}
                      </p>
                    </div>
                  </div>

                  {/* Kinematic Root Cause */}
                  <div>
                    <h5 className="text-xs font-semibold text-editorial-ink uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <BrainCircuit className="w-3.5 h-3.5 text-ochre-600" />
                      Cyber-Physical Root Cause & Anomaly Analysis:
                    </h5>
                    <p className="text-xs text-editorial-ink-secondary bg-editorial-surface p-4 rounded-2xl border border-editorial-border-subtle leading-relaxed">
                      {llmResult.kinematic_explanation}
                    </p>
                  </div>

                  {/* SOP Immediate Dispatcher Steps */}
                  <div>
                    <h5 className="text-xs font-semibold text-editorial-ink uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-terracotta-600" />
                      Mandatory Emergency Dispatcher Standard Operating Procedures (SOP):
                    </h5>
                    <div className="space-y-2">
                      {llmResult.recommended_sop.map((sop, idx) => (
                        <div
                          key={idx}
                          className="flex items-start space-x-2.5 bg-editorial-surface p-3 rounded-2xl border border-editorial-border-subtle text-xs text-editorial-ink-secondary"
                        >
                          <span className="w-5 h-5 rounded-full bg-editorial-surface-warm text-editorial-ink font-mono font-bold text-[11px] flex items-center justify-center border border-editorial-border shrink-0">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{sop}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Regulatory & Hardware Origin */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                    <div className="bg-editorial-surface p-3 rounded-2xl border border-editorial-border-subtle">
                      <span className="text-[10px] text-editorial-ink-muted uppercase font-mono">Estimated Attack Vector</span>
                      <p className="font-semibold text-editorial-ink mt-0.5">{llmResult.threat_origin_estimate}</p>
                    </div>
                    <div className="bg-editorial-surface p-3 rounded-2xl border border-editorial-border-subtle">
                      <span className="text-[10px] text-editorial-ink-muted uppercase font-mono">Regulatory & Compliance Impact</span>
                      <p className="font-semibold text-editorial-ink mt-0.5">{llmResult.regulatory_impact}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-editorial-surface-warm p-8 rounded-3xl border border-editorial-border text-center text-editorial-ink-muted">
                  <CheckCircle className="w-8 h-8 text-sage-600 mx-auto mb-2" />
                  <p className="font-serif font-bold text-editorial-ink">Operational Normal Baseline</p>
                  <p className="text-xs text-editorial-ink-muted mt-1">
                    No active threat triggers on this vehicle. Telemetry is verified.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Raw J1939 Packet JSON */}
          {activeTab === 'raw_packet' && (
            <div className="bg-editorial-surface-warm p-4 rounded-3xl border border-editorial-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono font-semibold text-editorial-ink-secondary">
                  Latest Ingested Telematics Packet: {vehicle.current_telemetry.event_id}
                </span>
                <span className="text-[11px] font-mono text-editorial-ink-muted">
                  {vehicle.current_telemetry.timestamp_utc}
                </span>
              </div>
              <pre className="bg-editorial-surface p-4 rounded-2xl border border-editorial-border text-[11px] font-mono text-editorial-ink overflow-x-auto leading-relaxed max-h-80">
                {JSON.stringify(vehicle.current_telemetry, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-editorial-border bg-editorial-surface-warm flex items-center justify-between">
          <span className="text-xs text-editorial-ink-muted">
            TelematicsShield Forensics Engine • J1939 / GNSS Cross-Validator
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-editorial-ink hover:opacity-90 text-editorial-surface font-semibold text-xs rounded-2xl shadow-soft-xs transition-opacity"
          >
            Close Forensic Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
