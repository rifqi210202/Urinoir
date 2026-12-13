import test from 'node:test';
import assert from 'node:assert/strict';
import {
  URINAL_DIMS,
  buildUrinalShellBuffers,
  evalBackPerimeter,
  evalSidePocketIndent,
  evalUrinalShellPoint,
  evalWaterStreamPoint,
} from './urinalMath';

test('urinal back perimeter is symmetric in X and spans full height', () => {
  const top = evalBackPerimeter(0);
  const bottom = evalBackPerimeter(Math.PI);
  const right = evalBackPerimeter(Math.PI / 2);
  const left = evalBackPerimeter((3 * Math.PI) / 2);

  assert.ok(Math.abs(top.x) < 1e-6);
  assert.ok(Math.abs(top.y - URINAL_DIMS.height) < 1e-4);
  assert.ok(Math.abs(bottom.x) < 1e-6);
  assert.ok(Math.abs(bottom.y) < 1e-4);
  assert.ok(Math.abs(right.x + left.x) < 1e-6);
  assert.ok(Math.abs(right.y - left.y) < 1e-6);
  assert.ok(right.x > 0.14 && right.x <= URINAL_DIMS.maxHalfWidth + 0.01);
});

test('parametric urinal shell produces finite watertight vertices matching real-world proportions', () => {
  const mesh = buildUrinalShellBuffers(48, 32);
  assert.equal(mesh.vertexCount, 49 * 33);
  assert.equal(mesh.triangleCount, 48 * 32 * 2);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < mesh.vertexCount; i++) {
    const x = mesh.positions[i * 3];
    const y = mesh.positions[i * 3 + 1];
    const z = mesh.positions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }

  // Symmetric width ~0.36m, height ~0.68m, depth ~0.32-0.35m
  assert.ok(Math.abs(minX + maxX) < 1e-4);
  assert.ok(maxX - minX > 0.34 && maxX - minX < 0.42);
  assert.ok(minY >= -0.01 && maxY >= 0.67 && maxY <= 0.70);
  assert.ok(minZ >= -0.005 && maxZ > 0.30 && maxZ < 0.38);
});

test('side D-pocket indentation carves cleanly into lower side flanks and stays zero elsewhere', () => {
  const pocketCenterIndent = evalSidePocketIndent(0.13, 0.118, 0.06, 1.0);
  const upperWallIndent = evalSidePocketIndent(0.17, 0.52, 0.06, 1.0);
  const frontLipIndent = evalSidePocketIndent(0.02, 0.21, 0.30, 1.0);

  assert.ok(pocketCenterIndent > 0.015 && pocketCenterIndent <= 0.04);
  assert.equal(upperWallIndent, 0);
  assert.equal(frontLipIndent, 0);
});

test('water streamlines start at chrome spreader nozzle and converge smoothly into drain strainer', () => {
  const startCenter = evalWaterStreamPoint(0, 0);
  const endCenter = evalWaterStreamPoint(0, 1);
  const midRight = evalWaterStreamPoint(0.85, 0.45);
  const midLeft = evalWaterStreamPoint(-0.85, 0.45);

  assert.ok(Math.abs(startCenter.y - URINAL_DIMS.nozzleY) < 0.02);
  assert.ok(Math.abs(endCenter.y - URINAL_DIMS.drainCenterY) < 0.02);
  assert.ok(Math.abs(endCenter.z - URINAL_DIMS.drainCenterZ) < 0.03);
  // Symmetric fanning left/right
  assert.ok(Math.abs(midRight.x + midLeft.x) < 1e-6);
  assert.ok(midRight.x > 0.07);

  // Confirm shell point at s=1 lands on drain perimeter radius
  const drainRim = evalUrinalShellPoint(Math.PI / 2, 1.0);
  assert.ok(Math.abs(drainRim.x - URINAL_DIMS.drainRadius) < 1e-5);
});
