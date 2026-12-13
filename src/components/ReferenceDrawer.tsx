import { X } from 'lucide-react';
import { CAMERA_PRESETS, type CameraPresetId } from '../three/cameraPresets';

interface ReferenceDrawerProps {
  open: boolean;
  activeCamera: CameraPresetId | null;
  onClose: () => void;
  onSelectPreset: (id: CameraPresetId) => void;
}

export function ReferenceDrawer({
  open,
  activeCamera,
  onClose,
  onSelectPreset,
}: ReferenceDrawerProps) {
  if (!open) return null;

  return (
    <aside
      aria-label="Referensi Mockup 7 Sisi"
      className="fixed top-16 right-4 z-30 w-[min(320px,90vw)] max-h-[calc(100vh-140px)] bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Referensi Mockup</h2>
          <p className="text-xs text-slate-500">
            Pilih sisi untuk menyelaraskan kamera 3D
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel referensi"
          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 overflow-y-auto grid grid-cols-2 gap-2.5">
        {CAMERA_PRESETS.map((preset) => {
          const selected = activeCamera === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`group text-left rounded-lg border overflow-hidden transition-all cursor-pointer ${
                selected
                  ? 'border-sky-600 ring-1 ring-sky-600 bg-sky-50/40'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50'
              }`}
            >
              <div className="aspect-square w-full bg-[#e3e7ee] overflow-hidden">
                <img
                  src={preset.mockupPath}
                  alt={preset.mockupCaption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div className="px-2 py-1.5">
                <p className="text-xs font-medium text-slate-800 truncate">
                  {preset.label}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
