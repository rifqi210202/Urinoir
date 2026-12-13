export type CameraPresetId =
  | 'hero'
  | 'front'
  | 'right'
  | 'left'
  | 'top'
  | 'bottom'
  | 'back';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  mockupPath: string;
  mockupCaption: string;
}

/**
 * Seven camera presets calibrated to match the user's 7 uploaded multi-angle urinal mockups.
 * Urinal center sits near (0, 0.36, 0.14), sensor sits at (0, 0.808, 0.006).
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: '3/4 Depan',
    position: [-0.88, 0.52, 1.72],
    target: [0, 0.34, 0.1],
    mockupPath: '/assets/aistudio/1797173157803_798ffd56.jpg',
    mockupCaption: 'Perspektif 3/4 Depan',
  },
  {
    id: 'front',
    label: 'Depan',
    position: [0, 0.36, 1.95],
    target: [0, 0.34, 0.1],
    mockupPath: '/assets/aistudio/1797173161196_57ba17d5.jpg',
    mockupCaption: 'Tampak Depan Ortografis',
  },
  {
    id: 'right',
    label: 'Kanan',
    position: [1.92, 0.36, 0.12],
    target: [0, 0.34, 0.12],
    mockupPath: '/assets/aistudio/1797173163525_5d81861e.jpg',
    mockupCaption: 'Profil Samping Kanan',
  },
  {
    id: 'left',
    label: 'Kiri',
    position: [-1.92, 0.36, 0.12],
    target: [0, 0.34, 0.12],
    mockupPath: '/assets/aistudio/1797173166765_8e41b016.jpg',
    mockupCaption: 'Profil Samping Kiri',
  },
  {
    id: 'top',
    label: 'Atas',
    position: [0, 1.56, 0.72],
    target: [0, 0.24, 0.14],
    mockupPath: '/assets/aistudio/1797173171621_1ecc91ad.jpg',
    mockupCaption: 'Tampak Atas & Saringan',
  },
  {
    id: 'bottom',
    label: 'Bawah',
    position: [0, -0.96, 0.68],
    target: [0, 0.14, 0.14],
    mockupPath: '/assets/aistudio/1797173173756_6305b8eb.jpg',
    mockupCaption: 'Tampak Bawah & Pocket Samping',
  },
  {
    id: 'back',
    label: 'Belakang',
    position: [0, 0.36, -1.92],
    target: [0, 0.34, 0.02],
    mockupPath: '/assets/aistudio/1797173169103_8c618ab7.jpg',
    mockupCaption: 'Tampak Belakang & Port Plumbing',
  },
];

export function getCameraPreset(id: CameraPresetId): CameraPreset {
  return CAMERA_PRESETS.find((p) => p.id === id) ?? CAMERA_PRESETS[0];
}
