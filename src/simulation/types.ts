/** Read-only vector as exposed by the simulation. World units are metres; +z is downfield. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Quat {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

export type JukeRequest = 'left' | 'right' | 'none';

/**
 * What the player wants the Returner to do for one fixed step, in the Returner's world terms.
 * - heading: desired facing as a yaw in radians; 0 faces downfield (+z), positive turns toward +x.
 * - move: 1 runs forward along the heading, 0 stops, negative backpedals (clamped to [-1, 1]).
 * - strafe: sideways movement relative to the heading, -1 (the Returner's left) to 1 (right);
 *   optional, 0 when absent (clamped to [-1, 1]). Sprint does not speed it up.
 * - sprint: unlimited sprint while held and moving forward.
 * - juke: requested Juke this step; ignored while the previous Juke is cooling down.
 * - truck: requested Truck this step; optional, false when absent. Only the ball carrier Trucks;
 *   ignored during a Truck and its cooldown, so holding it never extends the window.
 */
export interface ControlIntent {
  readonly heading: number;
  readonly move: number;
  readonly strafe?: number;
  readonly sprint: boolean;
  readonly juke: JukeRequest;
  readonly truck?: boolean;
}

export const IDLE_INTENT: ControlIntent = { heading: 0, move: 0, strafe: 0, sprint: false, juke: 'none' };

/**
 * 'loose-ball' follows a Muff: the ball is live on the field (see WorldSnapshot.ball) until the
 * Returner recovers it (back to 'carrying'), a Defender recovers it, or `tuning.looseBallSeconds`
 * runs out (both 'ended').
 */
export type ReturnPhase = 'waiting-for-kick' | 'ball-in-flight' | 'loose-ball' | 'carrying' | 'ended';

/** Stable identifier of a moving body; persists for the life of a Return. */
export type BodyId = string;

export interface BodySnapshot {
  readonly id: BodyId;
  readonly position: Vec3;
  readonly rotation: Quat;
}

/**
 * One physics step's capture of every moving body, as held by the snapshot recorder (ADR 0002).
 * The set of bodies can differ between frames (for example, ragdoll parts appear after a Tackle),
 * so match bodies across frames by ID, not by index.
 */
export interface RecordedFrame {
  /** The step this frame was captured after (matches WorldSnapshot.step). */
  readonly step: number;
  /** Simulation time at capture, in seconds since the simulation was created. */
  readonly time: number;
  readonly bodies: readonly BodySnapshot[];
  /** The Returner's progress through a Truck window at capture (see WorldSnapshot.truckProgress). */
  readonly truckProgress: number;
}

/**
 * on-tee before the kick, in-flight once kicked, landed once it first touches the ground, held
 * once the Returner has caught it (it then moves with the Returner's hands).
 */
export type BallState = 'on-tee' | 'in-flight' | 'landed' | 'held';

export interface BallSnapshot {
  readonly state: BallState;
  readonly position: Vec3;
  /** Linear velocity in metres per second. */
  readonly velocity: Vec3;
}

export interface WorldSnapshot {
  /** Number of fixed steps advanced since the simulation was created. */
  readonly step: number;
  readonly phase: ReturnPhase;
  /**
   * Every moving body by stable ID: the Returner ('returner'), the ball ('ball') and the Kicking
   * Team: the Defenders on Lanes ('defender-1' and up, left to right across the field) and the
   * kicker ('kicker'), and the Blockers ('blocker-1' and up: the front row left to right, then the
   * back row). From a Tackle until the next Return starts, the Returner and the tackler are
   * also ragdolls (ADR 0003), as is each Pancaked or trucked Defender from his Pancake or Truck; the parts appear as
   * '<character>/<part>': head, torso, pelvis,
   * upper-arm-left/right, lower-arm-left/right, hand-left/right, upper-leg-left/right,
   * lower-leg-left/right and foot-left/right. Meanwhile the character's own body stays listed,
   * frozen where he went limp (its capsule no longer moves or collides): an anchor for the
   * camera, not the character's pose. The parts start from a standing pose, not the animated one.
   */
  readonly bodies: readonly BodySnapshot[];
  readonly ball: BallSnapshot;
  /**
   * How far the Returner's arms reach for the ball, from 0 to 1: 0 unless the kick is in flight
   * inside the pre-catch zone (`tuning.preCatchZoneRadius` around the capsule centre); it rises
   * linearly from 0 at the zone's edge to 1 once the ball is within the catch zone's reach. Visual
   * only: the renderer blends arm IK toward the ball by it.
   */
  readonly armReach: number;
  /** Predicted spot (on the ground) where the kick will come down; null before the kick. */
  readonly landingMarker: Vec3 | null;
  /**
   * The Possession Spot: where the Returner stood on the field (y = 0) when they gained possession,
   * by a clean catch or a Recovery; Return Yards are measured from here. Null until then.
   */
  readonly possessionSpot: Vec3 | null;
  /** How the Return ended; null until the phase is 'ended'. */
  readonly result: ReturnResult | null;
  /**
   * The best Return: the highest Return Yards of any finished Return so far, including Returns
   * from earlier sessions (read from the BestReturnStore at creation). Null until any Return has
   * ever finished. Every finished Return counts, so a Muff's 0 is the best while nothing beats it.
   */
  readonly bestReturn: number | null;
  /** The Blocks in progress, each a Blocker and the Defender he has locked up. */
  readonly blocks: readonly BlockSnapshot[];
  /**
   * The Returner's Truck: 'trucking' during the window, 'cooling-down' after it until another
   * Truck is accepted, otherwise 'ready' (a request still needs the Returner to be carrying).
   */
  readonly truck: 'ready' | 'trucking' | 'cooling-down';
  /**
   * How far through the Truck window the Returner is: rising from 1/N after its first of N steps
   * to 1 after its last, 0 outside it (and 0 at once when a winning Truck ends it early). Visual
   * only: the renderer dips his shoulder by it.
   */
  readonly truckProgress: number;
}

/**
 * How a Block ends, decided as it starts by a seeded contest of the players' strength Ratings.
 * 'hold': the pair stays locked for `tuning.blockHoldSeconds`, the Defender out of the chase, then
 * he resumes pursuit. 'shed': the Defender struggles for `tuning.blockShedSeconds`, then breaks free
 * and resumes pursuit. 'pancake': the Defender is knocked flat at once, a ragdoll out of the Return.
 */
export type BlockOutcome = 'hold' | 'shed' | 'pancake';

export interface BlockSnapshot {
  readonly blocker: BodyId;
  readonly defender: BodyId;
  readonly outcome: BlockOutcome;
}

/**
 * Why a Return ended. 'muff' (a Loose Ball nobody recovered in time) and 'turnover' (a Loose Ball
 * recovered by a Defender) score zero. Every other reason ends the Return at an end spot after the Returner gained
 * possession, scored from the Possession Spot with the general Return Yards rule (there are no
 * touchbacks; a catch in the own end zone is returned like any other, and its Return Yards can be
 * negative):
 * - 'out-of-bounds': the Returner's capsule centre crossed a sideline while carrying; the end spot
 *   is the crossing point on the sideline.
 * - 'touchdown': the Returner's capsule centre reached the opponent goal line while carrying (and
 *   did not go out of bounds that step); the end spot is on the goal line, so Return Yards are
 *   measured to the goal line.
 * - 'tackle': a Defender's contact with the ball carrier was strong enough to be a Tackle; the end
 *   spot is the Tackle spot (see TackleEvent).
 */
export type ReturnEndReason = 'muff' | 'turnover' | 'out-of-bounds' | 'touchback' | 'safety' | 'touchdown' | 'tackle';

export interface ReturnResult {
  readonly reason: ReturnEndReason;
  /** Whole-number Return Yards (any end after a Muff without a Recovery scores 0; can be negative). */
  readonly returnYards: number;
  /** Where the Return ended, or null for a Muff or a Turnover; a Loose Ball out of bounds ends where it crossed. */
  readonly endSpot: Vec3 | null;
  /** Whether the Return ended in a Big Hit (see BigHitEvent). */
  readonly bigHit: boolean;
}

/** The kick has left the tee; the ball is in flight. */
export interface KickLaunchedEvent {
  readonly type: 'kick-launched';
}

/** The Returner started a Juke (a request during the cooldown produces no event). */
export interface JukedEvent {
  readonly type: 'juked';
  readonly direction: 'left' | 'right';
}

/** The Returner caught the ball cleanly and now carries it; the phase is now 'carrying'. */
export interface CaughtEvent {
  readonly type: 'caught';
  /** The Possession Spot (see WorldSnapshot.possessionSpot). */
  readonly spot: Vec3;
}

/**
 * A failed catch: the kick touched the ground before the Returner caught it, or it reached the
 * Returner's hands with a Catch Score below the threshold. The phase is now 'loose-ball'.
 */
export interface MuffEvent {
  readonly type: 'muff';
  readonly cause: 'landed-untouched' | 'bad-catch';
}

/**
 * Someone gained possession of the Loose Ball. A Returner Recovery sets the Possession Spot and
 * the Return goes on ('carrying'); a Defender Recovery is a Turnover, followed by 'return-ended'.
 */
export interface RecoveryEvent {
  readonly type: 'recovery';
  /** The recovering character's body ID ('returner' or a Defender's). */
  readonly character: BodyId;
  /** Where the recovering character stood on the field (y = 0). */
  readonly spot: Vec3;
}

/**
 * Contact strength, shared by Bump and Tackle: the speed (m/s) at which the Defender and the
 * Returner were closing along the line between their capsule centres in the step their capsules
 * first touched. Compared with `tuning.tackleThreshold`.
 */
interface DefenderContact {
  readonly contactSpeed: number;
}

/**
 * Defender contact too weak to be a Tackle, or any contact while the Returner does not have
 * the ball (only the ball carrier can be tackled). The Returner is shoved away from the Defender and the Return goes on;
 * the Defender stands briefly to recover, then pursues again.
 */
export interface BumpEvent extends DefenderContact {
  readonly type: 'bump';
}

/** Defender contact with the ball carrier strong enough to end the Return. Followed by 'return-ended'. */
export interface TackleEvent extends DefenderContact {
  readonly type: 'tackle';
  /** Where the Returner stood on the field (y = 0) at the contact: the Return's end spot. */
  readonly spot: Vec3;
}

/**
 * A Tackle at or above `tuning.bigHitThreshold`: emitted right after its 'tackle' event, with the
 * same contact speed and spot. The shell replays it automatically once the Return has ended.
 */
export interface BigHitEvent extends DefenderContact {
  readonly type: 'big-hit';
  readonly spot: Vec3;
}

/**
 * A Blocker touched a Defender nobody had Blocked yet this Return and locked him up: a Block,
 * whose outcome is decided as it starts.
 */
export interface BlockEvent extends BlockSnapshot {
  readonly type: 'block';
}

/** A Shed Defender broke free of his Block and resumes pursuit. */
export interface ShedEvent {
  readonly type: 'shed';
  readonly blocker: BodyId;
  readonly defender: BodyId;
}

/**
 * A Pancake: right after its 'block' event, the Defender goes limp as a proxy ragdoll (ADR 0003),
 * his parts in the snapshot as '<defender>/<part>' until the next Return starts. He is out of the
 * Return: no pursuit, contact or Recovery. A Pancake is never a Big Hit.
 */
export interface PancakeEvent {
  readonly type: 'pancake';
  readonly blocker: BodyId;
  readonly defender: BodyId;
}

/**
 * A Defender first touched the ball carrier during a Truck window, and the Truck contest decided
 * it: contact of Big Hit strength always beats the Truck, contact below Tackle strength always
 * loses to it, anything between is seeded odds weighted by Truck power over hit power. 'won': the
 * Defender goes limp as a proxy ragdoll (ADR 0003), out of the Return like a Pancaked Defender,
 * and the Returner stumbles for `tuning.truckStumbleSeconds`. 'lost': followed by a 'tackle'.
 */
export interface TruckEvent extends DefenderContact {
  readonly type: 'truck';
  readonly defender: BodyId;
  readonly outcome: 'won' | 'lost';
}

/** The Return is over; the phase is now 'ended' until the next Return is started. */
export interface ReturnEndedEvent extends ReturnResult {
  readonly type: 'return-ended';
}

/** Ordered domain events emitted by a step. */
export type SimulationEvent =
  | KickLaunchedEvent
  | JukedEvent
  | CaughtEvent
  | MuffEvent
  | RecoveryEvent
  | BumpEvent
  | TackleEvent
  | BigHitEvent
  | BlockEvent
  | ShedEvent
  | PancakeEvent
  | TruckEvent
  | ReturnEndedEvent;

/** Port for persisting the best Return across sessions. */
export interface BestReturnStore {
  load(): number | null;
  save(returnYards: number): void;
}

/**
 * A static box of extra ground geometry placed on the field. The v1 field is flat; terrain
 * describes steps, ramps and walls (for example, to exercise the character controller).
 * `pitch` tilts the box about the x axis in radians; a negative pitch rises toward downfield.
 */
export interface TerrainBlock {
  readonly center: Vec3;
  readonly halfExtents: Vec3;
  readonly pitch?: number;
}
