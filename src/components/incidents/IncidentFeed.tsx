import React, { useState } from 'react';
import { IncidentAlert, Vehicle, CaseStatus } from '../../types/telematics';
import {
  Zap,
  Radio,
  PowerOff,
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
  CheckSquare,
  Square,
  MessageSquarePlus,
  Printer,
} from 'lucide-react';
import { exportVehiclePrintableDossier } from '../../utils/exportReport';

interface IncidentFeedProps {
  alerts: IncidentAlert[];
  vehicles: Vehicle[];
  onSelectVehicle: (vehicle: Vehicle) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onUpdateCaseStatus: (alertId: string, status: CaseStatus) => void;
  onToggleSopStep: (alertId: string, sopIndex: number) => void;
  onAddDispatcherNote: (alertId: string, text: string) => void;
}

const CASE_STATUSES: CaseStatus[] = ['Open', 'Investigating', 'Escalated', 'Resolved'];

export const IncidentFeed: React.FC<IncidentFeedProps> = ({
  alerts,
  vehicles,
  onSelectVehicle,
  onAcknowledgeAlert,
  onUpdateCaseStatus,
  onToggleSopStep,
  onAddDispatcherNote,
}) => {
  const [caseFilter, setCaseFilter] = useState<CaseStatus | 'All'>('All');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const filteredAlerts = alerts.filter((alert) => {
    const status: CaseStatus = alert.case_status ?? (alert.is_acknowledged ? 'Resolved' : 'Open');
    return caseFilter === 'All' || status === caseFilter;
  });

  const unresolvedCount = alerts.filter(
    (a) => (a.case_status ?? 'Open') !== 'Resolved' && !a.is_acknowledged
  ).length;

  return (
    <div className="bg-editorial-surface rounded-3xl border border-editorial-border p-5 shadow-soft-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 mb-4 border-b border-editorial-border-subtle">
        <div className="flex items-center space-x-2">
          <div className="p-2 rounded-2xl bg-terracotta-50 text-terracotta-700 border border-terracotta-200">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-lg text-editorial-ink">
              Live Cyber-Physical Incident Case Management
            </h3>
            <p className="text-xs text-editorial-ink-secondary">
              Interactive SOP checklists, dispatcher audit notes, and printable compliance dossiers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...CASE_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setCaseFilter(st)}
              className={`px-2.5 py-1 rounded-2xl text-xs font-medium transition-colors ${
                caseFilter === st
                  ? 'bg-editorial-ink text-editorial-surface font-semibold'
                  : 'bg-editorial-surface-warm text-editorial-ink-secondary border border-editorial-border hover:bg-editorial-surface'
              }`}
            >
              {st}
            </button>
          ))}
          <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-editorial-surface-warm text-editorial-ink-secondary border border-editorial-border ml-1">
            {unresolvedCount} Unresolved
          </span>
        </div>
      </div>

      {filteredAlerts.length === 0 ? (
        <div className="text-center py-10 text-editorial-ink-muted">
          <CheckCircle2 className="w-8 h-8 text-sage-600 mx-auto mb-2" />
          <p className="text-sm font-serif font-medium text-editorial-ink">
            No Incidents Matching Filter
          </p>
          <p className="text-xs text-editorial-ink-muted mt-0.5">
            All fleet telematics streams are kinematic-consistent or filtered out.
          </p>
        </div>
      ) : (
        <div className="space-y-4 max-h-[680px] overflow-y-auto pr-1">
          {filteredAlerts.map((alert) => {
            const vehicle = vehicles.find((v) => v.id === alert.vehicle_id);
            const isJam = alert.threat_type === 'GPS Jamming';
            const isSpoof = alert.threat_type === 'GNSS Spoofing';
            const caseStatus: CaseStatus =
              alert.case_status ?? (alert.is_acknowledged ? 'Resolved' : 'Open');
            const completedSops = alert.completed_sops ?? [];
            const notes = alert.dispatcher_notes ?? [];
            const draft = noteDrafts[alert.id] ?? '';

            return (
              <div
                key={alert.id}
                className={`p-4 rounded-2xl border transition-all ${
                  caseStatus === 'Resolved'
                    ? 'bg-editorial-surface-muted/40 border-editorial-border opacity-80'
                    : isJam
                    ? 'bg-terracotta-50/30 border-terracotta-200'
                    : isSpoof
                    ? 'bg-ochre-50/30 border-ochre-200'
                    : 'bg-slateearth-50/30 border-slateearth-200'
                }`}
              >
                {/* Alert Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-2">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`p-1.5 rounded-xl ${
                        isJam
                          ? 'bg-terracotta-100 text-terracotta-800'
                          : isSpoof
                          ? 'bg-ochre-100 text-ochre-800'
                          : 'bg-slateearth-100 text-slateearth-800'
                      }`}
                    >
                      {isJam ? (
                        <Zap className="w-4 h-4" />
                      ) : isSpoof ? (
                        <Radio className="w-4 h-4" />
                      ) : (
                        <PowerOff className="w-4 h-4" />
                      )}
                    </span>
                    <div>
                      <h4 className="font-serif font-bold text-sm text-editorial-ink">
                        {alert.headline}
                      </h4>
                      <div className="flex flex-wrap items-center space-x-2 text-[11px] text-editorial-ink-muted mt-0.5">
                        <span className="font-mono font-medium text-editorial-ink-secondary">
                          {alert.vehicle_name}
                        </span>
                        <span>•</span>
                        <span>{new Date(alert.timestamp_utc).toLocaleTimeString()}</span>
                        <span>•</span>
                        <span className="font-mono text-editorial-ink-secondary">
                          {completedSops.length}/{alert.sop_actions.length} SOPs Done
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      id={`case-status-${alert.id}`}
                      name={`caseStatus_${alert.id}`}
                      value={caseStatus}
                      onChange={(e) => onUpdateCaseStatus(alert.id, e.target.value as CaseStatus)}
                      className="text-xs font-semibold px-2.5 py-1 rounded-xl border border-editorial-border bg-editorial-surface text-editorial-ink"
                    >
                      {CASE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          Case: {st}
                        </option>
                      ))}
                    </select>

                    <span
                      className={`text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded-full border ${
                        alert.severity === 'critical'
                          ? 'bg-terracotta-100 text-terracotta-800 border-terracotta-300'
                          : 'bg-ochre-100 text-ochre-800 border-ochre-300'
                      }`}
                    >
                      {alert.severity}
                    </span>
                  </div>
                </div>

                {/* Evidence snippet */}
                <p className="text-xs text-editorial-ink-secondary mb-3 bg-editorial-surface rounded-xl p-2.5 border border-editorial-border-subtle leading-relaxed">
                  {alert.physical_evidence}
                </p>

                {/* Interactive SOP Checklist */}
                <div className="mb-3 space-y-1.5">
                  <span className="text-[11px] font-semibold text-editorial-ink-muted uppercase tracking-wider">
                    Dispatcher SOP Checklist:
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {alert.sop_actions.map((sop, idx) => {
                      const isDone = completedSops.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onToggleSopStep(alert.id, idx)}
                          className={`flex items-start space-x-2 text-left text-xs p-2 rounded-xl border transition-colors ${
                            isDone
                              ? 'bg-sage-50/70 border-sage-200 text-sage-800 line-through'
                              : 'bg-editorial-surface border-editorial-border-subtle text-editorial-ink-secondary hover:bg-editorial-surface-warm'
                          }`}
                        >
                          {isDone ? (
                            <CheckSquare className="w-3.5 h-3.5 text-sage-700 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-editorial-ink-muted shrink-0 mt-0.5" />
                          )}
                          <span>{sop}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dispatcher Notes Timeline & Composer */}
                <div className="mb-3 bg-editorial-surface rounded-xl p-2.5 border border-editorial-border-subtle space-y-2">
                  {notes.length > 0 && (
                    <div className="space-y-1">
                      {notes.map((n) => (
                        <div key={n.id} className="text-xs text-editorial-ink-secondary flex justify-between gap-2">
                          <span>
                            <strong className="text-editorial-ink">{n.author}:</strong> {n.text}
                          </span>
                          <span className="text-[10px] font-mono text-editorial-ink-muted shrink-0">
                            {new Date(n.timestamp_utc).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      id={`note-input-${alert.id}`}
                      name={`noteInput_${alert.id}`}
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [alert.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draft.trim()) {
                          onAddDispatcherNote(alert.id, draft);
                          setNoteDrafts((prev) => ({ ...prev, [alert.id]: '' }));
                        }
                      }}
                      placeholder="Log dispatcher audit note (e.g., called driver via satphone)..."
                      className="flex-1 bg-editorial-surface-warm px-3 py-1.5 rounded-xl border border-editorial-border text-xs text-editorial-ink placeholder-editorial-ink-faint focus:outline-none focus:border-editorial-border-focus"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!draft.trim()) return;
                        onAddDispatcherNote(alert.id, draft);
                        setNoteDrafts((prev) => ({ ...prev, [alert.id]: '' }));
                      }}
                      className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-editorial-surface-warm hover:bg-editorial-surface border border-editorial-border text-xs font-semibold text-editorial-ink"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>Add Note</span>
                    </button>
                  </div>
                </div>

                {/* Alert Footer Actions */}
                <div className="flex flex-wrap items-center justify-between pt-2 border-t border-editorial-border-subtle gap-2">
                  <button
                    type="button"
                    onClick={() => onAcknowledgeAlert(alert.id)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-xl border transition-colors ${
                      alert.is_acknowledged
                        ? 'bg-sage-50 text-sage-700 border-sage-200'
                        : 'bg-editorial-surface hover:bg-editorial-surface-warm text-editorial-ink-secondary border-editorial-border'
                    }`}
                  >
                    {alert.is_acknowledged ? '✓ Acknowledged' : 'Acknowledge Incident'}
                  </button>

                  <div className="flex items-center gap-2">
                    {vehicle && (
                      <>
                        <button
                          type="button"
                          onClick={() => exportVehiclePrintableDossier(vehicle, alert)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-editorial-surface hover:bg-editorial-surface-warm text-editorial-ink border border-editorial-border flex items-center space-x-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print / PDF Dossier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(vehicle)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-editorial-ink text-editorial-surface hover:opacity-90 transition-opacity flex items-center space-x-1 shadow-soft-xs"
                        >
                          <span>Inspect {vehicle.id}</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
