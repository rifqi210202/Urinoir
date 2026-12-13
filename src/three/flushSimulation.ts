import { clamp, smoothstep } from './urinalMath';

export type FlushPhase = 'idle' | 'post_use_delay' | 'flushing' | 'draining';

export interface FlushConfig {
  /** Active water flush duration in seconds (2.0 - 12.0s) */
  duration: number;
  /** Flow speed multiplier (0.4x - 2.5x) */
  flowSpeed: number;
  /** Sensor detection delay after user finishes & steps away (0.5 - 2.0s) */
  postUseDelay: number;
  /** Whether to continuously repeat the post-use flush cycle */
  loop: boolean;
}

export interface FlushState {
  phase: FlushPhase;
  /** Elapsed time inside the current phase in seconds */
  phaseTime: number;
  /** Total elapsed time in current cycle in seconds */
  cycleTime: number;
  /** Continuous integrated stream phase (advances faster with higher flowSpeed) */
  streamPhase: number;
  /** Normalized water cascade strength [0..1] */
  flowIntensity: number;
  /** Normalized swirling water level around drain strainer [0..1] */
  poolLevel: number;
  /** Normalized vortex swirl angle in radians */
  vortexAngle: number;
  /** Active flush progress [0..1] during flushing phase */
  flushProgress: number;
  /** IR sensor LED visual state */
  sensorLedMode: 'off' | 'detecting' | 'flushing';
}

export const DEFAULT_FLUSH_CONFIG: FlushConfig = {
  duration: 5.0,
  flowSpeed: 1.0,
  postUseDelay: 1.0,
  loop: false,
};

export const DRAIN_TAIL_SECONDS = 1.4;

export function createInitialFlushState(): FlushState {
  return {
    phase: 'idle',
    phaseTime: 0,
    cycleTime: 0,
    streamPhase: 0,
    flowIntensity: 0,
    poolLevel: 0,
    vortexAngle: 0,
    flushProgress: 0,
    sensorLedMode: 'off',
  };
}

/**
 * Starts the realistic post-use flush sequence (simulating a person finishing & stepping away).
 */
export function triggerPostUseFlush(
  prev: FlushState,
  config: FlushConfig,
): FlushState {
  const skipDelay = config.postUseDelay <= 0.01;
  return {
    ...prev,
    phase: skipDelay ? 'flushing' : 'post_use_delay',
    phaseTime: 0,
    cycleTime: 0,
    flowIntensity: 0,
    flushProgress: 0,
    sensorLedMode: skipDelay ? 'flushing' : 'detecting',
  };
}

/**
 * Stops any active flush and smoothly transitions back to idle.
 */
export function stopFlush(): FlushState {
  return createInitialFlushState();
}

/**
 * Evaluates normalized hydraulic valve intensity [0..1] at normalized flush time t in [0..1].
 * Models a solenoid valve opening rapidly (first 12%), sustaining full cascade, then tapering smoothly (last 22%).
 */
export function evaluateFlushEnvelope(normalizedTime: number): number {
  const t = clamp(normalizedTime, 0, 1);
  const rampUp = smoothstep(0.0, 0.13, t);
  const rampDown = 1 - smoothstep(0.76, 1.0, t);
  return clamp(rampUp * rampDown, 0, 1);
}

/**
 * Advances the flush simulation state by dt seconds (pure, deterministic).
 */
export function stepFlushState(
  state: FlushState,
  config: FlushConfig,
  dt: number,
): FlushState {
  const safeDt = clamp(dt, 0, 0.28);
  const duration = clamp(config.duration, 1.0, 20.0);
  const speed = clamp(config.flowSpeed, 0.25, 3.0);
  const delay = clamp(config.postUseDelay, 0, 5.0);

  if (state.phase === 'idle') {
    return state;
  }

  let phase = state.phase;
  let phaseTime = state.phaseTime + safeDt;
  const cycleTime = state.cycleTime + safeDt;
  let flowIntensity = state.flowIntensity;
  let poolLevel = state.poolLevel;
  let flushProgress = state.flushProgress;
  let sensorLedMode = state.sensorLedMode;
  let streamPhase = state.streamPhase;
  let vortexAngle = state.vortexAngle;

  if (phase === 'post_use_delay') {
    flowIntensity = 0;
    poolLevel = Math.max(0, poolLevel - safeDt * 1.5);
    flushProgress = 0;
    sensorLedMode = 'detecting';

    if (phaseTime >= delay) {
      phase = 'flushing';
      phaseTime = phaseTime - delay;
      sensorLedMode = 'flushing';
    }
  }

  if (phase === 'flushing') {
    flushProgress = clamp(phaseTime / duration, 0, 1);
    flowIntensity = evaluateFlushEnvelope(flushProgress);
    sensorLedMode = 'flushing';

    // Stream flows downward proportionally to speed
    streamPhase += safeDt * speed * (0.9 + 0.6 * flowIntensity);

    // Basin pool rises with a slight hydraulic lag behind valve opening
    const targetPool = clamp(flowIntensity * (0.65 + 0.25 * speed), 0, 1);
    poolLevel += (targetPool - poolLevel) * Math.min(1, safeDt * 3.8);
    vortexAngle += safeDt * (2.6 + 3.8 * speed) * Math.max(0.2, poolLevel);

    if (phaseTime >= duration) {
      phase = 'draining';
      phaseTime = phaseTime - duration;
      flushProgress = 1;
      flowIntensity = 0;
      sensorLedMode = 'off';
    }
  }

  if (phase === 'draining') {
    const drainT = clamp(phaseTime / DRAIN_TAIL_SECONDS, 0, 1);
    flowIntensity = 0;
    poolLevel = Math.max(0, (1 - smoothstep(0, 1, drainT)) * 0.45);
    streamPhase += safeDt * speed * 0.35 * (1 - drainT);
    vortexAngle += safeDt * (2.2 * speed) * (1 - drainT * 0.65);
    sensorLedMode = 'off';

    if (phaseTime >= DRAIN_TAIL_SECONDS) {
      if (config.loop) {
        return triggerPostUseFlush(
          {
            ...createInitialFlushState(),
            streamPhase,
            vortexAngle,
          },
          config,
        );
      }
      return createInitialFlushState();
    }
  }

  return {
    phase,
    phaseTime,
    cycleTime,
    streamPhase,
    flowIntensity,
    poolLevel,
    vortexAngle,
    flushProgress,
    sensorLedMode,
  };
}

/**
 * Computes realistic hydraulic metrics for display in the studio UI.
 */
export function computeHydraulicMetrics(config: FlushConfig): {
  flowRateLpm: number;
  totalVolumeLiters: number;
  totalCycleSeconds: number;
} {
  // Typical commercial eco-urinal runs ~3.2 L/min at 1.0x nominal speed
  const flowRateLpm = Number((config.flowSpeed * 3.2).toFixed(2));
  // Effective average valve opening over envelope is ~0.82
  const totalVolumeLiters = Number(
    ((flowRateLpm / 60) * config.duration * 0.82).toFixed(2),
  );
  const totalCycleSeconds = Number(
    (config.postUseDelay + config.duration + DRAIN_TAIL_SECONDS).toFixed(1),
  );

  return {
    flowRateLpm,
    totalVolumeLiters,
    totalCycleSeconds,
  };
}
