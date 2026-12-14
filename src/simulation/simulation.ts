import RAPIER from '@dimforge/rapier3d-compat';
import { BALL_RADIUS, createBall } from './ball';
import { carryPose, catchScore, catchZoneCentre, sweptIntoSphere } from './catching';
import { FIELD, YARD, yardLineZ } from './field';
import { createBlocker, type Blocker, type BlockerSetup } from './blocker';
import { createDefender, type Defender, type DefenderSetup, type PursuitTarget } from './defender';
import { drawKick, launchVelocity, predictLanding } from './kick';
import { snapshotBody, type MovingBody } from './moving-body';
import { RAGDOLL_GROUPS } from './collision-groups';
import { createRagdoll, type Ragdoll } from './ragdoll';
import { between, createRandom } from './random';
import { createSnapshotRecorder } from './recorder';
import { CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS, createReturner } from './returner';
import { returnYards } from './scoring';
import { DEFAULT_TUNING, withDifficulty, type Difficulty, type Ratings, type RatingSpread, type TeamProfile, type Tuning } from './tuning';
import type {
  BestReturnStore,
  BlockOutcome,
  ControlIntent,
  MuffEvent,
  RecordedFrame,
  ReturnEndReason,
  ReturnPhase,
  ReturnResult,
  SimulationEvent,
  TerrainBlock,
  Vec3,
  WorldSnapshot,
} from './types';

/** Length of one fixed physics step (60 Hz). */
export const STEP_SECONDS = 1 / 60;

const GRAVITY = -9.81;
/** The kicking team's 35-yard line, measured from the Returner's own goal line. */
const KICK_LINE_Z = yardLineZ(100 - 35);
/** The kicker lines up this far behind the tee (toward his own goal), for his run-up. */
const KICKER_START_Z = KICK_LINE_Z + 5 * YARD;
/** Mixed into the seed for the Ratings' own random streams, so a seed's kick sequence is unchanged. */
const RATINGS_STREAM = 0x5bd1e995;
const BLOCKER_RATINGS_STREAM = 0x27d4eb2f;
/** Mixed into the seed for the Block contests' own stream, so Blocks never shift the kick sequence. */
const BLOCK_CONTEST_STREAM = 0x165667b1;
/** Likewise for the Truck contests. */
const TRUCK_CONTEST_STREAM = 0x3c6ef372;
/**
 * Gap between two capsules' surfaces, in metres, at which the characters count as touching. It
 * must exceed the controllers' offset (0.02), where solid capsules come to rest against each other.
 */
const TOUCH_DISTANCE = 0.1;
/** Where a tackled Returner clutches the ball: in front of the ragdoll's torso, in its frame. */
const BALL_ON_CHEST = { x: 0, y: 0.05, z: 0.22 };

export interface SimulationOptions {
  /** Seeds the kick sequence. */
  readonly seed: number;
  /** Persists the best Return. */
  readonly storage: BestReturnStore;
  /** Overrides for the default tuning configuration. */
  readonly tuning?: Partial<Tuning>;
  /** How good the Kicking Team is, applied on top of the tuning; Hall of Fame (the tuning as is) when absent. */
  readonly difficulty?: Difficulty;
  /** Optional static geometry on top of the flat field. */
  readonly terrain?: readonly TerrainBlock[];
}

/**
 * The headless simulation core: all game rules and physics, with no Three.js, DOM or input
 * dependency. It is the project's single test seam.
 */
export interface Simulation {
  /** Advances exactly one fixed 60 Hz step and returns the domain events it produced, in order. */
  step(intent: ControlIntent): readonly SimulationEvent[];
  /** Read-only view of the world after the most recent step. */
  snapshot(): WorldSnapshot;
  /**
   * Starts the next Return (usually once the current one has ended): puts the Returner, the Kicking Team and the
   * ball back at their starting spots, clears the Possession Spot and result, and returns to
   * 'waiting-for-kick'. The kick launches after the usual delay and is the next one in the seeded
   * sequence. Every ragdoll (a Tackle's, the Pancakes' and the Trucks') is removed and each limp character gets
   * his capsule back. The snapshot recorder keeps rolling across Returns.
   */
  startNextReturn(): void;
  /**
   * The snapshot recorder's buffer: one frame per step for roughly the last
   * `tuning.recorderSeconds`, oldest first. Reading it never affects the simulation. Frames are
   * reused as the buffer wraps, so copy anything you need to keep across later steps.
   */
  recording(): readonly RecordedFrame[];
}

let rapierReady: Promise<void> | undefined;

export async function createSimulation(options: SimulationOptions): Promise<Simulation> {
  rapierReady ??= RAPIER.init();
  await rapierReady;

  const tuning = withDifficulty({ ...DEFAULT_TUNING, ...options.tuning }, options.difficulty ?? 'hall-of-fame');
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  // Twice Rapier's default, so the ragdolls' joints hold their limits when the bodies pile up.
  world.numSolverIterations = 8;

  createGround(world, options.terrain ?? []);
  const returner = createReturner(RAPIER, world, tuning);
  const tee = { x: 0, y: BALL_RADIUS, z: KICK_LINE_Z };
  const ball = createBall(RAPIER, world, tee, tuning.looseBallRollDamping);
  const defenders = lineUp(tuning, options.seed).map((setup) => createDefender(RAPIER, world, tuning, setup));
  const blockers = formation(tuning, options.seed).map((setup) => createBlocker(RAPIER, world, tuning, setup));
  const random = createRandom(options.seed);
  const blockContest = createRandom(options.seed ^ BLOCK_CONTEST_STREAM);
  const truckContest = createRandom(options.seed ^ TRUCK_CONTEST_STREAM);
  // Every moving body, by stable ID. Ragdoll parts join this list on a Tackle and leave it when
  // the next Return starts.
  const movingBodies: MovingBody[] = [
    returner.movingBody,
    ball.movingBody,
    ...defenders.map((d) => d.movingBody),
    ...blockers.map((b) => b.movingBody),
  ];
  const recorder = createSnapshotRecorder(
    Math.max(1, Math.round(tuning.recorderSeconds / STEP_SECONDS)),
  );

  // The kick launches automatically a fixed delay after the Return starts, so the player has a
  // moment to get set. Step counts (not accumulated seconds) keep the timing exact.
  const kickDelaySteps = Math.round(tuning.kickDelaySeconds / STEP_SECONDS);

  let stepCount = 0;
  // The step count when the current Return started.
  let returnStartStep = 0;
  let phase: ReturnPhase = 'waiting-for-kick';
  let landingMarker: Vec3 | null = null;
  let possessionSpot: Vec3 | null = null;
  // Steps left before a Loose Ball nobody has recovered ends the Return as a Muff.
  let looseBallStepsLeft = 0;
  let result: ReturnResult | null = null;
  // The highest Return Yards of any finished Return so far, across sessions; null if none.
  let bestReturn: number | null = options.storage.load();
  const collisionEvents = new RAPIER.EventQueue(true);

  /**
   * Ends the Return at `endSpot` (Tackle spot, sideline or goal line crossing), or null for a Muff
   * or a Turnover. Scored from the Possession Spot; without one (a Loose Ball ending) it scores zero.
   */
  function endReturn(reason: ReturnEndReason, endSpot: Vec3 | null, events: SimulationEvent[], bigHit = false) {
    phase = 'ended';
    const yards = endSpot && possessionSpot ? returnYards(possessionSpot, endSpot) : 0;
    result = { reason, returnYards: yards, endSpot, bigHit };
    // Every finished Return competes for the best, a Muff's 0 included; the store is written
    // only when the best actually changes.
    if (bestReturn === null || yards > bestReturn) {
      bestReturn = yards;
      options.storage.save(yards);
    }
    events.push({ type: 'return-ended', ...result });
  }

  // The Defenders whose capsules touched the Returner's after the previous step: a contact happens
  // on first touch only.
  const touching = new Set<Defender>();

  // The tackler and the Returner's ragdoll after a Tackle, until the next Return starts.
  let ragdolls: { returner: Ragdoll; tackler: Defender } | null = null;
  // Every limp character's capsule and ragdoll (Tackle, Pancakes and Trucks), until the next Return starts.
  const limp: { capsule: RAPIER.RigidBody; ragdoll: Ragdoll }[] = [];
  // The Pancaked and trucked Defenders: out of the Return.
  const knockedDown = new Set<Defender>();
  const down = (defender: Defender) => defender === ragdolls?.tackler || knockedDown.has(defender);

  /**
   * A character goes limp (ADR 0003): his capsule is disabled where it stands (it stays in the
   * snapshot, frozen, as the character's anchor) and a ragdoll takes over, starting from the core's
   * standing pose at the capsule, moving with the capsule's velocity plus `push` along `normal`
   * and toppling along it by `topple`.
   */
  function goLimp(character: { movingBody: MovingBody; velocity(): Vec3 }, groups: number, normal: { x: number; z: number }, push: number, topple: number): Ragdoll {
    const { id, body: capsule } = character.movingBody;
    const velocity = character.velocity();
    const at = capsule.translation();
    const q = capsule.rotation();
    capsule.setEnabled(false);
    const ragdoll = createRagdoll(RAPIER, world, {
      character: id,
      feet: { x: at.x, y: at.y - (CHARACTER_HALF_HEIGHT + CHARACTER_RADIUS), z: at.z },
      heading: 2 * Math.atan2(q.y, q.w),
      velocity: { x: velocity.x + normal.x * push, y: velocity.y, z: velocity.z + normal.z * push },
      topple: { x: normal.x * topple, y: 0, z: normal.z * topple },
      collisionGroups: groups,
    });
    movingBodies.push(...ragdoll.movingBodies);
    limp.push({ capsule, ragdoll });
    return ragdoll;
  }

  /**
   * On a Tackle the Returner and the tackler go limp, hit along `normal` (from the Defender toward
   * the Returner); every other Defender just stands.
   */
  function tackleLimp(defender: Defender, normal: { x: number; z: number }, contactSpeed: number) {
    const transfer = contactSpeed * tuning.tackleMomentumTransfer;
    const topple = contactSpeed * tuning.tackleTopple;
    ragdolls = { returner: goLimp(returner, RAGDOLL_GROUPS.returner, normal, transfer, topple), tackler: defender };
    goLimp(defender, RAGDOLL_GROUPS.defender, normal, -transfer, topple);
  }

  /** Removes every ragdoll and gives the characters their capsules back. */
  function standUp() {
    const parts = new Set(limp.flatMap(({ ragdoll }) => ragdoll.movingBodies));
    for (let i = movingBodies.length - 1; i >= 0; i--) {
      if (parts.has(movingBodies[i]!)) movingBodies.splice(i, 1);
    }
    for (const { capsule, ragdoll } of limp) {
      ragdoll.remove();
      capsule.setEnabled(true);
    }
    limp.length = 0;
    ragdolls = null;
    knockedDown.clear();
  }

  /**
   * One Defender's contact with the Returner (ADR 0005). The characters are solid: their controllers block each
   * other, so the capsules stop just apart and never overlap. Contact happens when the capsules
   * first come within TOUCH_DISTANCE of each other. Rapier reports no contact impulse between
   * kinematic capsules, so the strength is their closing speed along the line between their
   * centres (impulse per unit mass), from `vr` and `vd`, the velocities they closed in at before
   * this step's moves, times the Defender's hit power. The ball carrier is tackled at or above the
   * threshold; anything weaker, and any contact while the Returner does not have the ball (before
   * the catch or during a Loose Ball), is a Bump. A Defender recovering from a Bump makes no
   * contact. One still touching the ball carrier once his recovery ends wraps him up: a Tackle at
   * the current contact strength, so a gentle Bump that stays pressed ends the Return instead of wedging the Returner for good.
   * A ball carrier's first touch during a Truck window goes to the Truck contest first: a win
   * knocks the Defender down instead; a loss is a Tackle as usual.
   */
  function resolveContact(defender: Defender, vr: Vec3, vd: Vec3, events: SimulationEvent[]) {
    const r = returner.position();
    const d = defender.position();
    const apart = { x: r.x - d.x, z: r.z - d.z };
    const distance = Math.hypot(apart.x, apart.z);
    const nowTouching = touchingEachOther(r, d);
    const firstTouch = nowTouching && !touching.has(defender);
    if (nowTouching) touching.add(defender);
    else touching.delete(defender);
    // A held Defender is out of the chase: still solid, but his contact counts for nothing.
    if (!nowTouching || defender.recovering() || held(defender) || knockedDown.has(defender)) return;
    const wrapUp = !firstTouch;
    if (wrapUp && phase !== 'carrying') return;
    // Straight down the line between centres; if they coincide, push the Returner upfield.
    const normal = distance > 1e-6 ? { x: apart.x / distance, z: apart.z / distance } : { x: 0, z: -1 };
    const contactSpeed = Math.max(0, (vd.x - vr.x) * normal.x + (vd.z - vr.z) * normal.z) * defender.hitPower;
    if (phase === 'carrying' && firstTouch && returner.trucking()) {
      const won = truckWins(defender, contactSpeed);
      events.push({ type: 'truck', contactSpeed, defender: defender.movingBody.id, outcome: won ? 'won' : 'lost' });
      if (won) {
        knockDown(defender, { x: -normal.x, z: -normal.z }, contactSpeed);
        returner.stumble(STEP_SECONDS);
        return;
      }
    }
    if (phase === 'carrying' && (wrapUp || contactSpeed >= tuning.tackleThreshold)) {
      const spot = { x: r.x, y: 0, z: r.z };
      events.push({ type: 'tackle', contactSpeed, spot });
      const bigHit = contactSpeed >= tuning.bigHitThreshold;
      if (bigHit) events.push({ type: 'big-hit', contactSpeed, spot });
      endReturn('tackle', spot, events, bigHit);
      tackleLimp(defender, normal, contactSpeed);
    } else {
      events.push({ type: 'bump', contactSpeed });
      returner.shove(normal, STEP_SECONDS);
      defender.recoverFromBump(STEP_SECONDS);
    }
  }

  // The Blocks in progress. A Defender whose Block has ended can be Blocked again by anyone free.
  const blocks: { blocker: Blocker; defender: Defender; outcome: BlockOutcome; stepsLeft: number }[] = [];
  // The first step each Blocker whose Block has ended (Shed or Hold) can Block again.
  const recoveredAt = new Map<Blocker, number>();
  const held = (defender: Defender) => blocks.some((b) => b.defender === defender);
  const blocking = (blocker: Blocker) => (recoveredAt.get(blocker) ?? 0) > stepCount || blocks.some((b) => b.blocker === blocker);
  const blockable = (defender: Defender) => !held(defender) && !down(defender);

  /**
   * Who each free Blocker goes after this step: pairing free Blockers with Defenders nobody is
   * Blocking, within `tuning.blockerEngageYards`, closest pair first, so each Blocker takes the
   * nearest Defender left and no Defender is taken twice. A Blocker with nobody in range sets up.
   */
  function assignments(): Map<Blocker, Defender> {
    const reach = tuning.blockerEngageYards * YARD;
    const pairs: { blocker: Blocker; defender: Defender; distance: number }[] = [];
    for (const blocker of blockers) {
      if (blocking(blocker)) continue;
      const b = blocker.position();
      for (const defender of defenders) {
        if (!blockable(defender)) continue;
        const d = defender.position();
        const distance = Math.hypot(d.x - b.x, d.z - b.z);
        if (distance <= reach) pairs.push({ blocker, defender, distance });
      }
    }
    pairs.sort((a, b) => a.distance - b.distance);
    const assigned = new Map<Blocker, Defender>();
    const taken = new Set<Defender>();
    for (const { blocker, defender } of pairs) {
      if (assigned.has(blocker) || taken.has(defender)) continue;
      assigned.set(blocker, defender);
      taken.add(defender);
    }
    return assigned;
  }

  /**
   * Lead Blocks: where each Blocker left free by `assigned` runs once the Returner has the ball.
   * The Defenders nobody is Blocking or going after are taken nearest the spot
   * `tuning.blockerLeadYards` ahead of the Returner first, each by the nearest free Blocker, who
   * runs that far from the Returner toward him (or right at him once he is closer), so the
   * Defender runs into him. A Blocker left over leads toward his own side of the field rather than
   * straight ahead, so the convoy fans out in front of the Returner instead of piling up in his path.
   */
  function leadSpots(assigned: Map<Blocker, Defender>): Map<Blocker, { x: number; z: number }> {
    const r = returner.position();
    const lead = tuning.blockerLeadYards * YARD;
    const toward = (p: { x: number; z: number }) => {
      const reach = Math.min(1, lead / Math.hypot(p.x - r.x, p.z - r.z));
      return { x: r.x + (p.x - r.x) * reach, z: r.z + (p.z - r.z) * reach };
    };
    const free = blockers.filter((b) => !blocking(b) && !assigned.has(b));
    const taken = new Set(assigned.values());
    const threats = defenders
      .filter((d) => blockable(d) && !taken.has(d))
      .map((d) => {
        const p = d.position();
        return { p, distance: Math.hypot(p.x - r.x, p.z - r.z - lead) };
      })
      .sort((a, b) => a.distance - b.distance);
    const spots = new Map<Blocker, { x: number; z: number }>();
    for (const { p } of threats.slice(0, free.length)) {
      let nearest = 0;
      let best = Infinity;
      free.forEach((b, i) => {
        const at = b.position();
        const distance = Math.hypot(p.x - at.x, p.z - at.z);
        if (distance < best) [nearest, best] = [i, distance];
      });
      spots.set(free.splice(nearest, 1)[0]!, toward(p));
    }
    for (const blocker of free) spots.set(blocker, toward({ x: blocker.position().x, z: r.z + lead }));
    return spots;
  }

  /**
   * The seeded contest that decides a Block as it starts: the base odds, with the Shed odds scaled
   * up and the Pancake odds down the stronger the Defender is than his Blocker.
   */
  function contest(blocker: Blocker, defender: Defender): BlockOutcome {
    const edge = (defender.ratings.strength / blocker.ratings.strength) ** tuning.blockStrengthWeight;
    const pancake = tuning.blockPancakeOdds / edge;
    const roll = blockContest();
    if (roll < pancake) return 'pancake';
    return roll < pancake + tuning.blockShedOdds * edge ? 'shed' : 'hold';
  }

  /**
   * Ends the Blocks that have run their time (a Shed Defender breaks free; either way the Blocker
   * starts his recovery), then starts a Block for each free Blocker touching a Defender nobody is Blocking.
   */
  function resolveBlocks(events: SimulationEvent[]) {
    for (let i = blocks.length - 1; i >= 0; i--) {
      const block = blocks[i]!;
      if (--block.stepsLeft > 0) continue;
      blocks.splice(i, 1);
      const shed = block.outcome === 'shed';
      if (shed) events.push({ type: 'shed', blocker: block.blocker.movingBody.id, defender: block.defender.movingBody.id });
      // Without it he would lock straight back onto the Defender still touching him.
      const recovery = shed ? tuning.blockerShedRecoverySeconds : tuning.blockerHoldRecoverySeconds;
      recoveredAt.set(block.blocker, stepCount + Math.round(recovery / STEP_SECONDS));
    }
    for (const blocker of blockers) {
      if (blocking(blocker)) continue;
      const defender = defenders.find((d) => blockable(d) && touchingEachOther(blocker.position(), d.position()));
      if (!defender) continue;
      const outcome = contest(blocker, defender);
      events.push({ type: 'block', blocker: blocker.movingBody.id, defender: defender.movingBody.id, outcome });
      if (outcome === 'pancake') {
        pancake(blocker, defender);
        events.push({ type: 'pancake', blocker: blocker.movingBody.id, defender: defender.movingBody.id });
        continue;
      }
      const seconds = outcome === 'shed' ? tuning.blockShedSeconds : tuning.blockHoldSeconds;
      blocks.push({ blocker, defender, outcome, stepsLeft: Math.round(seconds / STEP_SECONDS) });
    }
  }

  /**
   * A Pancake knocks the Defender flat along the Block (from Blocker to Defender), like a Tackle of
   * `tuning.pancakeHitSpeed`. The Block ends at once, so the Blocker can take on someone else.
   */
  function pancake(blocker: Blocker, defender: Defender) {
    const b = blocker.position();
    const d = defender.position();
    const distance = Math.hypot(d.x - b.x, d.z - b.z);
    const normal = distance > 1e-6 ? { x: (d.x - b.x) / distance, z: (d.z - b.z) / distance } : { x: 0, z: -1 };
    knockDown(defender, normal, tuning.pancakeHitSpeed);
  }

  /** Knocks the Defender flat along `normal` like a Tackle `hit` strong, out of the Return. */
  function knockDown(defender: Defender, normal: { x: number; z: number }, hit: number) {
    goLimp(defender, RAGDOLL_GROUPS.defender, normal, hit * tuning.tackleMomentumTransfer, hit * tuning.tackleTopple);
    knockedDown.add(defender);
  }

  /**
   * The Truck contest: Big Hit strength always beats the Truck, Bump strength always loses to it;
   * between them, seeded odds scaled up the more Truck power the Returner has than the Defender's
   * hit power.
   */
  function truckWins(defender: Defender, contactSpeed: number): boolean {
    if (contactSpeed >= tuning.bigHitThreshold) return false;
    if (contactSpeed < tuning.tackleThreshold) return true;
    const edge = (returner.truckPower / defender.hitPower) ** tuning.truckPowerWeight;
    return truckContest() < tuning.truckBaseOdds * edge;
  }

  function muff(cause: MuffEvent['cause'], events: SimulationEvent[]) {
    events.push({ type: 'muff', cause });
    phase = 'loose-ball';
    looseBallStepsLeft = Math.round(tuning.looseBallSeconds / STEP_SECONDS);
  }

  /**
   * Recovery is by reach, not contact (the ball never collides with characters): a Loose Ball that
   * has touched the ground counts as recovered once it is within `tuning.looseBallReach` of the
   * character's capsule on the field plane and no higher than the top of the capsule.
   */
  function withinReach(at: Vec3): boolean {
    const loose = ball.snapshot();
    const b = loose.position;
    return (
      loose.state === 'landed' &&
      Math.hypot(b.x - at.x, b.z - at.z) <= CHARACTER_RADIUS + tuning.looseBallReach &&
      b.y <= at.y + CHARACTER_HALF_HEIGHT + CHARACTER_RADIUS
    );
  }

  /** Who, if anyone, recovers the Loose Ball this step: the Returner first, so a tie is his. */
  function recoverLooseBall(events: SimulationEvent[]) {
    const recoverer = [returner, ...defenders.filter((d) => !knockedDown.has(d))].find((c) => withinReach(c.position()));
    if (!recoverer) {
      if (--looseBallStepsLeft <= 0) endReturn('muff', null, events);
      return;
    }
    const at = recoverer.position();
    const spot = { x: at.x, y: 0, z: at.z };
    events.push({ type: 'recovery', character: recoverer.movingBody.id, spot });
    if (recoverer === returner) {
      possessionSpot = spot;
      phase = 'carrying';
      ball.hold();
    } else {
      endReturn('turnover', null, events);
    }
  }

  function live(): boolean {
    return phase === 'ball-in-flight' || phase === 'loose-ball' || phase === 'carrying';
  }

  /** What the Kicking Team covers: the landing spot, then the ball carrier or the Loose Ball. */
  function coverageTarget(): PursuitTarget | null {
    if (phase === 'ball-in-flight') return { position: landingMarker!, velocity: STILL };
    if (phase === 'carrying') return { position: returner.position(), velocity: returner.velocity() };
    if (phase === 'loose-ball') return ball.snapshot();
    return null;
  }

  function armReach(): number {
    const flying = ball.snapshot();
    if (phase !== 'ball-in-flight' || flying.state !== 'in-flight') return 0;
    const at = returner.position();
    const b = flying.position;
    const distance = Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z);
    const edge = tuning.preCatchZoneRadius;
    const fullReach = Math.min(edge * 0.5, tuning.catchZone.forward + tuning.catchZone.radius);
    return Math.max(0, Math.min(1, (edge - distance) / (edge - fullReach)));
  }

  return {
    step(intent) {
      const events: SimulationEvent[] = [];
      if (phase === 'waiting-for-kick' && stepCount + 1 - returnStartStep >= kickDelaySteps) {
        phase = 'ball-in-flight';
        const kick = drawKick(random, tuning, tee);
        const velocity = launchVelocity(tee, kick.target, kick.hangSeconds, GRAVITY);
        ball.launch(velocity);
        landingMarker = predictLanding(tee, velocity, GRAVITY, STEP_SECONDS);
        events.push({ type: 'kick-launched' });
      }
      // Contact strength uses the velocities the characters closed in at, before this step's
      // moves: a solid character stopped by the other would otherwise clip the closing speed.
      const closing = { returner: returner.velocity(), defenders: defenders.map((d) => d.velocity()) };
      // A ragdolled character is limp: its capsule neither moves nor takes control.
      const juked = ragdolls ? null : returner.applyIntent(intent, STEP_SECONDS, GRAVITY, phase === 'carrying');
      if (juked) events.push(juked);
      // The Kicking Team is released by the kick and covers it while the ball is live; once the
      // Return ends, everyone stands; a limp tackler or Pancaked Defender stays down.
      const target = coverageTarget();
      for (const defender of defenders) {
        if (down(defender)) continue;
        if (target && !held(defender)) defender.pursue(target, STEP_SECONDS, GRAVITY);
        else defender.stand(STEP_SECONDS, GRAVITY);
      }
      // The Blockers drop back once the ball is kicked, go after Defenders as they come near and,
      // once the Returner has the ball, Lead Block for him;
      // a Blocker in a Block stands locked with his Defender and stands on while he recovers from it,
      // and once the Return ends they all stand.
      const assigned = live() ? assignments() : null;
      const leads = assigned && phase === 'carrying' ? leadSpots(assigned) : null;
      for (const blocker of blockers) {
        if (!assigned || blocking(blocker)) blocker.stand(STEP_SECONDS, GRAVITY);
        else blocker.runTo(assigned.get(blocker)?.position() ?? leads?.get(blocker) ?? blocker.setSpot, STEP_SECONDS, GRAVITY);
      }
      const ballBefore = ball.snapshot().position;
      const returnerBefore = returner.position();
      world.step(collisionEvents);
      const touchedGround = ball.afterStep(collisionEvents);
      // Before the kick's own checks, so a Loose Ball's window starts on the step after the Muff.
      if (phase === 'loose-ball') recoverLooseBall(events);
      if (phase === 'loose-ball') {
        const after = ball.snapshot().position;
        const out = sidelineCrossing(ballBefore, after) ?? endLineCrossing(ballBefore, after);
        // Judged like a Safety: out of the own end zone (goal line included) is a Touchback.
        if (out) endReturn(out.z <= FIELD.ownGoalLineZ ? 'touchback' : 'out-of-bounds', out, events);
      }
      if (phase === 'ball-in-flight') {
        const flying = ball.snapshot();
        const zone = catchZoneCentre(returner.position(), returner.heading(), tuning);
        if (sweptIntoSphere(ballBefore, flying.position, zone, tuning.catchZone.radius)) {
          const score = catchScore(
            {
              ballVelocity: flying.velocity,
              handsVelocity: returner.velocity(),
              heading: returner.heading(),
              runSpeed: tuning.runSpeed,
            },
            tuning,
          );
          if (score >= tuning.catchScoreThreshold) {
            const at = returner.position();
            possessionSpot = { x: at.x, y: 0, z: at.z };
            phase = 'carrying';
            ball.hold();
            events.push({ type: 'caught', spot: possessionSpot });
          } else {
            muff('bad-catch', events);
          }
        } else if (touchedGround) {
          muff('landed-untouched', events);
        }
      }
      if (phase === 'carrying') {
        const after = returner.position();
        const crossing = sidelineCrossing(returnerBefore, after);
        const touchdown = goalLineCrossing(returnerBefore, after);
        const safety = endLineCrossing(returnerBefore, after);
        // Out of bounds from inside the own end zone (goal line included) is a safety too.
        if (crossing) endReturn(crossing.z <= FIELD.ownGoalLineZ ? 'safety' : 'out-of-bounds', crossing, events);
        else if (safety) endReturn('safety', safety, events);
        else if (touchdown) endReturn('touchdown', touchdown, events);
      }
      if (live()) resolveBlocks(events);
      // In roster order, so if two Defenders make Tackle-strength contact on one step the first wins.
      if (!live()) touching.clear();
      for (let i = 0; i < defenders.length && live(); i++) {
        resolveContact(defenders[i]!, closing.returner, closing.defenders[i]!, events);
      }
      if (ball.snapshot().state === 'held') {
        // A tackled Returner keeps the ball clutched to the chest as they go down.
        const pose = ragdolls
          ? ragdolls.returner.pose('torso', BALL_ON_CHEST)
          : carryPose(returner.position(), returner.heading());
        ball.carry(pose.position, pose.rotation);
      }
      stepCount++;
      recorder.capture(stepCount, stepCount * STEP_SECONDS, movingBodies, returner.truckProgress());
      return events;
    },
    snapshot() {
      return {
        step: stepCount,
        phase,
        bodies: movingBodies.map(snapshotBody),
        ball: ball.snapshot(),
        armReach: armReach(),
        landingMarker,
        possessionSpot,
        result,
        bestReturn,
        blocks: blocks.map((b) => ({ blocker: b.blocker.movingBody.id, defender: b.defender.movingBody.id, outcome: b.outcome })),
        truck: returner.trucking() ? 'trucking' : returner.truckCoolingDown() ? 'cooling-down' : 'ready',
        truckProgress: returner.truckProgress(),
      };
    },
    startNextReturn() {
      standUp();
      returner.reset();
      for (const character of [...defenders, ...blockers]) character.reset();
      ball.reset();
      // Move the capsules to their starting spots now, not at the next world step: the solid
      // characters' first movement queries would otherwise still find them piled up at the Tackle.
      world.propagateModifiedBodyPositionsToColliders();
      phase = 'waiting-for-kick';
      returnStartStep = stepCount;
      landingMarker = null;
      possessionSpot = null;
      result = null;
      touching.clear();
      blocks.length = 0;
      recoveredAt.clear();
    },
    recording() {
      return recorder.frames();
    },
  };
}

const SIDELINE_X = FIELD.width / 2;

/**
 * Whether two characters' capsules, by their centres, are within TOUCH_DISTANCE of each other
 * (ADR 0005): solid capsules stop just apart, so contact is a near-touch, not an overlap.
 */
function touchingEachOther(a: Vec3, b: Vec3): boolean {
  return (
    Math.hypot(a.x - b.x, a.z - b.z) <= 2 * CHARACTER_RADIUS + TOUCH_DISTANCE &&
    Math.abs(a.y - b.y) < 2 * (CHARACTER_HALF_HEIGHT + CHARACTER_RADIUS)
  );
}
const STILL: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * The Kicking Team's line-up: `kickingTeamSize - 1` Defenders on Lanes spaced evenly across the kick
 * line, left (-x) to right, then the kicker behind the tee (a team of one is a single Defender on
 * a Lane). Each player's Ratings come from the Team Profile, drawn from their own seeded stream.
 */
function lineUp(tuning: Tuning, seed: number): DefenderSetup[] {
  const size = tuning.kickingTeamSize;
  const lanes = size > 1 ? size - 1 : size;
  const ratings = drawRatings(tuning.kickingTeamProfile, seed ^ RATINGS_STREAM);
  const spacing = tuning.laneSpacingYards * YARD;
  const team: DefenderSetup[] = Array.from({ length: lanes }, (_, i) => ({
    id: `defender-${i + 1}`,
    start: { x: (i - (lanes - 1) / 2) * spacing, z: KICK_LINE_Z },
    ratings: ratings(),
    kicker: false,
  }));
  if (size > 1) team.push({ id: 'kicker', start: { x: 0, z: KICKER_START_Z }, ratings: ratings(), kicker: true });
  return team;
}

/**
 * The Blockers' formation: `blockerCount` Blockers filling the front row (up to
 * `blockerFrontRowSize`) then the back row, each row centred and spaced evenly, left (-x) to
 * right. Their Ratings come from the Return Team's Profile, drawn from their own seeded stream.
 */
function formation(tuning: Tuning, seed: number): BlockerSetup[] {
  const front = Math.min(tuning.blockerCount, tuning.blockerFrontRowSize);
  const rows = [
    { size: front, z: yardLineZ(tuning.blockerFrontRowYardLine) },
    { size: tuning.blockerCount - front, z: yardLineZ(tuning.blockerBackRowYardLine) },
  ];
  const ratings = drawRatings(tuning.returnTeamProfile, seed ^ BLOCKER_RATINGS_STREAM);
  const spacing = tuning.blockerSpacingYards * YARD;
  return rows.flatMap(({ size, z }) => Array.from({ length: size }, (_, i) => ({ x: (i - (size - 1) / 2) * spacing, z }))).map(
    (start, i) => ({ id: `blocker-${i + 1}`, start, ratings: ratings() }),
  );
}

/** Each call draws the next player's Ratings from the Team Profile, from a stream seeded with `seed`. */
function drawRatings(profile: TeamProfile, seed: number): () => Ratings {
  const random = createRandom(seed);
  const rate = (rating: RatingSpread) =>
    between(random, { min: rating.mean - rating.spread, max: rating.mean + rating.spread });
  return () => ({ speed: rate(profile.speed), strength: rate(profile.strength) });
}

/**
 * Where the Returner (or a Loose Ball) went out of bounds this step, if they did: the point on the
 * sideline where their centre crossed it (y = 0), found by interpolating between the centre before and
 * after the step. Null while the centre is still on or inside both sidelines.
 */
function sidelineCrossing(before: Vec3, after: Vec3): Vec3 | null {
  if (Math.abs(after.x) <= SIDELINE_X) return null;
  const sideline = Math.sign(after.x) * SIDELINE_X;
  // Fraction of the step at which the centre reached the sideline (0 if it started beyond it).
  const t = Math.abs(before.x) >= SIDELINE_X ? 0 : (sideline - before.x) / (after.x - before.x);
  return { x: sideline, y: 0, z: before.z + t * (after.z - before.z) };
}

/**
 * Where the Returner scored a touchdown this step, if they did: the point on the opponent goal
 * line where their capsule centre reached it (y = 0), interpolated across the step. Return Yards
 * for a touchdown are therefore measured to the goal line, however far past it the step carried.
 */
function goalLineCrossing(before: Vec3, after: Vec3): Vec3 | null {
  const goal = FIELD.opponentGoalLineZ;
  if (after.z < goal) return null;
  const t = before.z >= goal ? 0 : (goal - before.z) / (after.z - before.z);
  return { x: before.x + t * (after.x - before.x), y: 0, z: goal };
}

const OWN_END_LINE_Z = FIELD.ownGoalLineZ - FIELD.endZoneDepth;

/**
 * Where the Returner (or a Loose Ball) went out the back of their own end zone this step, if they
 * did: the point on the own end line where their centre crossed it (y = 0), interpolated across
 * the step. For the Returner that is a safety (as is going out a sideline inside the own end zone);
 * Return Yards are measured to the crossing spot, so they are negative. For a Loose Ball, a Touchback.
 */
function endLineCrossing(before: Vec3, after: Vec3): Vec3 | null {
  if (after.z > OWN_END_LINE_Z) return null;
  const t = before.z <= OWN_END_LINE_Z ? 0 : (OWN_END_LINE_Z - before.z) / (after.z - before.z);
  return { x: before.x + t * (after.x - before.x), y: 0, z: OWN_END_LINE_Z };
}

function createGround(world: RAPIER.World, terrain: readonly TerrainBlock[]) {
  const margin = 20;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(
      FIELD.width / 2 + margin,
      0.5,
      FIELD.length / 2 + FIELD.endZoneDepth + margin,
    ).setTranslation(0, -0.5, FIELD.length / 2),
  );
  for (const block of terrain) {
    const pitch = block.pitch ?? 0;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(block.halfExtents.x, block.halfExtents.y, block.halfExtents.z)
        .setTranslation(block.center.x, block.center.y, block.center.z)
        .setRotation({ x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }),
    );
  }
}

