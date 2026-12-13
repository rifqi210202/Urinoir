import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { FlushConfig } from './flushSimulation';
import type { BuiltUrinalModel } from './urinalGeometry';
import type { BuiltWaterSystem } from './waterSystem';

export interface GlbExportOptions {
  includeWaterAnimation: boolean;
  includeWallSensor: boolean;
  flushConfig: FlushConfig;
}

export interface GlbExportResult {
  filename: string;
  byteLength: number;
  clipDuration: number | null;
  trackCount: number;
  validHeader: boolean;
}

/**
 * Validates the 4-byte binary glTF 2.0 magic header ("glTF" = 0x46546C67 LE).
 */
export function hasValidGlbMagicHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  return magic === 0x46546c67 && version === 2;
}

/**
 * Exports the detailed 3D urinal assembly (with optional wall sensor & baked water flush AnimationClip)
 * into a binary .glb file and triggers a clean browser download.
 */
export async function exportUrinalToGlb(
  urinalModel: BuiltUrinalModel,
  waterSystem: BuiltWaterSystem,
  options: GlbExportOptions,
): Promise<GlbExportResult> {
  const exporter = new GLTFExporter();

  // Save visibility & opacity state so real-time viewport is never disturbed
  const prevSensorVisible = urinalModel.sensorGroup.visible;
  const prevWaterVisible = waterSystem.group.visible;
  const prevSheetOpacity = (waterSystem.sheetMesh.material as THREE.MeshPhysicalMaterial).opacity;
  const prevDropOpacity = (
    waterSystem.dropletNodes[0]?.mesh.material as THREE.MeshPhysicalMaterial | undefined
  )?.opacity ?? 0;
  const prevPoolMesh = waterSystem.vortexPoolGroup.children[0] as THREE.Mesh | undefined;
  const prevPoolOpacity = prevPoolMesh
    ? (prevPoolMesh.material as THREE.MeshPhysicalMaterial).opacity
    : 0;

  // Build clean export root containing only exportable architectural meshes (no lights/cameras/studio floor)
  const exportRoot = new THREE.Group();
  exportRoot.name = 'Urinoir_3D_Export';

  // Clone hierarchy cleanly to avoid reparenting live scene objects
  const urinalClone = urinalModel.root.clone(true);
  const sensorInClone = urinalClone.getObjectByName(urinalModel.sensorGroup.name);
  if (sensorInClone && !options.includeWallSensor) {
    sensorInClone.parent?.remove(sensorInClone);
  }
  exportRoot.add(urinalClone);

  const animations: THREE.AnimationClip[] = [];
  let clipDuration: number | null = null;
  let trackCount = 0;

  if (options.includeWaterAnimation) {
    // Prepare visible translucent water materials specifically for the exported GLB
    const waterClone = waterSystem.group.clone(true);
    waterClone.visible = true;

    const exportSheetMat = new THREE.MeshStandardMaterial({
      name: 'FlushWaterCascade',
      color: new THREE.Color(0x7ccdf5),
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const exportDropMat = new THREE.MeshStandardMaterial({
      name: 'FlushWaterDroplets',
      color: new THREE.Color(0xb8e6fc),
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const exportPoolMat = new THREE.MeshStandardMaterial({
      name: 'FlushWaterVortexPool',
      color: new THREE.Color(0x6ec5f2),
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    waterClone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.name === 'WaterCascadeCurtain') {
          obj.material = exportSheetMat;
        } else if (obj.name === 'VortexMeniscusDisc') {
          obj.material = exportPoolMat;
        } else {
          obj.material = exportDropMat;
        }
      }
    });

    exportRoot.add(waterClone);

    const flushClip = waterSystem.buildExportClip(options.flushConfig);
    animations.push(flushClip);
    clipDuration = flushClip.duration;
    trackCount = flushClip.tracks.length;
  }

  // Run GLTFExporter (binary: true produces standard .glb)
  const binaryBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('GLTFExporter tidak menghasilkan output biner .glb.'));
        }
      },
      (err) => {
        reject(err instanceof Error ? err : new Error(String(err)));
      },
      {
        binary: true,
        animations,
        onlyVisible: true,
      },
    );
  });

  // Restore original live scene state
  urinalModel.sensorGroup.visible = prevSensorVisible;
  waterSystem.group.visible = prevWaterVisible;
  (waterSystem.sheetMesh.material as THREE.MeshPhysicalMaterial).opacity = prevSheetOpacity;
  if (waterSystem.dropletNodes[0]) {
    (waterSystem.dropletNodes[0].mesh.material as THREE.MeshPhysicalMaterial).opacity =
      prevDropOpacity;
  }
  if (prevPoolMesh) {
    (prevPoolMesh.material as THREE.MeshPhysicalMaterial).opacity = prevPoolOpacity;
  }

  const validHeader = hasValidGlbMagicHeader(binaryBuffer);
  const speedLabel = `${options.flushConfig.flowSpeed.toFixed(1).replace('.', '_')}x`;
  const durLabel = `${options.flushConfig.duration.toFixed(1).replace('.', '_')}s`;
  const filename = options.includeWaterAnimation
    ? `urinoir-3d-bilas-${durLabel}-${speedLabel}.glb`
    : 'urinoir-3d-statis.glb';

  // Trigger clean file download in browser
  const blob = new Blob([binaryBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);

  return {
    filename,
    byteLength: binaryBuffer.byteLength,
    clipDuration,
    trackCount,
    validHeader,
  };
}
