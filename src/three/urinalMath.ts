/**
 * Pure parametric mathematical model for the wall-mounted ceramic urinal.
 * Units are in meters.
 * Coordinate convention:
 *   X: symmetric left (-) / right (+)
 *   Y: vertical from urinal bottom (0.0) to top crown (0.680)
 *   Z: forward from wall plane (0.0) into room (+Z)
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const URINAL_DIMS = {
  height: 0.68,
  maxHalfWidth: 0.184,
  upperDepth: 0.126,
  lowerLipDepth: 0.328,
  lowerLipY: 0.222,
  drainCenterY: 0.146,
  drainCenterZ: 0.162,
  drainRadius: 0.036,
  nozzleY: 0.566,
  nozzleZ: 0.096,
  sensorCenterY: 0.806,
  sensorSize: 0.104,
  sensorThickness: 0.012,
} as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a point along the flat back wall mounting perimeter (z = 0).
 * theta = 0 is top center, theta = PI/2 is right flank, theta = PI is bottom center,
 * theta = 3*PI/2 is left flank.
 */
export function evalBackPerimeter(theta: number): { x: number; y: number } {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const topBlend = smoothstep(-0.2, 0.75, cosT);
  const expTop = lerp(2.15, 3.1, topBlend);

  const absSin = Math.abs(sinT);
  const absCos = Math.abs(cosT);
  const rSuper = Math.pow(
    Math.pow(absSin, expTop) + Math.pow(absCos, expTop),
    -1 / expTop,
  );

  const ux = sinT * rSuper;
  const uy = cosT * rSuper;
  const tY = (uy + 1) * 0.5;

  const taper =
    0.58 +
    0.42 * smoothstep(0.0, 0.78, tY) -
    0.04 * smoothstep(0.84, 1.0, tY);

  const halfWidth = URINAL_DIMS.maxHalfWidth * taper;
  const x = ux * halfWidth;
  const y = tY * URINAL_DIMS.height;

  return { x, y };
}

/**
 * Evaluates the outer crest of the rolled ceramic rim around the front opening.
 */
export function evalRimCrest(theta: number): Vec3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const topWeight = smoothstep(-0.15, 0.75, cosT);
  const p = lerp(2.1, 3.4, topWeight);

  const absSin = Math.abs(sinT);
  const absCos = Math.abs(cosT);
  const rSuper = Math.pow(Math.pow(absSin, p) + Math.pow(absCos, p), -1 / p);

  const ux = sinT * rSuper;
  const uy = cosT * rSuper;
  const tOpen = (uy + 1) * 0.5;

  const y = lerp(0.214, 0.596, tOpen);

  const rimTaper = 0.54 + 0.46 * smoothstep(0.0, 0.76, tOpen);
  const x = ux * (0.162 * rimTaper);

  const sweep = Math.pow(1 - smoothstep(0.0, 0.68, tOpen), 1.85);
  const crownCurve = 0.012 * Math.sin(tOpen * Math.PI);
  const xBow = (1 - ux * ux) * lerp(0.022, 0.012, tOpen);
  const z = 0.124 + sweep * 0.186 + crownCurve + xBow;

  return { x, y, z };
}

/**
 * Evaluates the inner rim lip (transition from rolled rim edge into the deep inner basin).
 */
export function evalInnerRimEdge(theta: number): Vec3 {
  const crest = evalRimCrest(theta);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const tOpen = clamp((crest.y - 0.214) / (0.596 - 0.214), 0, 1);

  const xInset = 0.023 * Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.75);
  const yInset =
    cosT > 0
      ? -0.021 * Math.pow(cosT, 1.2)
      : 0.014 * Math.pow(-cosT, 1.3);

  const zInset = lerp(0.03, 0.024, tOpen);

  return {
    x: crest.x - xInset,
    y: crest.y + yInset,
    z: Math.max(0.056, crest.z - zInset),
  };
}

/**
 * Evaluates the sculpted D-shaped recessed side mounting pocket indentation
 * matching side, bottom, and 3/4 reference mockups.
 */
export function evalSidePocketIndent(
  x: number,
  y: number,
  z: number,
  outerSurfaceFactor: number,
): number {
  if (outerSurfaceFactor <= 0.01 || Math.abs(x) < 0.045) return 0;

  // D-pocket positioned on lower rear flank matching side mockups
  const yCenter = 0.116;
  const yRadius = 0.058;
  const dy = (y - yCenter) / yRadius;

  // Straight vertical back edge near z = 0.026, rounded D-arc forward to z = 0.106
  const zBack = 0.026;
  const zFrontMax = 0.078;
  const dz = (z - zBack) / zFrontMax;

  if (dz < -0.16 || dz > 1.25 || Math.abs(dy) > 1.25) return 0;

  const backWall = smoothstep(-0.12, 0.1, dz);
  const arcDist = Math.hypot(Math.max(0, dz), dy);
  const arcMask = 1 - smoothstep(0.54, 1.0, arcDist);

  const mask = backWall * arcMask * outerSurfaceFactor;
  // Crisp glazed concave dish ~34mm deep so shadow defines the D-recess cleanly
  return 0.034 * Math.pow(mask, 0.92);
}

/**
 * Evaluates a point on the complete continuous ceramic urinal shell.
 */
export function evalUrinalShellPoint(theta: number, s: number): Vec3 {
  const back = evalBackPerimeter(theta);
  const crest = evalRimCrest(theta);
  const innerRim = evalInnerRimEdge(theta);

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const drainR = URINAL_DIMS.drainRadius;
  const drainTilt = 0.2;
  const drainEdge: Vec3 = {
    x: sinT * drainR,
    y: URINAL_DIMS.drainCenterY + cosT * drainR * Math.sin(drainTilt),
    z: URINAL_DIMS.drainCenterZ - cosT * drainR * Math.cos(drainTilt),
  };

  // Segment 1: Outer shell from back wall (s = 0.0) to rim crest (s = 0.44)
  if (s <= 0.44) {
    const t = s / 0.44;
    const smoothT = smoothstep(0, 1, t);

    const bottomWeight = smoothstep(-0.1, -0.95, cosT);
    const topWeight = smoothstep(0.25, 0.95, cosT);

    const zCurve = lerp(
      Math.pow(t, 0.88),
      Math.sin(t * Math.PI * 0.5),
      0.55 + 0.35 * bottomWeight,
    );
    const z = lerp(0, crest.z, zCurve);

    let yBlend = smoothT;
    if (bottomWeight > 0) {
      yBlend = lerp(yBlend, Math.pow(t, 2.35), bottomWeight);
    }
    if (topWeight > 0) {
      yBlend = lerp(yBlend, Math.pow(t, 2.55), topWeight);
    }
    const y = lerp(back.y, crest.y, yBlend);

    const sideFullness =
      1 + 0.055 * Math.sin(t * Math.PI) * (1 - Math.abs(cosT) * 0.7);
    let x = lerp(back.x, crest.x, Math.pow(t, 0.92)) * sideFullness;

    const outerMask = smoothstep(0.03, 0.14, t) * (1 - smoothstep(0.72, 0.9, t));
    const indent = evalSidePocketIndent(x, y, z, outerMask);
    if (indent > 0) {
      x -= Math.sign(x) * indent;
    }

    return { x, y, z };
  }

  // Segment 2: Smooth rolled front rim from crest (s = 0.44) to inner rim edge (s = 0.56)
  if (s <= 0.56) {
    const t = (s - 0.44) / 0.12;
    const angle = t * Math.PI;
    const zBulge = Math.sin(angle) * 0.015;
    const xBulge = Math.sin(angle) * 0.005 * sinT;
    const yBulge = Math.sin(angle) * 0.006 * cosT;

    const blend = smoothstep(0, 1, t);
    return {
      x: lerp(crest.x, innerRim.x, blend) + xBulge,
      y: lerp(crest.y, innerRim.y, blend) + yBulge,
      z: lerp(crest.z, innerRim.z, blend) + zBulge,
    };
  }

  // Segment 3: Deep concave inner ceramic basin (monotone, fold-free Bezier sweep to drain)
  const t = (s - 0.56) / 0.44;
  // Smooth continuous weight from bottom (-1) to top (+1) without abrupt zones
  const vertWeight = (cosT + 1) * 0.5; // 0 at bottom front lip, 1 at top brow

  const midX = lerp(innerRim.x * 0.86, drainEdge.x, 0.36);
  const midY = lerp(innerRim.y, drainEdge.y, lerp(0.64, 0.44, vertWeight));

  // Smooth monotone control Z: upper back sits at z ~ 0.056 (safely in front of rear wall 0.034),
  // sweeping continuously around the sides to the front inner bowl wall (z ~ 0.24)
  const upperBackZ = 0.056;
  const frontInnerZ = lerp(innerRim.z, drainEdge.z, 0.34);
  const midZ = lerp(frontInnerZ, upperBackZ, smoothstep(0.05, 0.85, vertWeight));

  const omt = 1 - t;
  const x = omt * omt * innerRim.x + 2 * omt * t * midX + t * t * drainEdge.x;
  const y = omt * omt * innerRim.y + 2 * omt * t * midY + t * t * drainEdge.y;
  const z = omt * omt * innerRim.z + 2 * omt * t * midZ + t * t * drainEdge.z;

  return { x, y, z };
}

/**
 * Evaluates a point along a water cascade streamline flowing from the top spreader nozzle
 * across the concave inner ceramic back wall down into the circular drain strainer.
 * Offset cleanly in front of the actual inner ceramic shell so water never clips behind porcelain.
 */
export function evalWaterStreamPoint(laneNormalized: number, progress: number): Vec3 {
  const p = clamp(progress, 0, 1);
  const lane = clamp(laneNormalized, -1, 1);

  // Fan out smoothly from top nozzle across upper inner wall, then converge cleanly to drain
  const fanOut = Math.sin(Math.pow(p, 0.58) * Math.PI);
  const x = lane * (0.008 + 0.114 * fanOut) * (1 - 0.66 * Math.pow(p, 2.1));

  // Vertical fall from nozzle exit down to drain strainer center
  const yStart = URINAL_DIMS.nozzleY - 0.011;
  const yEnd = URINAL_DIMS.drainCenterY + 0.006;
  const y = lerp(yStart, yEnd, Math.pow(p, 1.05));

  // Compute matching surface Z along inner ceramic wall directly using the same Bezier sweep
  // (at theta = 0 top back wall, innerRim.z ~ 0.10, midZ ~ 0.056, drainEdge.z ~ 0.126 -> +10mm forward clearance)
  const omt = 1 - p;
  const centerWallZ =
    omt * omt * (URINAL_DIMS.nozzleZ - 0.002) +
    2 * omt * p * 0.072 +
    p * p * (URINAL_DIMS.drainCenterZ - 0.004);

  // Side walls curve forward as |lane| increases
  const lateralWallCurve = lane * lane * 0.046 * Math.sin(p * Math.PI);
  const z = centerWallZ + lateralWallCurve + 0.011;

  return { x, y, z };
}

/**
 * Builds indexed vertex buffer arrays for the parametric ceramic urinal shell.
 * Pure function (no Three.js runtime dependency needed for unit testing).
 */
export function buildUrinalShellBuffers(
  radialSegments = 96,
  profileSegments = 64,
): {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
} {
  const cols = radialSegments + 1;
  const rows = profileSegments + 1;
  const vertexCount = cols * rows;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  for (let r = 0; r <= profileSegments; r++) {
    const s = r / profileSegments;
    for (let c = 0; c <= radialSegments; c++) {
      // Exact wrap at c === radialSegments so seam closes seamlessly
      const u = c / radialSegments;
      const theta = c === radialSegments ? 0 : u * Math.PI * 2;
      const pt = evalUrinalShellPoint(theta, s);

      const idx = r * cols + c;
      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = s;
    }
  }

  const quadCount = radialSegments * profileSegments;
  const indices = new Uint32Array(quadCount * 6);
  let ptr = 0;

  for (let r = 0; r < profileSegments; r++) {
    for (let c = 0; c < radialSegments; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;

      // Winding order oriented outward (+normal on exterior and into cavity on interior)
      indices[ptr++] = a;
      indices[ptr++] = b;
      indices[ptr++] = d;

      indices[ptr++] = b;
      indices[ptr++] = e;
      indices[ptr++] = d;
    }
  }

  return {
    positions,
    uvs,
    indices,
    vertexCount,
    triangleCount: quadCount * 2,
  };
}
