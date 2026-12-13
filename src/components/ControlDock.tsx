import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  Repeat,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CAMERA_PRESETS, type CameraPresetId } from '../three/cameraPresets';
import {
  computeHydraulicMetrics,
  type FlushConfig,
  type FlushState,
} from '../three/flushSimulation';
import type { GlbExportResult } from '../three/glbExporter';
import type { ModelStats } from './UrinalViewport';

export type DockTab = 'flush' | 'camera' | 'export';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  flushConfig: FlushConfig;
  onFlushConfigChange: (next: FlushConfig) => void;
  flushState: FlushState;
  onTriggerFlush: () => void;
  onStopFlush: () => void;
  activeCamera: CameraPresetId | null;
  onSelectCamera: (id: CameraPresetId) => void;
  showStudioWall: boolean;
  onToggleStudioWall: () => void;
  showWallSensor: boolean;
  onToggleWallSensor: () => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  includeWaterInGlb: boolean;
  onToggleIncludeWaterInGlb: () => void;
  modelStats: ModelStats | null;
  exporting: boolean;
  lastExport: GlbExportResult | null;
  exportError: string | null;
  onExportGlb: () => void;
}

function getFlushPhaseLabel(state: FlushState, duration: number): string {
  switch (state.phase) {
    case 'post_use_delay':
      return 'Sensor mendeteksi pengguna selesai';
    case 'flushing': {
      const elapsed = Math.min(duration, state.phaseTime).toFixed(1);
      return `Membilas air · ${elapsed} / ${duration.toFixed(1)} dtk`;
    }
    case 'draining':
      return 'Air mengalir turun ke saringan';
    default:
      return 'Siaga · Tekan Selesai Buang Air untuk simulasi';
  }
}

export function ControlDock({
  collapsed,
  onToggleCollapsed,
  activeTab,
  onTabChange,
  flushConfig,
  onFlushConfigChange,
  flushState,
  onTriggerFlush,
  onStopFlush,
  activeCamera,
  onSelectCamera,
  showStudioWall,
  onToggleStudioWall,
  showWallSensor,
  onToggleWallSensor,
  wireframe,
  onToggleWireframe,
  audioEnabled,
  onToggleAudio,
  includeWaterInGlb,
  onToggleIncludeWaterInGlb,
  modelStats,
  exporting,
  lastExport,
  exportError,
  onExportGlb,
}: ControlDockProps) {
  const isRunning = flushState.phase !== 'idle';
  const metrics = computeHydraulicMetrics(flushConfig);
  const phaseLabel = getFlushPhaseLabel(flushState, flushConfig.duration);

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] flex flex-col items-center pointer-events-none"
      data-testid="studio-control-dock"
      data-flush-phase={flushState.phase}
    >
      {/* Collapse / Expand Handle (Zen Mode) */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Tampilkan Kontrol' : 'Sembunyikan Kontrol'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white/95 hover:bg-white border border-slate-200/90 rounded-lg shadow-sm transition-colors whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
            <span>Tampilkan Kontrol</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            <span>Sembunyikan Kontrol</span>
          </>
        )}
      </button>

      {/* Main Unified Dock Card (Solid rgba, no backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto w-full bg-white/96 border border-slate-200 rounded-xl shadow-lg transition-all duration-200 ease-out overflow-hidden ${
          collapsed
            ? 'opacity-0 translate-y-6 pointer-events-none max-h-0 border-transparent'
            : 'opacity-100 translate-y-0 max-h-[340px]'
        }`}
      >
        {/* Top Tab Strip + Live Status Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200/80 bg-slate-50/80">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
            role="tablist"
            aria-label="Panel Kontrol Studio"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'flush'}
              onClick={() => onTabChange('flush')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'flush'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>Animasi Air</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'camera'}
              onClick={() => onTabChange('camera')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'camera'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Sudut Kamera</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              onClick={() => onTabChange('export')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'export'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor .GLB</span>
            </button>
          </div>

          <div
            className="text-xs text-slate-600 font-medium truncate max-w-full sm:max-w-[360px]"
            data-testid="flush-status-text"
          >
            {phaseLabel}
          </div>
        </div>

        {/* Tab Panel Content */}
        <div className="px-4 py-3.5">
          {activeTab === 'flush' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Primary Post-Use Trigger & Utility Buttons (Single Horizontal Row) */}
              <div className="md:col-span-4 flex items-center gap-1.5 flex-nowrap">
                {!isRunning ? (
                  <button
                    type="button"
                    onClick={onTriggerFlush}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Droplets className="w-4 h-4 shrink-0" />
                    <span>Selesai Buang Air</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStopFlush}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 shrink-0" />
                    <span>Hentikan Bilas</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onFlushConfigChange({ ...flushConfig, loop: !flushConfig.loop })
                  }
                  aria-pressed={flushConfig.loop}
                  title="Ulangi animasi bilas otomatis"
                  className={`inline-flex items-center gap-1 px-2.5 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    flushConfig.loop
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  <span>Loop</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAudio}
                  aria-pressed={audioEnabled}
                  aria-label={audioEnabled ? 'Matikan suara air' : 'Aktifkan suara air'}
                  title={audioEnabled ? 'Matikan suara air' : 'Aktifkan suara air'}
                  className={`inline-flex items-center justify-center p-2.5 text-xs rounded-lg border transition-colors shrink-0 cursor-pointer ${
                    audioEnabled
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {audioEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Duration & Flow Speed Sliders (Strictly Single-Line Labels) */}
              <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="slider-flush-duration"
                      className="font-medium text-slate-700 whitespace-nowrap"
                    >
                      Durasi
                    </label>
                    <span className="font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {flushConfig.duration.toFixed(1)} dtk
                    </span>
                  </div>
                  <input
                    id="slider-flush-duration"
                    type="range"
                    min={2}
                    max={12}
                    step={0.5}
                    value={flushConfig.duration}
                    onChange={(e) =>
                      onFlushConfigChange({
                        ...flushConfig,
                        duration: parseFloat(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="slider-flow-speed"
                      className="font-medium text-slate-700 whitespace-nowrap"
                    >
                      Kecepatan
                    </label>
                    <span className="font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {flushConfig.flowSpeed.toFixed(1)}× · {metrics.flowRateLpm} L/m
                    </span>
                  </div>
                  <input
                    id="slider-flow-speed"
                    type="range"
                    min={0.4}
                    max={2.5}
                    step={0.1}
                    value={flushConfig.flowSpeed}
                    onChange={(e) =>
                      onFlushConfigChange({
                        ...flushConfig,
                        flowSpeed: parseFloat(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>

              {/* Post-use Sensor Delay + Clean Hydraulic Summary */}
              <div className="md:col-span-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 whitespace-nowrap">
                    Jeda Sensor
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    ~{metrics.totalVolumeLiters} L/bilas
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
                  {[0.5, 1.0, 2.0].map((delayVal) => {
                    const selected = Math.abs(flushConfig.postUseDelay - delayVal) < 0.05;
                    return (
                      <button
                        key={delayVal}
                        type="button"
                        onClick={() =>
                          onFlushConfigChange({
                            ...flushConfig,
                            postUseDelay: delayVal,
                          })
                        }
                        className={`py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {delayVal.toFixed(1)}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {CAMERA_PRESETS.map((preset) => {
                  const isActive = activeCamera === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectCamera(preset.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStudioWall}
                      onChange={onToggleStudioWall}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>Dinding Studio</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showWallSensor}
                      onChange={onToggleWallSensor}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>Sensor Bilas Dinding</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wireframe}
                      onChange={onToggleWireframe}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>Mode Wireframe</span>
                  </label>
                </div>

                <span className="text-slate-500 hidden sm:inline">
                  Seret untuk putar 360° · Gulir untuk zoom
                </span>
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeWaterInGlb}
                      onChange={onToggleIncludeWaterInGlb}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>
                      Sertakan animasi air ({flushConfig.duration.toFixed(1)} dtk ·{' '}
                      {flushConfig.flowSpeed.toFixed(1)}×)
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showWallSensor}
                      onChange={onToggleWallSensor}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>Sertakan sensor dinding</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span>Format glTF 2.0 Biner (.glb)</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {modelStats
                      ? `${modelStats.meshCount} komponen · ${modelStats.triangleCount.toLocaleString('id-ID')} segitiga`
                      : 'Menghitung geometri...'}
                  </span>
                  {includeWaterInGlb && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Klip: {metrics.totalCycleSeconds} dtk</span>
                    </>
                  )}
                </div>

                {lastExport && !exportError && (
                  <p
                    className="text-xs text-emerald-700 font-medium"
                    data-testid="glb-export-success"
                  >
                    Tersimpan: {lastExport.filename} (
                    {(lastExport.byteLength / 1024).toFixed(0)} KB
                    {lastExport.trackCount > 0
                      ? ` · ${lastExport.trackCount} track animasi`
                      : ' · model statis'}
                    )
                  </p>
                )}

                {exportError && (
                  <p className="text-xs text-red-600 font-medium">{exportError}</p>
                )}
              </div>

              <button
                type="button"
                onClick={onExportGlb}
                disabled={exporting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{exporting ? 'Menyusun .GLB...' : 'Unduh File .GLB'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
