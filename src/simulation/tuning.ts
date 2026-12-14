/** An inclusive range to draw a value from. */
export interface Range {
  readonly min: number;
  readonly max: number;
}

/** A Rating's spread across a team: each player's value is drawn uniformly from mean ± spread. */
export interface RatingSpread {
  readonly mean: number;
  readonly spread: number;
}

/**
 * The Ratings a team's players are drawn from (seeded, once per simulation). Ratings are
 * multipliers around 1: speed scales a player's top speed; strength is for Blocks.
 */
export interface TeamProfile {
  readonly speed: RatingSpread;
  readonly strength: RatingSpread;
}

/** A player's Ratings: multipliers around 1, drawn from his Team Profile (the Returner's are fixed). */
export interface Ratings {
  readonly speed: number;
  readonly strength: number;
}

/** A preset of how good the Kicking Team is; Seasons will set it per opponent. */
export type Difficulty = 'rookie' | 'veteran' | 'hall-of-fame';

/**
 * Each Difficulty's multipliers on the Kicking Team: its Team Profile's speed and strength means
 * (strength also lowers hit power and Block wins), the Defenders' turn rate, and the odds of a
 * Block being a Pancake. Hall of Fame leaves the Defenders as tuned. Speed stays close to 1 because a
 * few percent of top speed decides whether they catch the Returner; lower a factor for an easier
 * preset. `pancakeOdds` is separate from strength because strength alone moves Pancakes only
 * ~1.6× at Rookie; raising `blockStrengthWeight` instead would make them swing wildly per player.
 */
export const DIFFICULTIES: Record<Difficulty, { speed: number; strength: number; turnRate: number; pancakeOdds: number }> = {
  rookie: { speed: 0.90, strength: 0.78, turnRate: 0.78, pancakeOdds: 3.0 },
  veteran: { speed: 0.94, strength: 0.88, turnRate: 0.88, pancakeOdds: 2.5 },
  'hall-of-fame': { speed: 1, strength: 1, turnRate: 1, pancakeOdds: 1.5 },
};

/** `tuning` with the Difficulty's multipliers applied to the Kicking Team. */
export function withDifficulty(tuning: Tuning, difficulty: Difficulty): Tuning {
  const factor = DIFFICULTIES[difficulty];
  const { speed, strength } = tuning.kickingTeamProfile;
  return {
    ...tuning,
    kickingTeamProfile: {
      speed: { ...speed, mean: speed.mean * factor.speed },
      strength: { ...strength, mean: strength.mean * factor.strength },
    },
    defenderTurnRateDegreesPerSecond: tuning.defenderTurnRateDegreesPerSecond * factor.turnRate,
    blockPancakeOdds: tuning.blockPancakeOdds * factor.pancakeOdds,
  };
}

/** A Defender's hit power, or the Returner's Truck power, from his Ratings (see `hitPowerStrengthWeight`). */
export function hitPower(ratings: Ratings, tuning: Tuning): number {
  return tuning.hitPowerStrengthWeight * ratings.strength + tuning.hitPowerSpeedWeight * ratings.speed;
}

/** Every gameplay tuning value lives here. Speeds in metres per second. */
export interface Tuning {
  /**
   * The Returner's Ratings, fixed rather than drawn. Speed scales his run, sprint, backpedal and
   * strafe speeds (not the Juke); with strength it gives his Truck power. Raise them for a faster,
   * harder-running Returner.
   */
  readonly returnerRatings: Ratings;
  readonly runSpeed: number;
  readonly sprintSpeed: number;
  readonly backpedalSpeed: number;
  /**
   * Top sideways (strafe) speed, in m/s; sprint does not boost it. Combined with forward or
   * backpedal movement, the overall speed never exceeds the faster of the two parts.
   */
  readonly strafeSpeed: number;
  /** Sideways distance a Juke covers, in metres. */
  readonly jukeDistance: number;
  /** Time over which a Juke's sideways cut is applied, in seconds. */
  readonly jukeSeconds: number;
  /** Time from the start of a Juke until another Juke is accepted, in seconds. */
  readonly jukeCooldownSeconds: number;
  /**
   * How long a Truck lasts, in seconds: a Defender first touched in this window is decided by the
   * Truck contest. Raise it to make Trucks easier to time.
   */
  readonly truckSeconds: number;
  /** Fraction of his normal speed the Returner runs at during a Truck (no Juke or strafe then). Raise it to make Trucking cost less speed. */
  readonly truckSpeedFactor: number;
  /**
   * Time from the end of a Truck window (or a winning Truck, which ends it) until another Truck is
   * accepted, in seconds. Raise it to allow fewer Trucks.
   */
  readonly truckCooldownSeconds: number;
  /** Chance (0 to 1) that a Truck wins between equally powerful players, when the contact is neither Bump nor Big Hit strength. Raise it to make Trucks win more. */
  readonly truckBaseOdds: number;
  /**
   * How strongly power shifts a Truck's odds: the base odds are multiplied by (the Returner's Truck
   * power / the Defender's hit power) to this power. 0 ignores power; raise it to make it matter more.
   */
  readonly truckPowerWeight: number;
  /** How long the Returner stumbles after a winning Truck, in seconds. Raise it to make a win cost more time. */
  readonly truckStumbleSeconds: number;
  /** Fraction of his normal speed the Returner moves at while stumbling. Raise it to make the stumble milder. */
  readonly truckStumbleSpeedFactor: number;
  /** Tallest ledge a character steps up without stopping, in metres. Higher lets them climb taller steps. */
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
  /**
   * The pre-catch zone: a sphere of this radius (metres) around the Returner's capsule centre.
   * While the kick is in flight inside it, the arms reach for the ball (see WorldSnapshot.armReach).
   */
  readonly preCatchZoneRadius: number;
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
  /**
   * How much slower a Defender's top speed is than the Returner's sprint, in m/s, before his speed
   * Rating scales it: a sprinting Returner with a head start pulls away, anything slower gets run
   * down. Lower it to make the Defenders harder (faster); raise it to make them easier.
   */
  readonly defenderSpeedBelowSprint: number;
  /**
   * How fast the Defender's direction of travel (and facing) can turn, in degrees per second.
   * Lower, a Juke or sharp cut makes him overrun and swing wide; raise it to make the Defender
   * harder (he follows cuts more tightly).
   */
  readonly defenderTurnRateDegreesPerSecond: number;
  /**
   * The furthest ahead the Defender's pursuit leads the Returner, in seconds: he aims at where the
   * Returner will be in at most this long if they keep their velocity. Raise it to make the
   * Defender harder (he cuts off the Returner's line); 0 chases where the Returner is now.
   */
  readonly defenderMaxLeadSeconds: number;
  /**
   * The Tackle threshold. Contact strength is the closing speed of the Defender and the Returner
   * along the line between their capsule centres when the capsules first touch, in m/s (the
   * impulse of the contact per unit of mass), times the Defender's hit power. At or above this a contact with the ball carrier is
   * a Tackle; below it, or before the catch, it is a Bump.
   */
  readonly tackleThreshold: number;
  /**
   * The Big Hit threshold, in m/s of contact strength like `tackleThreshold` (and above it): a
   * Tackle at or above it is also a Big Hit and replays automatically. A Defender at full speed
   * into a standing Returner (about 7.5) is not one; running into him head-on (about 14) is.
   * Raise it to make Big Hits rarer.
   */
  readonly bigHitThreshold: number;
  /**
   * How much a Defender's strength and speed Ratings count toward his hit power (and the Returner's
   * toward his Truck power): hit power = strength weight × strength + speed weight × speed, a
   * multiplier around 1 when the weights sum to 1. Contact strength is the closing speed times the
   * Defender's hit power. Raise a weight to make that Rating matter more in contact.
   */
  readonly hitPowerStrengthWeight: number;
  readonly hitPowerSpeedWeight: number;
  /** How far a Bump shoves the Returner away from the Defender, in metres. */
  readonly bumpPushDistance: number;
  /** Time over which a Bump's shove is applied, in seconds. */
  readonly bumpPushSeconds: number;
  /**
   * After a Bump the Defender stands for this long before pursuing again, in seconds; its contact
   * counts for nothing meanwhile, so one collision never registers as a second, harder contact.
   */
  readonly defenderBumpRecoverySeconds: number;
  /**
   * On a Tackle both characters go limp as ragdolls (ADR 0003). This fraction of the contact
   * speed passes to the whole Returner along the hit (and is taken from the Defender), like two
   * equal bodies colliding and moving on together at 0.5.
   */
  readonly tackleMomentumTransfer: number;
  /**
   * Extra velocity along the hit, as a fraction of the contact speed, given to the upper body of
   * both ragdolls (nothing at the feet, all of it at the shoulders): the Returner is knocked over
   * backwards and the Defender falls forward on top.
   */
  readonly tackleTopple: number;
  /**
   * Seconds a Muffed ball stays a Loose Ball for the Returner or a Defender to recover; then the
   * Return ends as a Muff. Raising it gives a longer scramble.
   */
  readonly looseBallSeconds: number;
  /**
   * How far (metres) beyond a character's capsule surface, on the field plane, a grounded Loose
   * Ball can be and still be recovered. Raising it makes Recovery easier for everyone.
   */
  readonly looseBallReach: number;
  /**
   * Linear and angular damping (per second) on the ball once it has landed, standing in for rolling
   * resistance and the bounce of a pointed ball. Raising it stops a Loose Ball sooner and closer to
   * where it landed.
   */
  readonly looseBallRollDamping: number;
  /**
   * Players on the Kicking Team, kicker included: the kicker plus this many minus one Defenders on
   * Lanes (a team of one is a single Defender on a Lane). 0 leaves the Kicking Team out entirely.
   */
  readonly kickingTeamSize: number;
  /** Distance between neighbouring Lanes across the kick line, in yards. Raise it to spread the coverage wider. */
  readonly laneSpacingYards: number;
  /**
   * Within this distance of his target (yards) a Defender pursues it fully; further away his aim
   * blends from his Lane toward it with weight (this distance / his distance)^2, so far away he
   * barely leaves his Lane. Raise it to make the coverage collapse sooner.
   */
  readonly convergeDistanceYards: number;
  /**
   * The kicker heads for a spot this many yards behind the target (toward his own goal), so he
   * trails the play as a safety net; within `convergeDistanceYards` he pursues like everyone.
   * Raise it to keep him deeper. Keep it below `convergeDistanceYards`, or he never engages.
   */
  readonly kickerTrailYards: number;
  /** The default Team Profile the Kicking Team's Ratings are drawn from. */
  readonly kickingTeamProfile: TeamProfile;
  /** Blockers on the Return Team, filling the front row first. 0 leaves them out entirely. */
  readonly blockerCount: number;
  /** Blockers in the front row; the rest make up the back row. */
  readonly blockerFrontRowSize: number;
  /** Yard lines (from the Returner's own goal) the front and back rows line up on. */
  readonly blockerFrontRowYardLine: number;
  readonly blockerBackRowYardLine: number;
  /** Distance between neighbouring Blockers in a row, in yards. Raise it to spread the rows wider. */
  readonly blockerSpacingYards: number;
  /** How far each Blocker drops back toward his own goal on the kick, in yards. */
  readonly blockerDropBackYards: number;
  /** A Blocker's top speed in m/s, before his speed Rating scales it. Raise it to get Blockers set and engaged sooner. */
  readonly blockerSpeed: number;
  /**
   * A Blocker leaves his spot to take on a Defender nobody is blocking once one comes within this
   * many yards. Raise it to make Blockers go after Defenders earlier and further from the Returner.
   */
  readonly blockerEngageYards: number;
  /**
   * How far ahead of the Returner, in yards, a Blocker with nobody in range runs once the Returner
   * has the ball, toward the Defender threatening his path (a Lead Block). Raise it to meet
   * Defenders further from the Returner, at the cost of leaving him a longer gap to close.
   */
  readonly blockerLeadYards: number;
  /** How long a Hold keeps a Blocker and his Defender locked, in seconds. Raise it to keep Defenders out of the chase longer. */
  readonly blockHoldSeconds: number;
  /**
   * Chance (0 to 1) that a Block between equally strong players is a Shed; a Hold is whatever
   * Shed and Pancake leave. Raise it to let more Defenders break free.
   */
  readonly blockShedOdds: number;
  /** Chance (0 to 1) that a Block between equally strong players is a Pancake. Raise it for more Pancakes. */
  readonly blockPancakeOdds: number;
  /**
   * How strongly the strength Ratings shift a Block's odds: the Shed odds are multiplied by
   * (Defender strength / Blocker strength) to this power, the Pancake odds by its inverse. 0 ignores
   * the Ratings; raise it to make matchups matter more.
   */
  readonly blockStrengthWeight: number;
  /** How long a Shed Defender struggles in the Block before he breaks free, in seconds. Raise it to slow Sheds down. */
  readonly blockShedSeconds: number;
  /**
   * How long a Shed Blocker stands before he can Block anyone again, in seconds; then he picks a
   * new target. Kept in early as room for a stumble-and-recover animation to fill later. Raise it
   * to keep Shed Blockers out of the play longer.
   */
  readonly blockerShedRecoverySeconds: number;
  /**
   * How long a Blocker stands after a Hold ends before he can Block anyone again, in seconds, so he
   * lets his Defender go rather than locking straight back on. Also room for a disengage animation.
   * Raise it to give released Defenders more of a head start.
   */
  readonly blockerHoldRecoverySeconds: number;
  /**
   * How hard a Pancake hits the Defender, in m/s along the Block (from Blocker to Defender): his
   * ragdoll is pushed and toppled as by a Tackle this strong. Raise it to throw him further.
   */
  readonly pancakeHitSpeed: number;
  /** The default Team Profile the Blockers' Ratings are drawn from. */
  readonly returnTeamProfile: TeamProfile;
}

export const DEFAULT_TUNING: Tuning = {
  returnerRatings: { speed: 1, strength: 1 },
  runSpeed: 6.5,
  sprintSpeed: 9.5,
  backpedalSpeed: 3,
  strafeSpeed: 5,
  jukeDistance: 1.8,
  jukeSeconds: 0.2,
  jukeCooldownSeconds: 1,
  truckSeconds: 0.4,
  truckSpeedFactor: 0.85,
  truckCooldownSeconds: 1,
  truckBaseOdds: 0.5,
  truckPowerWeight: 2,
  truckStumbleSeconds: 0.3,
  truckStumbleSpeedFactor: 0.5,
  maxStepHeight: 0.3,
  maxSlopeDegrees: 40,
  kickDelaySeconds: 1.5,
  kickDistanceYards: { min: 55, max: 70 },
  kickHangTimeSeconds: { min: 3.8, max: 4.6 },
  kickLateralSpreadYards: 10,
  recorderSeconds: 6,
  catchZone: { radius: 0.6, forward: 0.4, up: 0.35 },
  preCatchZoneRadius: 3,
  catchScoreThreshold: 0.7,
  catchScoreWeights: { relativeSpeed: 0.35, contactAngle: 0.35, approach: 0.3 },
  catchRelativeSpeed: { min: 30, max: 38 },
  catchMaxContactAngleDegrees: 90,
  defenderSpeedBelowSprint: 2,
  defenderTurnRateDegreesPerSecond: 240,
  defenderMaxLeadSeconds: 0.75,
  tackleThreshold: 4,
  bigHitThreshold: 12,
  hitPowerStrengthWeight: 0.7,
  hitPowerSpeedWeight: 0.3,
  bumpPushDistance: 0.6,
  bumpPushSeconds: 0.15,
  defenderBumpRecoverySeconds: 0.6,
  tackleMomentumTransfer: 0.5,
  tackleTopple: 0.3,
  looseBallSeconds: 3,
  looseBallReach: 0.5,
  looseBallRollDamping: 1,
  kickingTeamSize: 11,
  laneSpacingYards: 5,
  convergeDistanceYards: 10,
  kickerTrailYards: 10,
  kickingTeamProfile: { speed: { mean: 0.925, spread: 0.05 }, strength: { mean: 1, spread: 0.15 } },
  blockerCount: 10,
  blockerFrontRowSize: 6,
  blockerFrontRowYardLine: 45,
  blockerBackRowYardLine: 30,
  blockerSpacingYards: 8,
  blockerDropBackYards: 15,
  blockerSpeed: 7,
  blockerEngageYards: 12,
  blockerLeadYards: 5,
  blockHoldSeconds: 2.5,
  blockShedOdds: 0.25,
  blockPancakeOdds: 0.05,
  blockStrengthWeight: 2,
  blockShedSeconds: 0.6,
  blockerShedRecoverySeconds: 1.5,
  blockerHoldRecoverySeconds: 1,
  pancakeHitSpeed: 6,
  returnTeamProfile: { speed: { mean: 1, spread: 0.05 }, strength: { mean: 1, spread: 0.15 } },
};
