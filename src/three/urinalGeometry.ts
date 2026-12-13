import * as THREE from 'three';
import {
  URINAL_DIMS,
  buildUrinalShellBuffers,
  evalBackPerimeter,
} from './urinalMath';
import type { UrinalMaterialSet } from './urinalMaterials';

export interface BuiltUrinalModel {
  root: THREE.Group;
  ceramicGroup: THREE.Group;
  sensorGroup: THREE.Group;
  nozzleGroup: THREE.Group;
  drainGroup: THREE.Group;
  rearPlumbingGroup: THREE.Group;
  sensorLedMesh: THREE.Mesh;
  stats: {
    meshCount: number;
    triangleCount: number;
  };
  dispose: () => void;
}

/**
 * Seam-averages vertex normals along theta = 0 / 2*PI so the glossy ceramic glaze
 * never exhibits a vertical shading discontinuity along the top centerline.
 */
function smoothSeamNormals(
  geometry: THREE.BufferGeometry,
  radialSegments: number,
  profileSegments: number,
): void {
  geometry.computeVertexNormals();
  const normalAttr = geometry.attributes.normal as THREE.BufferAttribute;
  const cols = radialSegments + 1;

  for (let r = 0; r <= profileSegments; r++) {
    const first = r * cols;
    const last = r * cols + radialSegments;

    const nx = normalAttr.getX(first) + normalAttr.getX(last);
    const ny = normalAttr.getY(first) + normalAttr.getY(last);
    const nz = normalAttr.getZ(first) + normalAttr.getZ(last);
    const len = Math.hypot(nx, ny, nz) || 1;

    normalAttr.setXYZ(first, nx / len, ny / len, nz / len);
    normalAttr.setXYZ(last, nx / len, ny / len, nz / len);
  }

  normalAttr.needsUpdate = true;
}

/**
 * Creates a closed 2D THREE.Shape matching the urinal's flat rear mounting silhouette
 * scaled inward by an optional offset in meters.
 */
function createBackPerimeterShape(insetMeters = 0, segments = 88): THREE.Shape {
  const shape = new THREE.Shape();
  const centerY = URINAL_DIMS.height * 0.52;

  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const pt = evalBackPerimeter(theta);

    let x = pt.x;
    let y = pt.y;
    if (insetMeters !== 0) {
      const dx = pt.x;
      const dy = pt.y - centerY;
      const len = Math.hypot(dx, dy) || 1;
      x -= (dx / len) * insetMeters;
      y -= (dy / len) * insetMeters * 0.92;
    }

    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds the detailed rear mounting face & plumbing ports matching reference photo #2:
 * - Matte unglazed warm-bisque ceramic perimeter mounting flange
 * - Recessed rear ceramic cavity with upper & lower structural horizontal ribs
 * - Two upper rectangular lightening recesses + keyhole mounting slots + lower bolt holes
 * - Upper central water inlet port with black EPDM rubber gasket & brass sleeve
 * - Lower central rear waste outlet port with thick black rubber gasket & vertical ceramic siphon channel
 */
function buildRearPlumbingStructure(
  materials: UrinalMaterialSet,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const rearGroup = new THREE.Group();
  rearGroup.name = 'RearMountingAndPlumbing';

  // 1. Unglazed Matte Bisque Perimeter Flange Ring tucked cleanly inside outer glazed ceramic edge
  const outerShape = createBackPerimeterShape(0.006, 92);
  const innerHolePath = new THREE.Path();
  const holePoints = createBackPerimeterShape(0.024, 84).getPoints(84);
  holePoints.forEach((pt, idx) => {
    if (idx === 0) innerHolePath.moveTo(pt.x, pt.y);
    else innerHolePath.lineTo(pt.x, pt.y);
  });
  outerShape.holes.push(innerHolePath);

  const flangeGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.014,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geometries.push(flangeGeo);
  const flangeMesh = new THREE.Mesh(flangeGeo, materials.ceramicBackUnglazed);
  flangeMesh.name = 'UnglazedMountingFlange';
  flangeMesh.position.z = 0.0005;
  flangeMesh.castShadow = true;
  flangeMesh.receiveShadow = true;
  rearGroup.add(flangeMesh);

  // 2. Recessed Ceramic Backing Plate closing the rear cavity strictly behind the inner basin (z = 0.032)
  const backPlateShape = createBackPerimeterShape(0.022, 72);
  const backPlateGeo = new THREE.ShapeGeometry(backPlateShape, 24);
  geometries.push(backPlateGeo);
  const backPlateMesh = new THREE.Mesh(backPlateGeo, materials.ceramicBackCavity);
  backPlateMesh.name = 'RearCavityInnerWall';
  backPlateMesh.rotation.y = Math.PI; // face -Z (rear)
  backPlateMesh.position.z = 0.032;
  backPlateMesh.receiveShadow = true;
  rearGroup.add(backPlateMesh);

  // 3. Sculpted convex ceramic belly protrusion visible inside rear cavity (never intersects front basin)
  const bellyGeo = new THREE.SphereGeometry(0.105, 32, 24);
  bellyGeo.scale(0.84, 1.78, 0.14);
  geometries.push(bellyGeo);
  const bellyMesh = new THREE.Mesh(bellyGeo, materials.ceramicBackCavity);
  bellyMesh.name = 'RearBowlShellContour';
  bellyMesh.position.set(0, 0.36, 0.033);
  rearGroup.add(bellyMesh);

  // 4. Upper Horizontal Structural Ceramic Rib (y = 0.562)
  const upperRibGeo = new THREE.BoxGeometry(0.285, 0.018, 0.026);
  geometries.push(upperRibGeo);
  const upperRib = new THREE.Mesh(upperRibGeo, materials.ceramicBackCavity);
  upperRib.name = 'UpperStructuralRib';
  upperRib.position.set(0, 0.562, 0.024);
  rearGroup.add(upperRib);

  // Upper vertical divider ribs framing the two square lightening pockets
  for (const side of [-1, 1]) {
    const pocketRibGeo = new THREE.BoxGeometry(0.014, 0.068, 0.022);
    geometries.push(pocketRibGeo);
    const pocketRib = new THREE.Mesh(pocketRibGeo, materials.ceramicBackCavity);
    pocketRib.position.set(side * 0.088, 0.605, 0.026);
    rearGroup.add(pocketRib);

    // Keyhole mounting boss + slot (left & right upper mounting cutouts)
    const keyholeBossGeo = new THREE.BoxGeometry(0.042, 0.048, 0.024);
    geometries.push(keyholeBossGeo);
    const keyholeBoss = new THREE.Mesh(keyholeBossGeo, materials.ceramicBackCavity);
    keyholeBoss.position.set(side * 0.125, 0.556, 0.022);
    rearGroup.add(keyholeBoss);

    const keyholeTopGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.012, 16);
    keyholeTopGeo.rotateX(Math.PI / 2);
    geometries.push(keyholeTopGeo);
    const keyholeTop = new THREE.Mesh(keyholeTopGeo, materials.drainInteriorDark);
    keyholeTop.position.set(side * 0.126, 0.565, 0.008);
    rearGroup.add(keyholeTop);

    const keyholeSlotGeo = new THREE.BoxGeometry(0.018, 0.014, 0.012);
    geometries.push(keyholeSlotGeo);
    const keyholeSlot = new THREE.Mesh(keyholeSlotGeo, materials.drainInteriorDark);
    keyholeSlot.position.set(side * 0.126, 0.554, 0.008);
    rearGroup.add(keyholeSlot);
  }

  // 5. Upper Central Water Inlet Port (y = 0.562, x = 0) with Black EPDM Gasket + Brass Sleeve
  const inletBossGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.028, 28);
  inletBossGeo.rotateX(Math.PI / 2);
  geometries.push(inletBossGeo);
  const inletBoss = new THREE.Mesh(inletBossGeo, materials.ceramicBackCavity);
  inletBoss.name = 'WaterInletCeramicBoss';
  inletBoss.position.set(0, 0.562, 0.024);
  rearGroup.add(inletBoss);

  const inletGasketGeo = new THREE.TorusGeometry(0.021, 0.0065, 16, 32);
  geometries.push(inletGasketGeo);
  const inletGasket = new THREE.Mesh(inletGasketGeo, materials.rubberGasket);
  inletGasket.name = 'WaterInletRubberGasket';
  inletGasket.position.set(0, 0.562, 0.009);
  rearGroup.add(inletGasket);

  const brassRingGeo = new THREE.CylinderGeometry(0.0145, 0.0145, 0.014, 24, 1, true);
  brassRingGeo.rotateX(Math.PI / 2);
  geometries.push(brassRingGeo);
  const brassRing = new THREE.Mesh(brassRingGeo, materials.brassSleeve);
  brassRing.name = 'WaterInletBrassSleeve';
  brassRing.position.set(0, 0.562, 0.012);
  rearGroup.add(brassRing);

  const inletCoreGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.014, 20);
  inletCoreGeo.rotateX(Math.PI / 2);
  geometries.push(inletCoreGeo);
  const inletCore = new THREE.Mesh(inletCoreGeo, materials.drainInteriorDark);
  inletCore.position.set(0, 0.562, 0.015);
  rearGroup.add(inletCore);

  // 6. Lower Horizontal Structural Rib + Side Bolt Holes (y = 0.214)
  const lowerRibGeo = new THREE.BoxGeometry(0.228, 0.016, 0.024);
  geometries.push(lowerRibGeo);
  const lowerRib = new THREE.Mesh(lowerRibGeo, materials.ceramicBackCavity);
  lowerRib.name = 'LowerStructuralRib';
  lowerRib.position.set(0, 0.214, 0.024);
  rearGroup.add(lowerRib);

  for (const side of [-1, 1]) {
    const boltBossGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.022, 20);
    boltBossGeo.rotateX(Math.PI / 2);
    geometries.push(boltBossGeo);
    const boltBoss = new THREE.Mesh(boltBossGeo, materials.ceramicBackCavity);
    boltBoss.position.set(side * 0.098, 0.214, 0.022);
    rearGroup.add(boltBoss);

    const boltHoleGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 16);
    boltHoleGeo.rotateX(Math.PI / 2);
    geometries.push(boltHoleGeo);
    const boltHole = new THREE.Mesh(boltHoleGeo, materials.drainInteriorDark);
    boltHole.position.set(side * 0.098, 0.214, 0.009);
    rearGroup.add(boltHole);
  }

  // 7. Lower Central Waste Outlet Port (y = 0.208, x = 0) + Thick Black EPDM Gasket + Siphon Channel
  const outletBossGeo = new THREE.CylinderGeometry(0.044, 0.052, 0.032, 32);
  outletBossGeo.rotateX(Math.PI / 2);
  geometries.push(outletBossGeo);
  const outletBoss = new THREE.Mesh(outletBossGeo, materials.ceramicBackCavity);
  outletBoss.name = 'WasteOutletCeramicBoss';
  outletBoss.position.set(0, 0.208, 0.024);
  rearGroup.add(outletBoss);

  const outletGasketGeo = new THREE.TorusGeometry(0.031, 0.0085, 18, 36);
  geometries.push(outletGasketGeo);
  const outletGasket = new THREE.Mesh(outletGasketGeo, materials.rubberGasket);
  outletGasket.name = 'WasteOutletRubberGasket';
  outletGasket.position.set(0, 0.208, 0.008);
  rearGroup.add(outletGasket);

  const outletCoreGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.018, 24);
  outletCoreGeo.rotateX(Math.PI / 2);
  geometries.push(outletCoreGeo);
  const outletCore = new THREE.Mesh(outletCoreGeo, materials.drainInteriorDark);
  outletCore.name = 'WasteOutletBore';
  outletCore.position.set(0, 0.208, 0.016);
  rearGroup.add(outletCore);

  // Vertical ceramic trap / siphon channel running down below waste outlet
  const siphonGeo = new THREE.CapsuleGeometry(0.031, 0.095, 12, 24);
  geometries.push(siphonGeo);
  const siphonChannel = new THREE.Mesh(siphonGeo, materials.ceramicBackCavity);
  siphonChannel.name = 'CeramicSiphonChannel';
  siphonChannel.position.set(0, 0.128, 0.028);
  rearGroup.add(siphonChannel);

  const siphonSpineGeo = new THREE.BoxGeometry(0.014, 0.06, 0.02);
  geometries.push(siphonSpineGeo);
  const siphonSpine = new THREE.Mesh(siphonSpineGeo, materials.ceramicBackCavity);
  siphonSpine.position.set(0, 0.052, 0.026);
  rearGroup.add(siphonSpine);

  return rearGroup;
}

/**
 * Builds the stainless steel perforated circular drain strainer grate
 * matching top & front mockups (1 center hole + 6 inner ring + 12 outer ring holes).
 */
function buildDrainStrainer(
  materials: UrinalMaterialSet,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const drainGroup = new THREE.Group();
  drainGroup.name = 'DrainStrainerAssembly';
  drainGroup.position.set(0, URINAL_DIMS.drainCenterY, URINAL_DIMS.drainCenterZ);
  // Tilt slightly to match inner basin floor slope
  drainGroup.rotation.x = 0.21;

  // Recessed dark trap cup beneath strainer
  const trapCupGeo = new THREE.CylinderGeometry(0.036, 0.028, 0.028, 32);
  geometries.push(trapCupGeo);
  const trapCup = new THREE.Mesh(trapCupGeo, materials.drainInteriorDark);
  trapCup.name = 'DrainRecessCup';
  trapCup.position.y = -0.014;
  drainGroup.add(trapCup);

  // Outer beveled stainless rim ring
  const outerBezelGeo = new THREE.TorusGeometry(0.0355, 0.0032, 16, 40);
  outerBezelGeo.rotateX(Math.PI / 2);
  geometries.push(outerBezelGeo);
  const outerBezel = new THREE.Mesh(outerBezelGeo, materials.polishedChrome);
  outerBezel.name = 'DrainBezelRing';
  outerBezel.position.y = 0.0012;
  drainGroup.add(outerBezel);

  // Perforated strainer disc with true geometric circular holes (1 + 6 + 12)
  const discRadius = 0.0345;
  const discShape = new THREE.Shape();
  discShape.absarc(0, 0, discRadius, 0, Math.PI * 2, false);

  const addCircularHole = (cx: number, cy: number, r: number) => {
    const hole = new THREE.Path();
    hole.absarc(cx, cy, r, 0, Math.PI * 2, true);
    discShape.holes.push(hole);
  };

  // Center hole
  addCircularHole(0, 0, 0.0034);

  // Inner ring: 6 holes
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    addCircularHole(Math.cos(ang) * 0.0125, Math.sin(ang) * 0.0125, 0.0031);
  }

  // Outer ring: 12 holes
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
    addCircularHole(Math.cos(ang) * 0.0245, Math.sin(ang) * 0.0245, 0.0029);
  }

  const discGeo = new THREE.ExtrudeGeometry(discShape, {
    depth: 0.0028,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0005,
    bevelSegments: 2,
    curveSegments: 28,
  });
  discGeo.rotateX(-Math.PI / 2);
  geometries.push(discGeo);

  const discMesh = new THREE.Mesh(discGeo, materials.brushedStainless);
  discMesh.name = 'PerforatedStrainerGrate';
  discMesh.position.y = -0.0018;
  discMesh.receiveShadow = true;
  drainGroup.add(discMesh);

  return drainGroup;
}

/**
 * Builds the precision metallic chrome flush spreader nozzle tucked under the upper hood.
 */
function buildSpreaderNozzle(
  materials: UrinalMaterialSet,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const nozzleGroup = new THREE.Group();
  nozzleGroup.name = 'WaterSpreaderNozzle';
  nozzleGroup.position.set(0, URINAL_DIMS.nozzleY, URINAL_DIMS.nozzleZ);

  // Upper mounting flange hidden flush against ceramic underside
  const collarGeo = new THREE.CylinderGeometry(0.011, 0.0095, 0.008, 24);
  geometries.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, materials.polishedChrome);
  collar.name = 'NozzleCollar';
  collar.position.y = 0.002;
  nozzleGroup.add(collar);

  // Visible protruding chrome spray jet stud (clearly visible in front, top & 3/4 mockups)
  const studGeo = new THREE.CylinderGeometry(0.0052, 0.0044, 0.012, 20);
  geometries.push(studGeo);
  const stud = new THREE.Mesh(studGeo, materials.polishedChrome);
  stud.name = 'NozzleJetStud';
  stud.position.y = -0.006;
  nozzleGroup.add(stud);

  // Lower diffuser tip & water slot
  const tipGeo = new THREE.TorusGeometry(0.0042, 0.0011, 10, 20);
  tipGeo.rotateX(Math.PI / 2);
  geometries.push(tipGeo);
  const tip = new THREE.Mesh(tipGeo, materials.brushedStainless);
  tip.name = 'NozzleDiffuserRing';
  tip.position.y = -0.011;
  nozzleGroup.add(tip);

  return nozzleGroup;
}

/**
 * Builds the wall-mounted square stainless-steel IR automatic flush sensor plate
 * matching front, side, top, 3/4, AND rear mounting mockups!
 */
function buildIRFlushSensor(
  materials: UrinalMaterialSet,
  geometries: THREE.BufferGeometry[],
): { sensorGroup: THREE.Group; sensorLedMesh: THREE.Mesh } {
  const sensorGroup = new THREE.Group();
  sensorGroup.name = 'IRFlushSensorPlate';
  sensorGroup.position.set(0, URINAL_DIMS.sensorCenterY, 0);

  const size = URINAL_DIMS.sensorSize; // 0.104m
  const thick = URINAL_DIMS.sensorThickness; // 0.012m

  // 1. Outer polished chrome beveled frame housing
  const frameShape = new THREE.Shape();
  const hs = size * 0.5;
  const r = 0.0022;
  frameShape.moveTo(-hs + r, -hs);
  frameShape.lineTo(hs - r, -hs);
  frameShape.quadraticCurveTo(hs, -hs, hs, -hs + r);
  frameShape.lineTo(hs, hs - r);
  frameShape.quadraticCurveTo(hs, hs, hs - r, hs);
  frameShape.lineTo(-hs + r, hs);
  frameShape.quadraticCurveTo(-hs, hs, -hs, hs - r);
  frameShape.lineTo(-hs, -hs + r);
  frameShape.quadraticCurveTo(-hs, -hs, -hs + r, -hs);

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: thick - 0.002,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0014,
    bevelSegments: 2,
  });
  geometries.push(frameGeo);
  const frameMesh = new THREE.Mesh(frameGeo, materials.polishedChrome);
  frameMesh.name = 'SensorOuterFrame';
  frameMesh.position.z = 0.0014;
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  sensorGroup.add(frameMesh);

  // 2. Brushed stainless steel recessed front faceplate
  const faceGeo = new THREE.BoxGeometry(size - 0.011, size - 0.011, 0.0022);
  geometries.push(faceGeo);
  const faceMesh = new THREE.Mesh(faceGeo, materials.brushedStainless);
  faceMesh.name = 'SensorFrontFaceplate';
  faceMesh.position.z = thick + 0.0005;
  sensorGroup.add(faceMesh);

  // 3. Subtle square engraved manual-override push button detail (center-upper)
  const btnOutlineSize = 0.022;
  const btnGrooveGeo = new THREE.BoxGeometry(btnOutlineSize, btnOutlineSize, 0.0012);
  geometries.push(btnGrooveGeo);
  const btnGroove = new THREE.Mesh(btnGrooveGeo, materials.irDiodeDark);
  btnGroove.name = 'ManualOverrideGroove';
  btnGroove.position.set(0, 0.006, thick + 0.0012);
  sensorGroup.add(btnGroove);

  const btnCapGeo = new THREE.BoxGeometry(btnOutlineSize - 0.0024, btnOutlineSize - 0.0024, 0.0016);
  geometries.push(btnCapGeo);
  const btnCap = new THREE.Mesh(btnCapGeo, materials.brushedStainless);
  btnCap.name = 'ManualOverrideButton';
  btnCap.position.set(0, 0.006, thick + 0.0015);
  sensorGroup.add(btnCap);

  // 4. Bottom glossy black polycarbonate IR sensor strip
  const stripGeo = new THREE.BoxGeometry(size - 0.018, 0.0175, 0.0022);
  geometries.push(stripGeo);
  const stripMesh = new THREE.Mesh(stripGeo, materials.irLensGlass);
  stripMesh.name = 'IRSensorDarkStrip';
  stripMesh.position.set(0, -hs + 0.0175, thick + 0.0011);
  sensorGroup.add(stripMesh);

  // Dual recessed IR emitter / receiver optical windows inside the black strip
  for (const offset of [-0.0075, 0.0075]) {
    const opticGeo = new THREE.BoxGeometry(0.0055, 0.0055, 0.0012);
    geometries.push(opticGeo);
    const optic = new THREE.Mesh(opticGeo, materials.irDiodeDark);
    optic.position.set(offset, -hs + 0.0175, thick + 0.0019);
    sensorGroup.add(optic);
  }

  // Subtle status LED dot inside right edge of dark IR strip (illuminates during post-use trigger/flush)
  const ledGeo = new THREE.CircleGeometry(0.0021, 16);
  geometries.push(ledGeo);
  const sensorLedMesh = new THREE.Mesh(ledGeo, materials.sensorLed);
  sensorLedMesh.name = 'SensorActivityLED';
  sensorLedMesh.position.set(0.025, -hs + 0.0175, thick + 0.0024);
  sensorGroup.add(sensorLedMesh);

  // 5. Rear Galvanized Steel Mounting Bracket (matching photo #2 top metal back view!)
  const backBracketGeo = new THREE.BoxGeometry(size - 0.008, size - 0.008, 0.0025);
  geometries.push(backBracketGeo);
  const backBracket = new THREE.Mesh(backBracketGeo, materials.galvanizedSteel);
  backBracket.name = 'SensorRearBackplate';
  backBracket.position.set(0, 0, 0.0002);
  sensorGroup.add(backBracket);

  // Raised stamped central electronics box on the rear
  const rearBoxGeo = new THREE.BoxGeometry(0.064, 0.064, 0.0045);
  geometries.push(rearBoxGeo);
  const rearBox = new THREE.Mesh(rearBoxGeo, materials.galvanizedSteel);
  rearBox.name = 'SensorRearElectronicsBox';
  rearBox.position.set(0, 0, -0.002);
  sensorGroup.add(rearBox);

  // Corner screw holes & side alignment slots on rear plate
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const screwGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.004, 12);
      screwGeo.rotateX(Math.PI / 2);
      geometries.push(screwGeo);
      const screw = new THREE.Mesh(screwGeo, materials.drainInteriorDark);
      screw.position.set(sx * 0.041, sy * 0.041, -0.0005);
      sensorGroup.add(screw);
    }

    const slotGeo = new THREE.BoxGeometry(0.0035, 0.015, 0.004);
    geometries.push(slotGeo);
    const slot = new THREE.Mesh(slotGeo, materials.drainInteriorDark);
    slot.position.set(sx * 0.041, 0, -0.0005);
    sensorGroup.add(slot);
  }

  // Rear cable / solenoid connector port detail
  const connectorGeo = new THREE.BoxGeometry(0.015, 0.018, 0.004);
  geometries.push(connectorGeo);
  const connector = new THREE.Mesh(connectorGeo, materials.rubberGasket);
  connector.name = 'SensorSolenoidPort';
  connector.position.set(0.015, -0.015, -0.0038);
  sensorGroup.add(connector);

  return { sensorGroup, sensorLedMesh };
}

/**
 * Builds the complete, museum-grade multi-part 3D Urinal + IR Sensor assembly.
 */
export function buildUrinalModel(materials: UrinalMaterialSet): BuiltUrinalModel {
  const root = new THREE.Group();
  root.name = 'Urinoir_3D_Assembly';

  const geometries: THREE.BufferGeometry[] = [];

  // 1. Primary Parametric Glossy Ceramic Shell (continuous outer + rim + inner basin + side D-pockets)
  const ceramicGroup = new THREE.Group();
  ceramicGroup.name = 'CeramicBodyGroup';

  const radialSegments = 96;
  const profileSegments = 64;
  const shellData = buildUrinalShellBuffers(radialSegments, profileSegments);

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.BufferAttribute(shellData.positions, 3));
  shellGeo.setAttribute('uv', new THREE.BufferAttribute(shellData.uvs, 2));
  shellGeo.setIndex(new THREE.BufferAttribute(shellData.indices, 1));
  smoothSeamNormals(shellGeo, radialSegments, profileSegments);
  shellGeo.computeBoundingBox();
  shellGeo.computeBoundingSphere();
  geometries.push(shellGeo);

  const shellMesh = new THREE.Mesh(shellGeo, materials.ceramicGlaze);
  shellMesh.name = 'CeramicUrinalShell';
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  ceramicGroup.add(shellMesh);
  root.add(ceramicGroup);

  // 2. Rear Ceramic Mounting Flange, Ribs, Gaskets & Siphon Channel
  const rearPlumbingGroup = buildRearPlumbingStructure(materials, geometries);
  root.add(rearPlumbingGroup);

  // 3. Recessed Stainless Steel Perforated Drain Strainer
  const drainGroup = buildDrainStrainer(materials, geometries);
  root.add(drainGroup);

  // 4. Top Chrome Water Spreader Nozzle
  const nozzleGroup = buildSpreaderNozzle(materials, geometries);
  root.add(nozzleGroup);

  // 5. Overhead Wall-Mounted IR Automatic Flush Sensor Plate
  const { sensorGroup, sensorLedMesh } = buildIRFlushSensor(materials, geometries);
  root.add(sensorGroup);

  // Compute exact mesh & triangle counts for accurate telemetry
  let meshCount = 0;
  let triangleCount = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      const geo = obj.geometry;
      if (geo.index) {
        triangleCount += Math.floor(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangleCount += Math.floor(geo.attributes.position.count / 3);
      }
    }
  });

  return {
    root,
    ceramicGroup,
    sensorGroup,
    nozzleGroup,
    drainGroup,
    rearPlumbingGroup,
    sensorLedMesh,
    stats: {
      meshCount,
      triangleCount,
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
