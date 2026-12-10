/** An inclusive range to draw a value from. */
export interface Range {
  readonly min: number;
  readonly max: number;
}

/** Every gameplay tuning value lives here. Speeds in metres per second. */
export interface Tuning {
  readonly runSpeed: number;
  readonly sprintSpeed: number;
  readonly backpedalSpeed: number;
  /** Sideways distance a Juke covers, in metres. */
  readonly jukeDistance: number;
  /** Time over which a Juke's sideways cut is applied, in seconds. */
  readonly jukeSeconds: number;
  /** Time from the start of a Juke until another Juke is accepted, in seconds. */
  readonly jukeCooldownSeconds: number;
  /** Tallest ledge the Returner steps up (or snaps down) without stopping, in metres. */
  readonly maxStepHeight: number;
  /** Steepest slope the Returner can run up. */
  readonly maxSlopeDegrees: number;
  /** Time from the start of a Return until the kick launches, in seconds. */
  readonly kickDelaySeconds: number;
  /** Downfield distance of the kick from the kick line to where it lands, in yards. */
  readonly kickDistanceYards: Range;
  /** Time the kick spends in the air, in seconds. */
  readonly kickHangTimeSeconds: Range;
  /** The kick lands up to this many yards either side of the middle of the field. */
  readonly kickLateralSpreadYards: number;
  /** How much recent history the snapshot recorder keeps, in seconds (ADR 0002). */
  readonly recorderSeconds: number;
}

export const DEFAULT_TUNING: Tuning = {
  runSpeed: 6.5,
  sprintSpeed: 9.5,
  backpedalSpeed: 3,
  jukeDistance: 1.8,
  jukeSeconds: 0.2,
  jukeCooldownSeconds: 1,
  maxStepHeight: 0.3,
  maxSlopeDegrees: 40,
  kickDelaySeconds: 1.5,
  kickDistanceYards: { min: 55, max: 70 },
  kickHangTimeSeconds: { min: 3.8, max: 4.6 },
  kickLateralSpreadYards: 10,
  recorderSeconds: 6,
};
