import { useState, useMemo } from 'react';
import { useTelematicsStream } from './hooks/useTelematicsStream';
import { Header } from './components/common/Header';
import { FleetMetrics } from './components/analytics/FleetMetrics';
import { ControlPanel } from './components/dashboard/ControlPanel';
import { ReplayImportBar } from './components/dashboard/ReplayImportBar';
import { FleetGrid } from './components/dashboard/FleetGrid';
import { TacticalMap } from './components/map/TacticalMap';
import { IncidentFeed } from './components/incidents/IncidentFeed';
import { ForensicInspectorModal } from './components/inspector/ForensicInspectorModal';
import { AboutPage } from './components/about/AboutPage';
import { RiskAndWebhooksPanel } from './components/analytics/RiskAndWebhooksPanel';
import { VehicleStatus, Vehicle } from './types/telematics';
import { LayoutGrid, Map as MapIcon, ShieldAlert, BookOpen, Layers, BarChart3 } from 'lucide-react';

export function App() {
  const {
    vehicles,
    alerts,
    simulation,
    selectedVehicle,
    selectedVehicleId,
    setSelectedVehicleId,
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
  } = useTelematicsStream();

  const [activeTab, setActiveTab] = useState<'grid' | 'map' | 'incidents' | 'analytics' | 'about'>('grid');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | 'All'>('All');

  // Filtered vehicles list
  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const matchesStatus = statusFilter === 'All' || v.status === statusFilter;
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        v.name.toLowerCase().includes(searchLower) ||
        v.id.toLowerCase().includes(searchLower) ||
        v.vin.toLowerCase().includes(searchLower) ||
        v.driver_name.toLowerCase().includes(searchLower) ||
        v.cargo_type.toLowerCase().includes(searchLower) ||
        v.corridor.toLowerCase().includes(searchLower);

      return matchesStatus && matchesSearch;
    });
  }, [vehicles, statusFilter, searchTerm]);

  const handleSelectVehicle = (vehicle: Vehicle) => {
    setSelectedVehicleId(vehicle.id);
  };

  const handleCloseModal = () => {
    setSelectedVehicleId(null);
  };

  const latestAlert = selectedVehicle
    ? alerts.find((a) => a.vehicle_id === selectedVehicle.id)
    : undefined;

  return (
    <div className="min-h-screen bg-editorial-bg text-editorial-ink flex flex-col selection:bg-sage-100 selection:text-sage-800">
      {/* Top Operations Header */}
      <Header
        simulation={simulation}
        vehicles={vehicles}
        alerts={alerts}
        onToggleStreaming={toggleStreaming}
        onSetSpeed={setIntervalSpeed}
        onOpenAbout={() => setActiveTab('about')}
        isAboutActive={activeTab === 'about'}
      />

      {/* Main Operations Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Fleet KPI Analytics Bar */}
        <FleetMetrics vehicles={vehicles} />

        {/* View Mode Tabs Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-2 border-b border-editorial-border-subtle">
          <div className="flex flex-wrap items-center gap-1.5 bg-editorial-surface-warm p-1 rounded-2xl border border-editorial-border w-fit shadow-soft-xs">
            <button
              onClick={() => setActiveTab('grid')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'grid'
                  ? 'bg-editorial-surface text-editorial-ink shadow-soft-xs'
                  : 'text-editorial-ink-secondary hover:text-editorial-ink'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Fleet Matrix ({filteredVehicles.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('map')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'map'
                  ? 'bg-editorial-surface text-editorial-ink shadow-soft-xs'
                  : 'text-editorial-ink-secondary hover:text-editorial-ink'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Tactical Threat Radar</span>
            </button>

            <button
              onClick={() => setActiveTab('incidents')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'incidents'
                  ? 'bg-editorial-surface text-editorial-ink shadow-soft-xs'
                  : 'text-editorial-ink-secondary hover:text-editorial-ink'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-terracotta-600" />
              <span>Incident Feed ({alerts.filter((a) => !a.is_acknowledged).length})</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'analytics'
                  ? 'bg-editorial-surface text-editorial-ink shadow-soft-xs'
                  : 'text-editorial-ink-secondary hover:text-editorial-ink'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-ochre-600" />
              <span>Risk & Webhooks ({webhookLogs.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('about')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'about'
                  ? 'bg-editorial-surface text-editorial-ink shadow-soft-xs font-bold'
                  : 'text-editorial-ink-secondary hover:text-editorial-ink'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-sage-600" />
              <span>Learning Deck & Architecture</span>
            </button>
          </div>

          <div className="text-xs text-editorial-ink-muted flex items-center gap-1 font-mono">
            <Layers className="w-3.5 h-3.5" />
            <span>Kinematic Validation Active • J1939 CAN Bus</span>
          </div>
        </div>

        {/* View Mode Switching */}
        {activeTab === 'about' ? (
          <AboutPage />
        ) : (
          <>
            {/* Attack Simulator & Filter Lab (rendered on operational tabs) */}
            <ControlPanel
              vehicles={vehicles}
              thresholds={thresholds}
              onUpdateThresholds={setThresholds}
              onResetThresholds={resetThresholds}
              onInjectCustomTelemetry={injectCustomTelemetry}
              onSimulateSlowDrift={simulateSlowDriftSpoof}
              isReplayMode={Boolean(replaySession)}
              onSimulateJamming={() => simulateJammingAttack()}
              onSimulateSpoofing={() => simulateSpoofingAttack()}
              onSimulatePowerTamper={() => simulatePowerTamper()}
              onResetFleet={resetFleet}
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
            />

            {/* Telemetry Log Ingestion, Replay Scrubber & Saved Snapshots */}
            <ReplayImportBar
              replaySession={replaySession}
              replayFrameIndex={replayFrameIndex}
              isReplayPlaying={isReplayPlaying}
              replayError={replayError}
              savedSessions={savedSessions}
              onImportFile={importTelemetryFile}
              onLoadSample={loadSampleReplay}
              onSaveSnapshot={saveCurrentSnapshot}
              onLoadSavedSnapshot={loadSavedSnapshot}
              onDeleteSavedSnapshot={deleteSavedSnapshot}
              onExitReplay={exitReplayMode}
              onChangeFrame={setReplayFrameIndex}
              onTogglePlay={toggleReplayPlayback}
              onDismissError={() => setReplayError(null)}
            />

            {activeTab === 'grid' && (
              <FleetGrid
                vehicles={filteredVehicles}
                onSelectVehicle={handleSelectVehicle}
                onSimulateJam={simulateJammingAttack}
                onSimulateSpoof={simulateSpoofingAttack}
                onResetFilters={() => {
                  setSearchTerm('');
                  setStatusFilter('All');
                }}
              />
            )}

            {activeTab === 'map' && (
              <TacticalMap
                vehicles={filteredVehicles}
                onSelectVehicle={handleSelectVehicle}
                selectedVehicleId={selectedVehicleId}
              />
            )}

            {activeTab === 'incidents' && (
              <IncidentFeed
                alerts={alerts}
                vehicles={vehicles}
                onSelectVehicle={handleSelectVehicle}
                onAcknowledgeAlert={acknowledgeAlert}
                onUpdateCaseStatus={updateAlertCaseStatus}
                onToggleSopStep={toggleAlertSopStep}
                onAddDispatcherNote={addAlertDispatcherNote}
              />
            )}

            {activeTab === 'analytics' && (
              <RiskAndWebhooksPanel
                vehicles={vehicles}
                alerts={alerts}
                webhookRules={webhookRules}
                webhookLogs={webhookLogs}
                onAddRule={addWebhookRule}
                onToggleRule={toggleWebhookRule}
                onDeleteRule={deleteWebhookRule}
                onSendTestWebhook={sendTestWebhook}
              />
            )}
          </>
        )}

        {/* Domain Intelligence Footer Note */}
        <section className="mt-12 p-6 rounded-3xl bg-editorial-surface border border-editorial-border shadow-soft-xs">
          <div className="flex items-start space-x-3.5">
            <div className="p-2.5 rounded-2xl bg-editorial-surface-warm text-editorial-ink-secondary border border-editorial-border">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-serif font-bold text-base text-editorial-ink">
                Cyber-Physical Fleet Defense: Why Kinematic Truth Defeats RF Tampering
              </h4>
              <p className="text-xs text-editorial-ink-secondary mt-1 leading-relaxed">
                Commercial Electronic Logging Devices (ELDs) and telematics control units are vulnerable to inexpensive L1 GPS jammers (&ldquo;privacy plugs&rdquo;) and SDR spoofers. TelematicsShield solves this by cross-validating <em>Internal Truth</em> (transmission wheel ticks and engine RPM over SAE J1939) against <em>External Truth</em> (GNSS orbital fixes). When physical wheels rotate at highway speed while satellite fixes read zero or teleport impossibly, our engine instantly flags the compromise.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Forensic Kinematic Inspector Modal */}
      {selectedVehicle && (
        <ForensicInspectorModal
          vehicle={selectedVehicle}
          onClose={handleCloseModal}
          latestAlert={latestAlert}
        />
      )}
    </div>
  );
}

export default App;
