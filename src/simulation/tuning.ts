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
  /**
   * The catch zone: a sphere in front of the Returner's chest and hands. The catch is decided
   * when the ball first enters it. Offsets are from the Returner's capsule centre, in metres.
   */
  readonly catchZone: { readonly radius: number; readonly forward: number; readonly up: number };
  /** A Catch Score (0 to 1) at or above this is a clean catch; below it is a Muff. */
  readonly catchScoreThreshold: number;
  /**
   * How much each part of the Catch Score counts; each part scores 0 to 1 and the weights should
   * sum to 1. relativeSpeed: the ball's speed relative to the hands; contactAngle: how squarely
   * the Returner faces the direction the ball comes from; approach: whether the Returner was
   * moving toward the ball (standing still scores half).
   */
  readonly catchScoreWeights: {
    readonly relativeSpeed: number;
    readonly contactAngle: number;
    readonly approach: number;
  };
  /**
   * Ball speed relative to the hands (m/s) that still scores full marks, and the speed at which
   * the relative-speed part falls to zero.
   */
  readonly catchRelativeSpeed: Range;
  /** Contact angle (degrees between facing and the ball's incoming direction) scoring zero. */
  readonly catchMaxContactAngleDegrees: number;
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
  catchZone: { radius: 0.6, forward: 0.4, up: 0.35 },
  catchScoreThreshold: 0.7,
  catchScoreWeights: { relativeSpeed: 0.35, contactAngle: 0.35, approach: 0.3 },
  catchRelativeSpeed: { min: 30, max: 38 },
  catchMaxContactAngleDegrees: 90,
};
