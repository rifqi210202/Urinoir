import * as THREE from 'three';

export interface UrinalMaterialSet {
  ceramicGlaze: THREE.MeshPhysicalMaterial;
  ceramicBackUnglazed: THREE.MeshStandardMaterial;
  ceramicBackCavity: THREE.MeshStandardMaterial;
  brushedStainless: THREE.MeshPhysicalMaterial;
  polishedChrome: THREE.MeshStandardMaterial;
  galvanizedSteel: THREE.MeshStandardMaterial;
  rubberGasket: THREE.MeshStandardMaterial;
  brassSleeve: THREE.MeshStandardMaterial;
  irLensGlass: THREE.MeshPhysicalMaterial;
  irDiodeDark: THREE.MeshStandardMaterial;
  sensorLed: THREE.MeshStandardMaterial;
  drainInteriorDark: THREE.MeshStandardMaterial;
  waterSheet: THREE.MeshPhysicalMaterial;
  waterDroplet: THREE.MeshPhysicalMaterial;
  waterPool: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

/**
 * Generates a subtle procedural brushed metal roughness/bump canvas texture
 * with horizontal micro-grain lines matching brushed satin stainless steel.
 */
function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    // Deterministic LCG for crisp repeatable micro-brushing
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let y = 0; y < size; y++) {
      const shade = Math.floor(110 + rand() * 38);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);

      for (let s = 0; s < 3; s++) {
        const x = Math.floor(rand() * size);
        const w = Math.floor(18 + rand() * 72);
        const streak = Math.floor(92 + rand() * 74);
        ctx.fillStyle = `rgba(${streak},${streak},${streak},0.45)`;
        ctx.fillRect(x, y, w, 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a fine porous bisque texture for the unglazed rear ceramic mounting flange.
 */
function createBisqueNoiseTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;
    let seed = 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let i = 0; i < size * size; i++) {
      const v = Math.floor(118 + (rand() - 0.5) * 44);
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle glossy ceramic normal-like micro-ripple bump texture
 * so specular highlights feel authentically fired rather than CG plastic.
 */
function createCeramicGlazeBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    grad.addColorStop(0, 'rgba(138,138,138,0.35)');
    grad.addColorStop(0.5, 'rgba(122,122,122,0.25)');
    grad.addColorStop(1, 'rgba(132,132,132,0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createUrinalMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy = 4,
): UrinalMaterialSet {
  const brushedTex = createBrushedMetalTexture(maxAnisotropy);
  const bisqueTex = createBisqueNoiseTexture(maxAnisotropy);
  const glazeBumpTex = createCeramicGlazeBumpTexture(maxAnisotropy);

  // 1. Primary Vitreous China Glossy White Ceramic Glaze (matches all 7 mockups)
  const ceramicGlaze = new THREE.MeshPhysicalMaterial({
    name: 'VitreousChinaGlaze',
    color: new THREE.Color(0xf7f8fa),
    roughness: 0.085,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.055,
    reflectivity: 0.9,
    bumpMap: glazeBumpTex,
    bumpScale: 0.00035,
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });

  // 2. Unglazed Matte Warm-Bisque Ceramic Flange (Rear perimeter edge in photo #2)
  const ceramicBackUnglazed = new THREE.MeshStandardMaterial({
    name: 'UnglazedCeramicBisque',
    color: new THREE.Color(0xe2dfd5),
    roughness: 0.88,
    metalness: 0.0,
    bumpMap: bisqueTex,
    bumpScale: 0.0012,
    envMapIntensity: 0.35,
  });

  // 3. Semi-gloss White Ceramic Rear Cavity & Ribs (Photo #2 interior)
  const ceramicBackCavity = new THREE.MeshStandardMaterial({
    name: 'RearCavityCeramic',
    color: new THREE.Color(0xeeeff2),
    roughness: 0.24,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  // 4. Brushed Satin Stainless Steel (Sensor faceplate + Drain strainer grate)
  const brushedStainless = new THREE.MeshPhysicalMaterial({
    name: 'BrushedStainlessSteel',
    color: new THREE.Color(0xd9dee4),
    metalness: 0.92,
    roughness: 0.26,
    roughnessMap: brushedTex,
    bumpMap: brushedTex,
    bumpScale: 0.0004,
    anisotropy: 0.65,
    envMapIntensity: 1.15,
  });

  // 5. Polished Chrome (Sensor bezel trim + Spreader nozzle)
  const polishedChrome = new THREE.MeshStandardMaterial({
    name: 'PolishedChrome',
    color: new THREE.Color(0xeef2f6),
    metalness: 0.96,
    roughness: 0.1,
    envMapIntensity: 1.3,
  });

  // 6. Galvanized Steel Rear Sensor Housing (Photo #2 top metal backplate)
  const galvanizedSteel = new THREE.MeshStandardMaterial({
    name: 'GalvanizedSteelBackplate',
    color: new THREE.Color(0xb8bec6),
    metalness: 0.78,
    roughness: 0.44,
    bumpMap: bisqueTex,
    bumpScale: 0.0006,
    envMapIntensity: 0.85,
  });

  // 7. EPDM Black Rubber Sealing Gaskets (Rear water inlet & waste outlet rings)
  const rubberGasket = new THREE.MeshStandardMaterial({
    name: 'EPDM_RubberGasket',
    color: new THREE.Color(0x1e2126),
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });

  // 8. Machined Brass Inlet Sleeve (Inside rear top water port)
  const brassSleeve = new THREE.MeshStandardMaterial({
    name: 'BrassInletSleeve',
    color: new THREE.Color(0xb89c66),
    metalness: 0.86,
    roughness: 0.32,
    envMapIntensity: 1.0,
  });

  // 9. Dark Glossy Polycarbonate Infrared Sensor Strip
  const irLensGlass = new THREE.MeshPhysicalMaterial({
    name: 'IRSensorPolycarbonate',
    color: new THREE.Color(0x11151b),
    roughness: 0.07,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.15,
  });

  // 10. Recessed Dual IR Emitter/Receiver Optics
  const irDiodeDark = new THREE.MeshStandardMaterial({
    name: 'IROpticalDiode',
    color: new THREE.Color(0x3a4250),
    roughness: 0.16,
    metalness: 0.35,
  });

  // 11. Subtle Sensor Activity LED (controlled dynamically during post-use detection & flush)
  const sensorLed = new THREE.MeshStandardMaterial({
    name: 'IRStatusLED',
    color: new THREE.Color(0x18202c),
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 12. Dark recessed interior under drain strainer grate
  const drainInteriorDark = new THREE.MeshStandardMaterial({
    name: 'DrainTrapInterior',
    color: new THREE.Color(0x181c22),
    roughness: 0.72,
    metalness: 0.15,
  });

  // 13. Clear Shimmering Water Sheet / Cascade Curtain (rich aqua-blue contrast over white porcelain)
  const waterSheet = new THREE.MeshPhysicalMaterial({
    name: 'FlushWaterCascade',
    color: new THREE.Color(0x38bdf8),
    emissive: new THREE.Color(0x0c4a6e),
    emissiveIntensity: 0.08,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.333,
    transmission: isSoftwareGl ? 0 : 0.32,
    thickness: 0.018,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });

  // 14. Glossy Water Stream Ribbons & Falling Droplets
  const waterDroplet = new THREE.MeshPhysicalMaterial({
    name: 'FlushWaterDroplets',
    color: new THREE.Color(0x0ea5e9),
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.14,
    roughness: 0.05,
    metalness: 0.06,
    clearcoat: 1.0,
    ior: 1.333,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    envMapIntensity: 1.65,
  });

  // 15. Swirling Basin Water Pool around Drain Strainer
  const waterPool = new THREE.MeshPhysicalMaterial({
    name: 'FlushWaterVortexPool',
    color: new THREE.Color(0x38bdf8),
    emissive: new THREE.Color(0x0369a1),
    emissiveIntensity: 0.1,
    roughness: 0.06,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.333,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
  });

  const allMaterials: THREE.Material[] = [
    ceramicGlaze,
    ceramicBackUnglazed,
    ceramicBackCavity,
    brushedStainless,
    polishedChrome,
    galvanizedSteel,
    rubberGasket,
    brassSleeve,
    irLensGlass,
    irDiodeDark,
    sensorLed,
    drainInteriorDark,
    waterSheet,
    waterDroplet,
    waterPool,
  ];

  const allTextures: THREE.Texture[] = [brushedTex, bisqueTex, glazeBumpTex];

  return {
    ceramicGlaze,
    ceramicBackUnglazed,
    ceramicBackCavity,
    brushedStainless,
    polishedChrome,
    galvanizedSteel,
    rubberGasket,
    brassSleeve,
    irLensGlass,
    irDiodeDark,
    sensorLed,
    drainInteriorDark,
    waterSheet,
    waterDroplet,
    waterPool,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      allTextures.forEach((t) => t.dispose());
    },
  };
}
