import React, { useRef, useState } from 'react';
import {
  Upload,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Save,
  Trash2,
  FileSpreadsheet,
  Radio,
  X,
  AlertCircle,
  BookmarkCheck,
} from 'lucide-react';
import { ReplaySession, SavedSessionRecord } from '../../types/telematics';

interface ReplayImportBarProps {
  replaySession: ReplaySession | null;
  replayFrameIndex: number;
  isReplayPlaying: boolean;
  replayError: string | null;
  savedSessions: SavedSessionRecord[];
  onImportFile: (fileName: string, content: string) => void;
  onLoadSample: () => void;
  onSaveSnapshot: (name?: string) => void;
  onLoadSavedSnapshot: (id: string) => void;
  onDeleteSavedSnapshot: (id: string) => void;
  onExitReplay: () => void;
  onChangeFrame: (index: number) => void;
  onTogglePlay: () => void;
  onDismissError: () => void;
}

export const ReplayImportBar: React.FC<ReplayImportBarProps> = ({
  replaySession,
  replayFrameIndex,
  isReplayPlaying,
  replayError,
  savedSessions,
  onImportFile,
  onLoadSample,
  onSaveSnapshot,
  onLoadSavedSnapshot,
  onDeleteSavedSnapshot,
  onExitReplay,
  onChangeFrame,
  onTogglePlay,
  onDismissError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [snapshotName, setSnapshotName] = useState('');

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (content) {
        onImportFile(file.name, content);
      }
    };
    reader.readAsText(file);
  };

  const totalFrames = replaySession?.frames.length ?? 0;
  const activeFrame = replaySession?.frames[replayFrameIndex];

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
      className={`bg-editorial-surface p-4 rounded-3xl border transition-all shadow-soft-xs mb-6 ${
        isDragging
          ? 'border-sage-500 bg-sage-50/40'
          : replaySession
          ? 'border-ochre-300 bg-ochre-50/20'
          : 'border-editorial-border'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Log Ingestion & Snapshot Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-2 pr-2 border-r border-editorial-border-subtle">
            <FileSpreadsheet className="w-4 h-4 text-sage-700" />
            <div>
              <div className="text-xs font-serif font-bold text-editorial-ink">
                Telemetry Log Ingestion & Replay
              </div>
              <div className="text-[11px] text-editorial-ink-muted">
                Drop CSV/JSON ELD logs or replay saved snapshots
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            id="telemetry-file-upload"
            name="telemetryFileUpload"
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-editorial-ink text-editorial-surface text-xs font-semibold hover:opacity-90 transition-opacity shadow-soft-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV / JSON</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-sage-50 hover:bg-sage-100 text-sage-800 border border-sage-200 text-xs font-semibold transition-colors shadow-soft-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Load Sample ELD Trace</span>
          </button>
        </div>

        {/* Right: Save Session Snapshot to localStorage */}
        {!replaySession && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="snapshot-label-input"
              name="snapshotLabel"
              type="text"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder="Optional snapshot label..."
              className="bg-editorial-surface-warm px-3 py-1.5 rounded-2xl border border-editorial-border text-xs text-editorial-ink placeholder-editorial-ink-faint focus:outline-none focus:border-editorial-border-focus w-44"
            />
            <button
              type="button"
              onClick={() => {
                onSaveSnapshot(snapshotName);
                setSnapshotName('');
              }}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-editorial-surface-warm hover:bg-editorial-surface text-editorial-ink border border-editorial-border text-xs font-semibold transition-colors shadow-soft-xs"
              title="Persist current fleet state and alerts in browser storage"
            >
              <Save className="w-3.5 h-3.5 text-editorial-ink-secondary" />
              <span>Save Snapshot</span>
            </button>
          </div>
        )}
      </div>

      {/* Error Banner */}
      {replayError && (
        <div className="mt-3 p-2.5 rounded-2xl bg-terracotta-50 border border-terracotta-200 text-xs text-terracotta-800 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{replayError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="p-1 rounded-lg hover:bg-terracotta-100"
            aria-label="Dismiss import error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Replay Playback Scrubber */}
      {replaySession && activeFrame && (
        <div className="mt-3 pt-3 border-t border-ochre-200/70 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-ochre-100 text-ochre-800 border border-ochre-300">
                REPLAY MODE
              </span>
              <span className="text-xs font-semibold text-editorial-ink">
                {replaySession.name}
              </span>
              <span className="text-[11px] font-mono text-editorial-ink-muted">
                ({replaySession.total_packets_parsed} packets)
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-[11px] font-mono text-editorial-ink-secondary bg-editorial-surface px-2.5 py-1 rounded-xl border border-editorial-border">
                Frame {replayFrameIndex + 1} / {totalFrames} •{' '}
                {new Date(activeFrame.timestamp_utc).toLocaleTimeString()}
              </span>
              <button
                type="button"
                onClick={onExitReplay}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-editorial-ink text-editorial-surface text-xs font-semibold hover:opacity-90"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Return to Live Stream</span>
              </button>
            </div>
          </div>

          {totalFrames > 1 && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeFrame(Math.max(0, replayFrameIndex - 1))}
                  disabled={replayFrameIndex === 0}
                  className="p-1.5 rounded-xl bg-editorial-surface border border-editorial-border text-editorial-ink disabled:opacity-40"
                  title="Previous Frame"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="p-1.5 rounded-xl bg-editorial-ink text-editorial-surface"
                  title={isReplayPlaying ? 'Pause Replay' : 'Play Replay'}
                >
                  {isReplayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFrame(Math.min(totalFrames - 1, replayFrameIndex + 1))}
                  disabled={replayFrameIndex >= totalFrames - 1}
                  className="p-1.5 rounded-xl bg-editorial-surface border border-editorial-border text-editorial-ink disabled:opacity-40"
                  title="Next Frame"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 flex flex-col gap-1">
                <input
                  id="replay-frame-scrubber"
                  name="replayFrameScrubber"
                  type="range"
                  min={0}
                  max={totalFrames - 1}
                  value={replayFrameIndex}
                  onChange={(e) => onChangeFrame(Number(e.target.value))}
                  className="w-full accent-terracotta-600 cursor-pointer"
                />
                {/* Frame Anomaly Tick Indicators */}
                <div className="flex items-center gap-0.5 h-1.5">
                  {replaySession.frames.map((f) => (
                    <button
                      key={f.frame_index}
                      type="button"
                      onClick={() => onChangeFrame(f.frame_index)}
                      title={`Frame ${f.frame_index + 1}${f.has_anomaly ? ' (Anomaly Detected)' : ''}`}
                      className={`flex-1 h-full rounded-full transition-colors ${
                        f.frame_index === replayFrameIndex
                          ? 'bg-editorial-ink'
                          : f.has_anomaly
                          ? 'bg-terracotta-500'
                          : 'bg-sage-300'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Saved Browser Snapshots List */}
      {savedSessions.length > 0 && (
        <div className="mt-3 pt-3 border-t border-editorial-border-subtle flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-editorial-ink-muted flex items-center gap-1">
            <BookmarkCheck className="w-3.5 h-3.5 text-sage-700" />
            Saved Snapshots:
          </span>
          {savedSessions.map((rec) => (
            <div
              key={rec.id}
              className="flex items-center bg-editorial-surface-warm border border-editorial-border rounded-2xl pl-2.5 pr-1 py-1 gap-1.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onLoadSavedSnapshot(rec.id)}
                className="font-medium text-editorial-ink hover:text-terracotta-700 transition-colors"
                title={`Saved ${new Date(rec.saved_at).toLocaleString()} • ${rec.active_threats} threats`}
              >
                {rec.name}
              </button>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-editorial-surface text-editorial-ink-muted">
                {rec.active_threats}⚠
              </span>
              <button
                type="button"
                onClick={() => onDeleteSavedSnapshot(rec.id)}
                className="p-1 rounded-full text-editorial-ink-muted hover:text-terracotta-700 hover:bg-terracotta-50"
                title="Delete saved snapshot"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
