/**
 * Field geometry. World units are metres. The Returner's own goal line is at z = 0 and
 * downfield is +z, so the opponent goal line is at z = 100 yards. x = 0 is the middle of the field.
 */
export const YARD = 0.9144;

export const FIELD = {
  /** Distance between the goal lines. */
  length: 100 * YARD,
  endZoneDepth: 10 * YARD,
  width: (160 / 3) * YARD,
  ownGoalLineZ: 0,
  opponentGoalLineZ: 100 * YARD,
} as const;

/** z coordinate of a yard line measured from the Returner's own goal line. */
export function yardLineZ(yardsFromOwnGoal: number): number {
  return yardsFromOwnGoal * YARD;
}
