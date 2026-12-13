import * as THREE from 'three';
import {
  URINAL_DIMS,
  clamp,
  evalWaterStreamPoint,
  lerp,
  smoothstep,
} from './urinalMath';
import type { UrinalMaterialSet } from './urinalMaterials';
import {
  DRAIN_TAIL_SECONDS,
  evaluateFlushEnvelope,
  type FlushConfig,
  type FlushState,
} from './flushSimulation';

export interface WaterDropletNode {
  mesh: THREE.Mesh;
  lane: number;
  phaseOffset: number;
  speedFactor: number;
  baseScale: number;
}

export interface BuiltWaterSystem {
  group: THREE.Group;
  sheetMesh: THREE.Mesh;
  streamMeshes: THREE.Mesh[];
  dropletNodes: WaterDropletNode[];
  vortexPoolGroup: THREE.Group;
  update: (state: FlushState, config: FlushConfig) => void;
  buildExportClip: (config: FlushConfig) => THREE.AnimationClip;
  dispose: () => void;
}

const STREAM_LANES = [
  -0.94, -0.76, -0.58, -0.4, -0.2, 0.0, 0.2, 0.4, 0.58, 0.76, 0.94,
];
const DROPLET_COUNT = 44;

/**
 * Builds the continuous curved water sheet curtain hugging the inner concave ceramic wall
 * from top spreader nozzle down to the basin drain.
 */
function buildWaterCurtainGeometry(
  widthSegments = 28,
  heightSegments = 36,
): THREE.BufferGeometry {
  const cols = widthSegments + 1;
  const rows = heightSegments + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = new Uint32Array(widthSegments * heightSegments * 6);

  for (let r = 0; r <= heightSegments; r++) {
    const v = r / heightSegments;
    for (let c = 0; c <= widthSegments; c++) {
      const u = c / widthSegments;
      const lane = u * 2 - 1;
      const pt = evalWaterStreamPoint(lane * 0.96, v);
      const idx = r * cols + c;
      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  let ptr = 0;
  for (let r = 0; r < heightSegments; r++) {
    for (let c = 0; c < widthSegments; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;

      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;

      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = e;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an individual sculpted tubular water cascade stream along a lane on the inner basin wall.
 */
function buildStreamTubeGeometry(lane: number): THREE.TubeGeometry {
  const sampleCount = 26;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const p = i / sampleCount;
    const pt = evalWaterStreamPoint(lane, p);
    pts.push(new THREE.Vector3(pt.x, pt.y, pt.z + 0.003));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const centerBoost = 1 - Math.abs(lane) * 0.28;
  return new THREE.TubeGeometry(curve, 36, 0.0058 * centerBoost, 8, false);
}

/**
 * Builds the swirling water meniscus & spiral ripple rings right above the perforated drain strainer.
 */
function buildVortexPoolGroup(
  materials: UrinalMaterialSet,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const vortexGroup = new THREE.Group();
  vortexGroup.name = 'WaterDrainVortexPool';
  vortexGroup.position.set(
    0,
    URINAL_DIMS.drainCenterY + 0.007,
    URINAL_DIMS.drainCenterZ + 0.003,
  );
  vortexGroup.rotation.x = 0.2;

  const poolGeo = new THREE.CircleGeometry(0.074, 36);
  poolGeo.rotateX(-Math.PI / 2);
  geometries.push(poolGeo);
  const poolDisc = new THREE.Mesh(poolGeo, materials.waterPool);
  poolDisc.name = 'VortexMeniscusDisc';
  vortexGroup.add(poolDisc);

  for (let s = 0; s < 3; s++) {
    const spiralPts: THREE.Vector3[] = [];
    const baseAngle = (s / 3) * Math.PI * 2;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const angle = baseAngle + t * Math.PI * 2.1;
      const radius = lerp(0.068, 0.012, t);
      spiralPts.push(
        new THREE.Vector3(
          Math.cos(angle) * radius,
          0.0024 * (1 - t),
          Math.sin(angle) * radius,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(spiralPts);
    const spiralGeo = new THREE.TubeGeometry(curve, 28, 0.003, 6, false);
    geometries.push(spiralGeo);
    const spiralMesh = new THREE.Mesh(spiralGeo, materials.waterDroplet);
    spiralMesh.name = `VortexSpiralRipple_${s + 1}`;
    vortexGroup.add(spiralMesh);
  }

  return vortexGroup;
}

/**
 * Builds the complete real-time AND GLB-exportable water flush animation system.
 */
export function buildWaterFlushSystem(
  materials: UrinalMaterialSet,
): BuiltWaterSystem {
  const group = new THREE.Group();
  group.name = 'WaterFlushSystem';

  const geometries: THREE.BufferGeometry[] = [];

  const curtainGeo = buildWaterCurtainGeometry(28, 36);
  geometries.push(curtainGeo);
  const sheetMesh = new THREE.Mesh(curtainGeo, materials.waterSheet);
  sheetMesh.name = 'WaterCascadeCurtain';
  sheetMesh.renderOrder = 2;
  group.add(sheetMesh);

  const streamMeshes: THREE.Mesh[] = [];
  STREAM_LANES.forEach((lane, idx) => {
    const tubeGeo = buildStreamTubeGeometry(lane);
    geometries.push(tubeGeo);
    const streamMesh = new THREE.Mesh(tubeGeo, materials.waterDroplet);
    streamMesh.name = `WaterStreamRibbon_${idx + 1}`;
    streamMesh.renderOrder = 3;
    group.add(streamMesh);
    streamMeshes.push(streamMesh);
  });

  const dropletGeo = new THREE.SphereGeometry(0.0064, 10, 8);
  dropletGeo.scale(0.84, 2.05, 0.78);
  geometries.push(dropletGeo);

  const dropletNodes: WaterDropletNode[] = [];
  for (let i = 0; i < DROPLET_COUNT; i++) {
    const laneIdx = i % STREAM_LANES.length;
    const jitter = (((i * 37) % 11) / 11 - 0.5) * 0.12;
    const lane = clamp(STREAM_LANES[laneIdx] + jitter, -0.96, 0.96);
    const phaseOffset = (i / DROPLET_COUNT + ((i * 17) % 13) * 0.04) % 1;
    const speedFactor = 0.85 + ((i * 29) % 10) * 0.04;
    const baseScale = 0.82 + ((i * 19) % 7) * 0.09;

    const dropMesh = new THREE.Mesh(dropletGeo, materials.waterDroplet);
    dropMesh.name = `WaterDroplet_${String(i + 1).padStart(2, '0')}`;
    dropMesh.renderOrder = 4;
    dropMesh.scale.setScalar(0.0001);
    const startPt = evalWaterStreamPoint(lane, 0);
    dropMesh.position.set(startPt.x, startPt.y, startPt.z + 0.005);
    group.add(dropMesh);

    dropletNodes.push({
      mesh: dropMesh,
      lane,
      phaseOffset,
      speedFactor,
      baseScale,
    });
  }

  const vortexPoolGroup = buildVortexPoolGroup(materials, geometries);
  vortexPoolGroup.scale.setScalar(0.0001);
  group.add(vortexPoolGroup);

  const baseCurtainPositions = new Float32Array(
    (curtainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );
  const _posAttr = curtainGeo.attributes.position as THREE.BufferAttribute;

  const update = (state: FlushState, config: FlushConfig) => {
    const active = state.flowIntensity > 0.004 || state.poolLevel > 0.004;
    group.visible = active;

    if (!active) {
      materials.waterSheet.opacity = 0;
      materials.waterDroplet.opacity = 0;
      materials.waterPool.opacity = 0;
      return;
    }

    const intensity = state.flowIntensity;
    const speed = config.flowSpeed;
    const phase = state.streamPhase;

    // Crisp, clearly visible aqua-blue water cascade against glossy white ceramic
    materials.waterSheet.opacity = clamp(intensity * 0.58, 0, 0.66);
    materials.waterDroplet.opacity = clamp(
      Math.max(intensity * 0.86, state.poolLevel * 0.68),
      0,
      0.9,
    );
    materials.waterPool.opacity = clamp(state.poolLevel * 0.72, 0, 0.78);

    const count = _posAttr.count;
    for (let i = 0; i < count; i++) {
      const bx = baseCurtainPositions[i * 3];
      const by = baseCurtainPositions[i * 3 + 1];
      const bz = baseCurtainPositions[i * 3 + 2];

      const wave =
        Math.sin(by * 46 + phase * 11.5 + Math.abs(bx) * 24) *
        0.0024 *
        intensity;
      _posAttr.setXYZ(i, bx, by, bz + wave);
    }
    _posAttr.needsUpdate = true;

    const curtainScaleY = clamp(intensity * 1.25, 0.001, 1);
    sheetMesh.scale.set(
      lerp(0.55, 1.0, smoothstep(0, 0.35, intensity)),
      curtainScaleY,
      1,
    );
    sheetMesh.position.y = URINAL_DIMS.nozzleY * (1 - curtainScaleY);

    streamMeshes.forEach((mesh, idx) => {
      const pulse =
        0.84 + 0.24 * Math.sin(phase * (9.0 + idx * 0.7) + idx * 1.3);
      const radialThick = clamp(
        intensity * pulse * (0.9 + 0.22 * speed),
        0.0001,
        1.45,
      );
      const sLen = clamp(intensity * 1.22, 0.0001, 1);
      mesh.scale.set(radialThick, sLen, 1);
      mesh.position.y = URINAL_DIMS.nozzleY * (1 - sLen);
    });

    for (let i = 0; i < dropletNodes.length; i++) {
      const d = dropletNodes[i];
      const p = (phase * 0.96 * d.speedFactor + d.phaseOffset) % 1;
      const pt = evalWaterStreamPoint(d.lane, p);
      const splashLift = smoothstep(0.84, 0.98, p) * 0.007;
      d.mesh.position.set(pt.x, pt.y + splashLift, pt.z + 0.0055);

      const edgeFade = smoothstep(0.0, 0.1, p) * (1 - smoothstep(0.88, 1.0, p));
      const scale = d.baseScale * edgeFade * intensity * (0.85 + 0.25 * speed);
      if (scale < 0.01) {
        d.mesh.scale.setScalar(0.0001);
      } else {
        d.mesh.scale.set(scale, scale * (1.0 + 0.55 * speed * p), scale);
      }
    }

    const poolScale = clamp(state.poolLevel, 0.0001, 1.15);
    vortexPoolGroup.scale.set(poolScale, 0.85 + 0.35 * poolScale, poolScale);
    vortexPoolGroup.rotation.y = state.vortexAngle;
  };

  /**
   * Bakes a true glTF 2.0 compatible THREE.AnimationClip representing the full post-use
   * water flush sequence using the user's exact configured duration, flowSpeed, and postUseDelay.
   * Because glTF 2.0 supports translation, rotation, and scale tracks cleanly across Blender,
   * Three.js, Windows 3D Viewer, Unity, and Unreal, every droplet, stream ribbon, water sheet,
   * and drain vortex receives crisp keyframed TRS tracks!
   */
  const buildExportClip = (config: FlushConfig): THREE.AnimationClip => {
    const delay = clamp(config.postUseDelay, 0, 5.0);
    const duration = clamp(config.duration, 1.0, 20.0);
    const speed = clamp(config.flowSpeed, 0.25, 3.0);
    const totalDuration = delay + duration + DRAIN_TAIL_SECONDS;

    // 18 keyframes per second gives silky-smooth glTF playback with compact file size
    const fps = 18;
    const frameCount = Math.max(24, Math.ceil(totalDuration * fps));
    const times: number[] = [];
    for (let f = 0; f <= frameCount; f++) {
      times.push((f / frameCount) * totalDuration);
    }

    const tracks: THREE.KeyframeTrack[] = [];

    // 1. Water curtain sheet scale & Y-anchor tracks
    const sheetPosVals: number[] = [];
    const sheetScaleVals: number[] = [];

    // 2. Swirling drain vortex scale & quaternion rotation tracks
    const vortexScaleVals: number[] = [];
    const vortexQuatVals: number[] = [];
    const tmpEuler = new THREE.Euler(0.21, 0, 0, 'XYZ');
    const tmpQuat = new THREE.Quaternion();

    // Pre-allocate arrays for each stream ribbon and droplet
    const streamPosArrays = streamMeshes.map(() => [] as number[]);
    const streamScaleArrays = streamMeshes.map(() => [] as number[]);
    const dropPosArrays = dropletNodes.map(() => [] as number[]);
    const dropScaleArrays = dropletNodes.map(() => [] as number[]);

    let accStreamPhase = 0;
    let accVortexAngle = 0;
    let prevT = 0;

    for (let f = 0; f <= frameCount; f++) {
      const t = times[f];
      const dt = f === 0 ? 0 : t - prevT;
      prevT = t;

      let intensity = 0;
      let poolLevel = 0;

      if (t >= delay && t <= delay + duration) {
        const norm = (t - delay) / duration;
        intensity = evaluateFlushEnvelope(norm);
        poolLevel = clamp(
          evaluateFlushEnvelope(clamp(norm - 0.04, 0, 1)) * (0.72 + 0.2 * speed),
          0,
          1,
        );
      } else if (t > delay + duration) {
        const drainT = clamp((t - delay - duration) / DRAIN_TAIL_SECONDS, 0, 1);
        intensity = 0;
        poolLevel = (1 - smoothstep(0, 1, drainT)) * 0.45;
      }

      accStreamPhase += dt * speed * (0.85 + 0.65 * intensity);
      accVortexAngle += dt * (2.6 + 3.8 * speed) * Math.max(0.15, poolLevel);

      // Curtain sheet
      const sy = intensity > 0.005 ? clamp(intensity * 1.15, 0.001, 1) : 0.0001;
      const sx = intensity > 0.005 ? lerp(0.55, 1.0, smoothstep(0, 0.4, intensity)) : 0.0001;
      sheetPosVals.push(0, URINAL_DIMS.nozzleY * (1 - sy), 0);
      sheetScaleVals.push(sx, sy, intensity > 0.005 ? 1 : 0.0001);

      // Stream ribbons
      streamMeshes.forEach((_, idx) => {
        const pulse =
          0.86 + 0.22 * Math.sin(accStreamPhase * (9.0 + idx * 0.7) + idx * 1.3);
        const sRad = intensity > 0.005 ? clamp(intensity * pulse, 0.001, 1.3) : 0.0001;
        const sLen = intensity > 0.005 ? clamp(intensity * 1.15, 0.001, 1) : 0.0001;
        streamPosArrays[idx].push(0, URINAL_DIMS.nozzleY * (1 - sLen), 0);
        streamScaleArrays[idx].push(sRad, sLen, sRad);
      });

      // Droplets
      dropletNodes.forEach((d, idx) => {
        const p = (accStreamPhase * 0.92 * d.speedFactor + d.phaseOffset) % 1;
        const pt = evalWaterStreamPoint(d.lane, p);
        const splashLift = smoothstep(0.84, 0.98, p) * 0.006;
        const edgeFade = smoothstep(0.0, 0.12, p) * (1 - smoothstep(0.86, 1.0, p));
        const sc =
          intensity > 0.01
            ? Math.max(0.0001, d.baseScale * edgeFade * intensity * (0.8 + 0.22 * speed))
            : 0.0001;

        dropPosArrays[idx].push(pt.x, pt.y + splashLift, pt.z + 0.0045);
        dropScaleArrays[idx].push(sc, sc * (1.0 + 0.45 * speed * p), sc);
      });

      // Drain vortex pool
      const pScale = poolLevel > 0.005 ? clamp(poolLevel, 0.001, 1.1) : 0.0001;
      vortexScaleVals.push(pScale, poolLevel > 0.005 ? 0.8 + 0.4 * pScale : 0.0001, pScale);
      tmpEuler.set(0.21, accVortexAngle, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      vortexQuatVals.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    tracks.push(
      new THREE.VectorKeyframeTrack(`${sheetMesh.name}.position`, times, sheetPosVals),
      new THREE.VectorKeyframeTrack(`${sheetMesh.name}.scale`, times, sheetScaleVals),
      new THREE.VectorKeyframeTrack(`${vortexPoolGroup.name}.scale`, times, vortexScaleVals),
      new THREE.QuaternionKeyframeTrack(
        `${vortexPoolGroup.name}.quaternion`,
        times,
        vortexQuatVals,
      ),
    );

    streamMeshes.forEach((mesh, idx) => {
      tracks.push(
        new THREE.VectorKeyframeTrack(`${mesh.name}.position`, times, streamPosArrays[idx]),
        new THREE.VectorKeyframeTrack(`${mesh.name}.scale`, times, streamScaleArrays[idx]),
      );
    });

    dropletNodes.forEach((d, idx) => {
      tracks.push(
        new THREE.VectorKeyframeTrack(`${d.mesh.name}.position`, times, dropPosArrays[idx]),
        new THREE.VectorKeyframeTrack(`${d.mesh.name}.scale`, times, dropScaleArrays[idx]),
      );
    });

    return new THREE.AnimationClip(
      'Urinal_AutoFlush_Animation',
      totalDuration,
      tracks,
    );
  };

  return {
    group,
    sheetMesh,
    streamMeshes,
    dropletNodes,
    vortexPoolGroup,
    update,
    buildExportClip,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
