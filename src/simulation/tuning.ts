/** Every gameplay tuning value lives here. Speeds in metres per second. */
export interface Tuning {
  readonly runSpeed: number;
  readonly sprintSpeed: number;
  readonly backpedalSpeed: number;
  /** Tallest ledge the Returner steps up (or snaps down) without stopping, in metres. */
  readonly maxStepHeight: number;
  /** Steepest slope the Returner can run up. */
  readonly maxSlopeDegrees: number;
}

export const DEFAULT_TUNING: Tuning = {
  runSpeed: 6.5,
  sprintSpeed: 9.5,
  backpedalSpeed: 3,
  maxStepHeight: 0.3,
  maxSlopeDegrees: 40,
};
