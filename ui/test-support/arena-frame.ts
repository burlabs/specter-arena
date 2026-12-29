import { EMPTY_SNAPSHOT } from '../src/arena/exchangePlanner';
import { liveClock } from '../src/arena/frame/animationClock';
import type { ArenaSelection } from '../src/arena/selection';
import { publishScene } from '../src/arena/frame/framePublisher';
import { createGenerationGate } from '../src/arena/frame/presentationGeneration';
import { buildSceneFrame } from '../src/arena/frame/sceneFrame';
import type { ArenaSceneFrame, FrameMode } from '../src/arena/frame/sceneFrame';
import { placeHeroes } from '../src/arena/heroPlacement';
import { assignFans, assignSlots, blockedSlots, fanTaskPoints, placeScene, slotIdsOf } from '../src/arena/sceneLayout';
import { buildSceneModel } from '../src/arena/sceneModel';
import { botOf, inputsOf, specterOf, taskOf } from '../src/arena/testData';

/** A real frame built the way the Arena builds it: two Bots (`spike-test-a`, `spike-test-b`) on one hero and one task each. Test data, never shipped. */
export function sampleFrame(mode: FrameMode = 'live', generation = 0): ArenaSceneFrame {
  const bots = [botOf(1, { state: 'working', bindingId: 'spike-test-a' }), botOf(2, { state: 'working', bindingId: 'spike-test-b' })];
  const model = buildSceneModel(inputsOf({ roster: bots, specters: bots.map((bot) => ({ ...specterOf(bot, bot.displayName ?? 'Bot'), heroId: 'vell' as const })), tasks: bots.map((bot, index) => taskOf(index + 1, bot)) }));
  const heroPoints = placeHeroes(new Map(), model.specters.map((specter) => specter.bindingId));
  const fans = assignFans(new Map(), model, heroPoints);
  const slots = assignSlots(new Map(), slotIdsOf(model, fans), undefined, blockedSlots(heroPoints.values(), fanTaskPoints(model, heroPoints, fans)));
  return buildSceneFrame({ mode, generation, model, placement: placeScene(model, slots, heroPoints, fans), selection: null, exchanges: EMPTY_SNAPSHOT, cues: [], clockMs: 0, animate: false });
}

/** Publishes `frame` the way the Arena does, so a developer panel under test can read it. Returns the gate guarding its callbacks. */
export function publishSample(frame: ArenaSceneFrame = sampleFrame(), select: (selection: ArenaSelection | null) => void = () => undefined) {
  const gate = createGenerationGate();
  publishScene({ frame: () => frame, clock: liveClock(0, () => 0), gate, select });
  return gate;
}

export const unpublishSample = () => publishScene(null);
