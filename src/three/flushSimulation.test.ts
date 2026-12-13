import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLUSH_CONFIG,
  DRAIN_TAIL_SECONDS,
  computeHydraulicMetrics,
  createInitialFlushState,
  evaluateFlushEnvelope,
  stepFlushState,
  stopFlush,
  triggerPostUseFlush,
} from './flushSimulation';
import { hasValidGlbMagicHeader } from './glbExporter';

test('flush envelope opens smoothly, peaks at 1.0, and closes smoothly to 0', () => {
  assert.equal(evaluateFlushEnvelope(0), 0);
  assert.ok(evaluateFlushEnvelope(0.5) > 0.99);
  assert.equal(evaluateFlushEnvelope(1), 0);
  assert.ok(evaluateFlushEnvelope(0.06) > 0 && evaluateFlushEnvelope(0.06) < 0.8);
});

test('post-use flush state machine progresses through delay -> flushing -> draining -> idle', () => {
  const config = {
    ...DEFAULT_FLUSH_CONFIG,
    postUseDelay: 1.0,
    duration: 4.0,
    flowSpeed: 1.5,
    loop: false,
  };

  let state = triggerPostUseFlush(createInitialFlushState(), config);
  assert.equal(state.phase, 'post_use_delay');
  assert.equal(state.sensorLedMode, 'detecting');
  assert.equal(state.flowIntensity, 0);

  // Advance 0.5s -> still waiting for user departure delay
  for (let i = 0; i < 10; i++) {
    state = stepFlushState(state, config, 0.05);
  }
  assert.equal(state.phase, 'post_use_delay');

  // Advance 1.0s more -> actively flushing
  for (let i = 0; i < 20; i++) {
    state = stepFlushState(state, config, 0.05);
  }
  assert.equal(state.phase, 'flushing');
  assert.equal(state.sensorLedMode, 'flushing');
  assert.ok(state.flowIntensity > 0.8);
  assert.ok(state.poolLevel > 0.2);

  // Advance remaining 3.8s -> transitions to draining tail
  for (let i = 0; i < 76; i++) {
    state = stepFlushState(state, config, 0.05);
  }
  assert.equal(state.phase, 'draining');
  assert.equal(state.flowIntensity, 0);

  // Advance past draining tail -> returns to idle cleanly
  for (let i = 0; i < 35; i++) {
    state = stepFlushState(state, config, 0.05);
  }
  assert.equal(state.phase, 'idle');
  assert.equal(state.poolLevel, 0);
});

test('higher flowSpeed advances stream phase and hydraulic flow rate proportionally', () => {
  const slowCfg = { ...DEFAULT_FLUSH_CONFIG, postUseDelay: 0, flowSpeed: 0.5 };
  const fastCfg = { ...DEFAULT_FLUSH_CONFIG, postUseDelay: 0, flowSpeed: 2.0 };

  let slow = triggerPostUseFlush(createInitialFlushState(), slowCfg);
  let fast = triggerPostUseFlush(createInitialFlushState(), fastCfg);

  for (let i = 0; i < 20; i++) {
    slow = stepFlushState(slow, slowCfg, 0.05);
    fast = stepFlushState(fast, fastCfg, 0.05);
  }

  assert.ok(fast.streamPhase > slow.streamPhase * 3.5);
  const slowMetrics = computeHydraulicMetrics(slowCfg);
  const fastMetrics = computeHydraulicMetrics(fastCfg);
  assert.equal(fastMetrics.flowRateLpm, slowMetrics.flowRateLpm * 4);
  assert.equal(
    fastMetrics.totalCycleSeconds,
    Number((fastCfg.postUseDelay + fastCfg.duration + DRAIN_TAIL_SECONDS).toFixed(1)),
  );
});

test('stopFlush immediately resets active cycle to idle', () => {
  const active = triggerPostUseFlush(createInitialFlushState(), DEFAULT_FLUSH_CONFIG);
  assert.equal(active.phase, 'post_use_delay');
  const stopped = stopFlush();
  assert.equal(stopped.phase, 'idle');
  assert.equal(stopped.sensorLedMode, 'off');
});

test('hasValidGlbMagicHeader validates glTF 2.0 binary header', () => {
  const valid = new ArrayBuffer(12);
  const v = new DataView(valid);
  v.setUint32(0, 0x46546c67, true); // "glTF"
  v.setUint32(4, 2, true); // version 2
  v.setUint32(8, 12, true);
  assert.equal(hasValidGlbMagicHeader(valid), true);

  const invalid = new ArrayBuffer(12);
  assert.equal(hasValidGlbMagicHeader(invalid), false);
});
