import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Images } from 'lucide-react';
import { ControlDock, type DockTab } from './components/ControlDock';
import { ReferenceDrawer } from './components/ReferenceDrawer';
import {
  UrinalViewport,
  type ModelStats,
  type UrinalViewportHandle,
} from './components/UrinalViewport';
import type { CameraPresetId } from './three/cameraPresets';
import {
  createInitialFlushState,
  DEFAULT_FLUSH_CONFIG,
  type FlushConfig,
  type FlushState,
} from './three/flushSimulation';
import type { GlbExportResult } from './three/glbExporter';

export default function App() {
  const viewportRef = useRef<UrinalViewportHandle | null>(null);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('flush');
  const [referenceOpen, setReferenceOpen] = useState(false);

  const [flushConfig, setFlushConfig] = useState<FlushConfig>(DEFAULT_FLUSH_CONFIG);
  const [flushState, setFlushState] = useState<FlushState>(createInitialFlushState);

  const [activeCamera, setActiveCamera] = useState<CameraPresetId | null>('hero');
  const [showStudioWall, setShowStudioWall] = useState(false);
  const [showWallSensor, setShowWallSensor] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);

  const [includeWaterInGlb, setIncludeWaterInGlb] = useState(true);
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [exporting, setExporting] = useState(false);
  const [lastExport, setLastExport] = useState<GlbExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Keyboard shortcut 'H' to toggle Zen Mode / HUD dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTriggerFlush = useCallback(() => {
    viewportRef.current?.triggerPostUseFlush();
  }, []);

  const handleStopFlush = useCallback(() => {
    viewportRef.current?.stopFlush();
  }, []);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    setActiveCamera(id);
    viewportRef.current?.setCameraPreset(id);
  }, []);

  const handleExportGlb = useCallback(async () => {
    if (!viewportRef.current || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const result = await viewportRef.current.exportGlb({
        includeWaterAnimation: includeWaterInGlb,
        includeWallSensor: showWallSensor,
        flushConfig,
      });
      setLastExport(result);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengekspor file .GLB.',
      );
    } finally {
      setExporting(false);
    }
  }, [exporting, includeWaterInGlb, showWallSensor, flushConfig]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#e3e7ee]">
      {/* Minimal Unobstructed Top Bar */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-5 py-3.5 pointer-events-none">
        <h1 className="pointer-events-auto text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Urinoir 3D Studio
        </h1>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReferenceOpen((prev) => !prev)}
            aria-expanded={referenceOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              referenceOpen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white/95 text-slate-700 border-slate-200 hover:bg-white'
            }`}
          >
            <Images className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Referensi 7 Sisi</span>
            <span className="sm:hidden">Referensi</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('export');
              setDockCollapsed(false);
              void handleExportGlb();
            }}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{exporting ? 'Mengekspor...' : 'Unduh .GLB'}</span>
          </button>
        </div>
      </header>

      {/* Full-Viewport 3D Studio Canvas */}
      <UrinalViewport
        ref={viewportRef}
        flushConfig={flushConfig}
        showStudioWall={showStudioWall}
        showWallSensor={showWallSensor}
        wireframe={wireframe}
        audioEnabled={audioEnabled}
        onFlushStateChange={setFlushState}
        onModelStatsReady={setModelStats}
        onCameraUserOrbit={() => setActiveCamera(null)}
      />

      {/* Optional 7-Side Mockup Reference Comparison Drawer */}
      <ReferenceDrawer
        open={referenceOpen}
        activeCamera={activeCamera}
        onClose={() => setReferenceOpen(false)}
        onSelectPreset={(id) => {
          handleSelectCamera(id);
        }}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        flushConfig={flushConfig}
        onFlushConfigChange={setFlushConfig}
        flushState={flushState}
        onTriggerFlush={handleTriggerFlush}
        onStopFlush={handleStopFlush}
        activeCamera={activeCamera}
        onSelectCamera={handleSelectCamera}
        showStudioWall={showStudioWall}
        onToggleStudioWall={() => setShowStudioWall((prev) => !prev)}
        showWallSensor={showWallSensor}
        onToggleWallSensor={() => setShowWallSensor((prev) => !prev)}
        wireframe={wireframe}
        onToggleWireframe={() => setWireframe((prev) => !prev)}
        audioEnabled={audioEnabled}
        onToggleAudio={() => setAudioEnabled((prev) => !prev)}
        includeWaterInGlb={includeWaterInGlb}
        onToggleIncludeWaterInGlb={() => setIncludeWaterInGlb((prev) => !prev)}
        modelStats={modelStats}
        exporting={exporting}
        lastExport={lastExport}
        exportError={exportError}
        onExportGlb={handleExportGlb}
      />
    </main>
  );
}
