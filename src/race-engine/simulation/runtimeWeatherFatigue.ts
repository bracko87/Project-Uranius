/**
 * runtimeWeatherFatigue.ts
 *
 * Pure deterministic calculation of in-stage fatigue caused by weather.
 *
 * Phase 8G.6 stores the result on RiderState.runtimeFatigue as metadata only.
 * The result does not alter movement, energy cost, separation, finishing,
 * incidents, persistence, or production execution.
 */

export interface RuntimeWeatherFatigueInput {
  readonly currentRuntimeFatigue:
    number
  readonly tickSeconds: number
  readonly fatigueGainMultiplier:
    number
  readonly resistance: number
  readonly recovery: number
}

export interface RuntimeWeatherFatigueResult {
  readonly previousRuntimeFatigue:
    number
  readonly fatigueGain: number
  readonly nextRuntimeFatigue:
    number

  readonly weatherExcessMultiplier:
    number
  readonly attributeProtectionMultiplier:
    number
}

const MAXIMUM_RUNTIME_FATIGUE =
  100

const BASE_HOURLY_WEATHER_FATIGUE =
  6

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.max(
    minimum,
    Math.min(
      maximum,
      value,
    ),
  )
}

function roundValue(
  value: number,
): number {
  return Number(
    value.toFixed(6),
  )
}

function assertFiniteRange(
  value: number,
  minimum: number,
  maximum: number,
  fieldName: string,
): void {
  if (
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(
      `calculateRuntimeWeatherFatigue: ${fieldName} must be finite and between ${minimum} and ${maximum}.`,
    )
  }
}

/**
 * Calculates deterministic weather-only runtime fatigue for one rider/tick.
 *
 * Rules:
 * - multiplier 1 is the exact neutral identity;
 * - only the amount above 1 creates weather fatigue;
 * - resistance and recovery reduce accumulation;
 * - weaker resistance/recovery increase accumulation;
 * - result is rounded deterministically and bounded to 0..100.
 */
export function calculateRuntimeWeatherFatigue(
  input:
    RuntimeWeatherFatigueInput,
): RuntimeWeatherFatigueResult {
  return calculateExposure(input, false)
}

/** Exact physical review can stop exposure at a fractional finish time. */
export function calculateWeatherFatigueForExposure(
  input: RuntimeWeatherFatigueInput,
): RuntimeWeatherFatigueResult {
  return calculateExposure(input, true)
}

/** Round each canonical excess factor, then accumulate exposure before one reserve update. */
export function calculateWeatherFatigueForSlices(
  input: Omit<RuntimeWeatherFatigueInput, 'fatigueGainMultiplier'>,
  slices: readonly {seconds:number;multiplier:number}[],
): RuntimeWeatherFatigueResult {
  let elapsed=0, excessSeconds=0
  for(const slice of slices){
    assertFiniteRange(slice.multiplier,1,2,'fatigueGainMultiplier')
    if(!Number.isFinite(slice.seconds)||slice.seconds<=0)throw new Error('invalid weather fatigue slice duration')
    elapsed+=slice.seconds
    excessSeconds+=slice.seconds*roundValue(slice.multiplier-1)
  }
  if(!slices.length||Math.abs(elapsed-input.tickSeconds)>1e-8)throw new Error('invalid weather fatigue coverage')
  const multiplier=slices[0].multiplier
  if(slices.every(s=>s.multiplier===multiplier))return calculateWeatherFatigueForExposure({...input,fatigueGainMultiplier:multiplier})
  return calculateExposure({...input,fatigueGainMultiplier:1},true,excessSeconds/input.tickSeconds)
}

function calculateExposure(
  input: RuntimeWeatherFatigueInput,
  allowFractionalSeconds: boolean,
  measuredWeatherExcess?:number,
): RuntimeWeatherFatigueResult {
  assertFiniteRange(
    input.currentRuntimeFatigue,
    0,
    MAXIMUM_RUNTIME_FATIGUE,
    'currentRuntimeFatigue',
  )

  if (
    !(allowFractionalSeconds ? Number.isFinite(input.tickSeconds) : Number.isInteger(input.tickSeconds)) ||
    input.tickSeconds <= 0
  ) {
    throw new Error(
      allowFractionalSeconds
        ? 'calculateWeatherFatigueForExposure: exposure seconds must be finite and positive.'
        : 'calculateRuntimeWeatherFatigue: tickSeconds must be a positive integer.',
    )
  }

  assertFiniteRange(
    input.fatigueGainMultiplier,
    1,
    2,
    'fatigueGainMultiplier',
  )

  assertFiniteRange(
    input.resistance,
    0,
    100,
    'resistance',
  )

  assertFiniteRange(
    input.recovery,
    0,
    100,
    'recovery',
  )

  const weatherExcessMultiplier = measuredWeatherExcess ??
    roundValue(
      Math.max(
        0,
        input.fatigueGainMultiplier -
          1,
      ),
    )

  if (
    weatherExcessMultiplier ===
      0 ||
    input.currentRuntimeFatigue >=
      MAXIMUM_RUNTIME_FATIGUE
  ) {
    return {
      previousRuntimeFatigue:
        input.currentRuntimeFatigue,
      fatigueGain: 0,
      nextRuntimeFatigue:
        input.currentRuntimeFatigue,
      weatherExcessMultiplier,
      attributeProtectionMultiplier:
        1,
    }
  }

  const averageProtectionAttribute =
    (
      input.resistance +
      input.recovery
    ) /
    2

  const attributeProtectionMultiplier =
    roundValue(
      clamp(
        1 -
          (
            (
              averageProtectionAttribute -
              50
            ) /
            50
          ) *
            0.2,
        0.8,
        1.2,
      ),
    )

  const unboundedFatigueGain =
    (
      input.tickSeconds /
      3600
    ) *
    BASE_HOURLY_WEATHER_FATIGUE *
    weatherExcessMultiplier *
    attributeProtectionMultiplier

  const nextRuntimeFatigue =
    roundValue(
      Math.min(
        MAXIMUM_RUNTIME_FATIGUE,
        input.currentRuntimeFatigue +
          unboundedFatigueGain,
      ),
    )

  return {
    previousRuntimeFatigue:
      input.currentRuntimeFatigue,
    fatigueGain:
      roundValue(
        nextRuntimeFatigue -
        input.currentRuntimeFatigue,
      ),
    nextRuntimeFatigue,
    weatherExcessMultiplier,
    attributeProtectionMultiplier,
  }
}
