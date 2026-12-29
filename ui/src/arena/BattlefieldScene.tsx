import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, KeyboardEvent, ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import type { WarbandMemberV1, WarbandsV1 } from '../contracts/types';
import { tokenInitials } from '../specters/model';
import { AnimatedMinion } from './AnimatedMinion';
import { AnimatedSpecter } from './AnimatedSpecter';
import type { HeroAnimation } from './AnimatedSpecter';
import { ArenaMinimap } from './ArenaMinimap';
import { PresentationCueLayer } from './PresentationCueLayer';
import { StrikeLayer, strikeShotsOf } from './StrikeLayer';
import { SummonKeyDefs } from './SummonKeyDefs';
import { useSummonDelay } from './useSummonDelay';
import type { SummonSlot } from './summoning';
import type { PresentationCue } from './PresentationCueLayer';
import { UltimateLayer, ultimateShotsOf } from './UltimateLayer';
import { MarkerAssistanceSvg, MarkerBlockedSvg, MarkerCoverageUnknownSvg, MarkerEvidenceSvg, MarkerOutcomeAcceptedSvg } from './SceneSvgs';
import { ARENA, HUD, WAITS } from './copy';
import { StatusEmblem } from './StatusEmblem';
import { WarbandSpirits } from './WarbandSpirits';
import { helpersOf, totalsOf } from './warbands';
import { NO_SCENE_WAITS, emblemOf } from './waits';
import type { BoundMark, SceneWaits } from './waits';
import { NO_LEVEL_UPS } from './levelUps';
import { CONDITION_LABEL, collectorWords } from '../observatory/copy';
import { enemyEffect, specterStance } from './effectMap';
import { EMPTY_SNAPSHOT } from './exchangePlanner';
import type { ExchangeSnapshot, Power } from './exchangePlanner';
import { effectAngle } from './heroCombat';
import { ULTIMATE_FRAME_SCALE } from './ultimateTiming';
import type { MarkerKind } from './effectMap';
import { MAX_ZOOM, MIN_ZOOM, clamp, createSceneTransform, pinchView, visibleNormalizedRect } from './geometry';
import type { Pan, SceneTransform } from './geometry';
import { ARENA_INTRINSIC } from './mapLayout';
import { MINIMAP_CLOSED_BOX, chooseCorner, minimapBox } from './overlayCorner';
import { useTokenObstacles } from './useTokenObstacles';
import { MINION_SCALE, heroSizePx, minionBasePx } from './minionSize';
import { drawnModelOf } from './drawn';
import type { DrawnSpecter } from './drawn';
import type { Placement } from './sceneLayout';
import { useScenePlacement } from './useScenePlacement';
import type { SceneEnemy, SceneModel } from './sceneModel';
import { isSelected } from './selection';
import type { ArenaSelection } from './selection';
import type { ArenaMotion } from './useArenaMotion';
import { useElementSize } from './useElementSize';
import { useSceneAsset } from './useSceneAsset';
import { Button } from '../observatory/ui';

const ZOOM_STEP = 0.25;
const noSummonEnd = (): void => undefined;

interface Props {
  model: SceneModel;
  selection: ArenaSelection | null;
  onSelect: (selection: ArenaSelection) => void;
  motion: ArenaMotion;
  /** Celebrations to play, from `useArenaScene`. */
  cues: readonly PresentationCue[];
  /** Work ids whose defeat animation is playing right now. */
  celebrating: ReadonlySet<string>;
  onCueComplete: (id: string) => void;
  /** The new level of each Specter whose level-up accent is showing, from `useLevelUps`. Absent in a recap. */
  levelUps?: ReadonlyMap<string, number>;
  /** Hero attacks and minion recoils to draw right now, from `useArenaExchanges`. Empty when nothing is playing. */
  exchanges?: ExchangeSnapshot;
  /** The collector is paused: nothing plays and the plate says so, so the field never looks live. */
  collectorPaused?: boolean;
  /** The entrance to draw, from `useSummoning`. Absent in a recap and when nothing is summoning. */
  summons?: SceneSummons;
  /** Where the zoom and pause controls are drawn: the Arena toolbar's row. Without a host they sit above the map. */
  hudHost?: HTMLElement | null;
  /** Where everyone stands, from the Arena's one `useScenePlacement`, so the frame and this scene read the same points. Without it the scene computes its own. */
  placement?: Placement;
  /** Open waits (FP-65): bound Specters, bound wisps, freed chains, minimap rings. Absent in a recap. */
  waits?: SceneWaits;
  /** Helper chats (FP-69), drawn as spirits. Absent in a recap. */
  warbands?: WarbandsV1 | null;
  /** The night patrol marks (FP-67), drawn inside the stage before the tokens, so a Specter or minion on the same spot stays on top and clickable. Absent in a recap. */
  patrolMarks?: ReactNode;
}

export interface SceneSummons {
  /** The strip's same-origin URL, or null while it is not decoded: then nothing is drawn. */
  stripUrl: string | null;
  slots: ReadonlyMap<string, SummonSlot>;
  onEnd: (bindingId: string) => void;
  /** The entrance is waiting for the strip: the Specters are held back, still focusable and clickable, until it plays or is given up. */
  pending?: boolean;
}

function MarkerIcon({ kind }: { kind: MarkerKind }) {
  const common = { title: '', decorative: true, className: 'sa-token__marker' } as const;
  if (kind === 'blocked') return <MarkerBlockedSvg {...common} />;
  if (kind === 'awaiting-approval') return <StatusEmblem status="approval" size={16} decorative className="sa-token__marker" />;
  if (kind === 'evidence') return <MarkerEvidenceSvg {...common} />;
  if (kind === 'outcome-accepted') return <MarkerOutcomeAcceptedSvg {...common} />;
  if (kind === 'assistance') return <MarkerAssistanceSvg {...common} />;
  return <MarkerCoverageUnknownSvg {...common} />;
}

function botTokenName(specter: DrawnSpecter): string {
  // The printed bot name and the "×N attempts" badge come first and in the printed order, so the accessible name contains the visible text.
  return specter.openAttemptIds.length > 1 ? `${specter.displayName} ${ARENA.attemptsBadge(specter.openAttemptIds.length)}` : specter.displayName;
}

function specterLabel(specter: DrawnSpecter, conditionLabel: string, bound: BoundMark | undefined, wisps: readonly BoundMark[], helpers: readonly WarbandMemberV1[]): string {
  const parts = [botTokenName(specter), conditionLabel, specter.xpReading === 'ready' ? `Level ${specter.level}` : null];
  if (bound !== undefined) parts.push(WAITS.bound(WAITS.reason[bound.reason], bound.elapsed));
  for (const wisp of wisps) parts.push(WAITS.bound(WAITS.helperReason[wisp.reason], wisp.elapsed));
  parts.push(totalsOf(helpers));
  if (specter.openAttemptIds.length > 0) parts.push(ARENA.linked(specter.openAttemptIds.length));
  return parts.filter((part): part is string => part !== null).join(', ');
}

function enemyLabel(enemy: SceneEnemy): string {
  const effect = enemyEffect(enemy);
  const parts = [enemy.title, effect.stateText, effect.progressText];
  if (enemy.defeated && enemy.committedXp !== null) parts.push(ARENA.xpAward(enemy.committedXp));
  parts.push(enemy.size === 'encounter' ? 'encounter' : 'task');
  return parts.join(', ');
}

interface SpecterTokenProps {
  specter: DrawnSpecter;
  position: { x: number; y: number };
  selected: boolean;
  roving: boolean;
  animate: boolean;
  levelUp: boolean;
  animation: HeroAnimation;
  angle: number;
  flip: 1 | -1;
  summon: SummonSlot | null;
  onSummonEnd: (bindingId: string) => void;
  onSelect: () => void;
  register: (element: HTMLButtonElement | null) => void;
  bound?: BoundMark;
  wisps?: readonly BoundMark[];
  freed?: boolean;
  helpers: readonly WarbandMemberV1[];
}

/** Two spectral chains crossing a rune circle. Drawn, never raster; decorative, the token's name says the wait. */
function Chains({ className }: { className: string }) {
  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 64 64" focusable="false">
        <ellipse className="sa-bound__rune" cx="32" cy="54" rx="28" ry="8" />
        <path className="sa-bound__chain" d="M6 14 58 50M58 14 6 50" />
      </svg>
    </span>
  );
}

function SpecterToken({ specter, position, selected, roving, animate, levelUp, animation, angle, flip, summon, onSummonEnd, onSelect, register, bound, wisps = [], freed = false, helpers }: SpecterTokenProps) {
  const stance = specterStance(specter);
  const conditionLabel =
    specter.condition === 'waiting' ? CONDITION_LABEL.waiting : stance === 'coverage-unknown' ? ARENA.unknownCondition : stance === 'engaging' ? ARENA.engaging : ARENA.atRest;
  const summoning = animate && summon !== null;
  const button = useRef<HTMLButtonElement | null>(null);
  const summonDelay = useSummonDelay(summoning ? summon : null, button);
  const style = { left: `${position.x * 100}%`, top: `${position.y * 100}%` } as CSSProperties;
  if (summonDelay !== null) Object.assign(style, { '--sa-summon-delay': `${summonDelay}ms` });
  return (
    <button
      type="button"
      ref={(element) => {
        button.current = element;
        register(element);
      }}
      className={`sa-token sa-token--specter sa-is-${stance}${selected ? ' sa-is-selected' : ''}${summoning ? ' sa-is-summoning' : ''}${levelUp ? ' sa-is-levelup' : ''}`}
      style={style}
      data-sprite="specter"
      data-scene-node="specter"
      data-token={specter.bindingId}
      aria-pressed={selected}
      aria-label={specterLabel(specter, conditionLabel, bound, wisps, helpers)}
      tabIndex={roving ? 0 : -1}
      onClick={onSelect}
    >
      <AnimatedSpecter heroId={specter.heroId} animate={animate} animation={animation} angle={angle} flip={flip} summon={summon} onSummonEnd={onSummonEnd} initials={tokenInitials(specter.displayName)} />
      <span className="sa-token__label" aria-hidden="true">
        {specter.displayName}
      </span>
      {specter.openAttemptIds.length > 1 && (
        <>
          {' '}
          <span className="sa-token__badge" aria-hidden="true">
            {ARENA.attemptsBadge(specter.openAttemptIds.length)}
          </span>
        </>
      )}
      {stance === 'coverage-unknown' && <MarkerIcon kind="coverage-unknown" />}
      {specter.waitingReason === 'approval-pending' && bound === undefined && <MarkerIcon kind="awaiting-approval" />}
      {bound !== undefined && (
        <>
          <Chains className={`sa-bound${bound.hot ? ' sa-is-hot' : ''}`} />
          {/* The elapsed words are drawn by CSS from data-elapsed, so the token's visible text stays its printed name; the accessible name says them. */}
          <span className="sa-bound__tag" aria-hidden="true" data-elapsed={bound.elapsed}>
            <StatusEmblem status={emblemOf(bound.reason)} size={16} decorative />
          </span>
        </>
      )}
      {bound === undefined && freed && <Chains className="sa-bound sa-is-freed" />}
      {wisps.map((wisp, index) => (
        <span key={wisp.waitId} className={`sa-wisp${wisp.hot ? ' sa-is-hot' : ''}`} style={{ '--sa-wisp-i': index } as CSSProperties} aria-hidden="true" data-wisp={wisp.waitId}>
          <Chains className="sa-bound sa-bound--wisp" />
          <StatusEmblem status={emblemOf(wisp.reason)} size={16} decorative />
        </span>
      ))}
      <WarbandSpirits members={helpers} />
    </button>
  );
}

interface EnemyTokenProps {
  enemy: SceneEnemy;
  position: { x: number; y: number };
  selected: boolean;
  roving: boolean;
  animate: boolean;
  celebrating: boolean;
  spriteReady: boolean;
  /** Set while the enemy recoils from a hero's hit or a milestone. */
  hit: { exchangeId: number; strong: boolean; power: Power; impactMs: number; recoil: -1 | 1 } | null;
  /** Set while the enemy strikes back at its hero; `lunge` is the screen direction toward the hero. */
  counter: { exchangeId: number; lunge: -1 | 1 } | null;
  onSelect: () => void;
  register: (element: HTMLButtonElement | null) => void;
}

function EnemyToken({ enemy, position, selected, roving, animate, celebrating, spriteReady, hit, counter, onSelect, register }: EnemyTokenProps) {
  const effect = enemyEffect(enemy);
  const style = { left: `${position.x * 100}%`, top: `${position.y * 100}%`, '--sa-minion-scale': MINION_SCALE[enemy.sizeClass] } as CSSProperties;
  return (
    <button
      type="button"
      ref={register}
      className={`sa-token sa-token--enemy sa-token--${enemy.size} sa-is-${effect.pose}${selected ? ' sa-is-selected' : ''}${enemy.blocked ? ' sa-is-blocked' : ''}`}
      style={style}
      data-sprite="enemy"
      data-size-class={enemy.sizeClass}
      data-scene-node="enemy"
      data-token={enemy.workId}
      aria-pressed={selected}
      aria-label={enemyLabel(enemy)}
      tabIndex={roving ? 0 : -1}
      onClick={onSelect}
    >
      <AnimatedMinion
        minionType={enemy.size === 'encounter' ? 'patchbrute' : 'patchling'}
        animation={celebrating ? 'defeat' : hit !== null && !enemy.defeated ? 'hit' : counter !== null && !enemy.defeated ? 'attack' : effect.pose === 'engaged' ? 'engaged' : 'idle'}
        animate={animate}
        spriteReady={spriteReady}
        defeated={enemy.defeated}
        requestId={hit?.exchangeId ?? counter?.exchangeId ?? 0}
        recoil={hit?.recoil ?? 1}
        lunge={counter?.lunge ?? 1}
        strong={hit?.strong ?? false}
        power={hit?.power ?? 'attack'}
        hitStartMs={hit?.impactMs}
      />
      <span className="sa-token__label" aria-hidden="true">
        {enemy.title}
      </span>{' '}
      <span className="sa-token__meta" aria-hidden="true">
        {effect.stateText}
        {' · '}
        {effect.progressText}
      </span>
      {enemy.defeated && enemy.committedXp !== null && (
        <>
          {' '}
          <span className="sa-token__xp" aria-hidden="true">
            {ARENA.xpAward(enemy.committedXp)}
          </span>
        </>
      )}
      {effect.marker !== null && <MarkerIcon kind={effect.marker} />}
    </button>
  );
}

/** Chromium drops a custom property above 2 MiB, so a longer URL is never put in one and the map plate shows instead. */
export const MAX_CSS_VAR_URL_CHARS = 2_000_000;
const cssUrl = (url: string): string | null => (url.length > MAX_CSS_VAR_URL_CHARS ? null : `url("${url}")`);

/**
 * The map, the tokens and the camera. Everything here is presentation: camera, pause and animation live in
 * React state and CSS only, and nothing in this file calls the backend except the three read-only art fetches.
 */
export function BattlefieldScene({ model: fullModel, selection, onSelect, motion, cues, celebrating, onCueComplete, levelUps = NO_LEVEL_UPS, exchanges = EMPTY_SNAPSHOT, collectorPaused = false, summons, hudHost = null, placement: placementFrom, waits = NO_SCENE_WAITS, warbands, patrolMarks = null }: Props) {
  const model = useMemo(() => drawnModelOf(fullModel), [fullModel]);
  const mapArt = useSceneAsset('arena-map');
  const patchling = useSceneAsset('minion-patchling-sprite');
  const patchbrute = useSceneAsset('minion-patchbrute-sprite');

  const viewportRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(viewportRef);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [minimapOpen, setMinimapOpen] = useState(true);
  const drag = useRef<{ x: number; y: number; pan: { x: number; y: number } } | null>(null);
  /** The fingers and the mouse button down on the map, and the pinch two of them make (FP-68). */
  const pointers = useRef(new Map<number, Pan>());
  const pinch = useRef<{ transform: SceneTransform; distance: number; midpoint: Pan } | null>(null);

  const intrinsicWidth = mapArt.status === 'ready' ? mapArt.art.width : ARENA_INTRINSIC.width;
  const intrinsicHeight = mapArt.status === 'ready' ? mapArt.art.height : ARENA_INTRINSIC.height;
  const transform = useMemo(
    () => createSceneTransform(size, { width: intrinsicWidth, height: intrinsicHeight }, zoom, pan),
    [size, intrinsicWidth, intrinsicHeight, zoom, pan],
  );

  const ownPlacement = useScenePlacement(placementFrom === undefined ? model : null);
  const placement = placementFrom ?? ownPlacement;
  const view = useMemo(() => visibleNormalizedRect(transform), [transform]);
  const obstacles = useTokenObstacles(viewportRef, [transform, placement, model, selection]);
  const overview = useMemo(() => {
    const open = chooseCorner(size, minimapBox(size.width), obstacles);
    if (minimapOpen && !open.covered) return { ...open, open: true, box: minimapBox(size.width) };
    return { ...chooseCorner(size, MINIMAP_CLOSED_BOX, obstacles), open: false, box: MINIMAP_CLOSED_BOX };
  }, [size, obstacles, minimapOpen]);
  const overviewCovered = minimapOpen && !overview.open;

  const order = useMemo(() => [...model.specters.map((s) => s.bindingId), ...model.enemies.map((e) => e.workId)], [model]);
  const [rovingId, setRovingId] = useState<string | null>(null);
  const activeId = rovingId !== null && order.includes(rovingId) ? rovingId : (order[0] ?? null);
  const tokens = useRef(new Map<string, HTMLButtonElement>());
  const register = (id: string) => (element: HTMLButtonElement | null) => {
    if (element === null) tokens.current.delete(id);
    else tokens.current.set(id, element);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = order.indexOf((event.target as HTMLElement).getAttribute('data-token') ?? '');
    if (from === -1) return;
    const last = order.length - 1;
    const to =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? Math.min(last, from + 1)
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? Math.max(0, from - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    const target = to === null ? undefined : order[to];
    if (target === undefined) return;
    event.preventDefault();
    setRovingId(target);
    tokens.current.get(target)?.focus();
  };

  /** The distance between the two fingers and their midpoint, in the viewport's own coordinates. */
  const fingers = (): { distance: number; midpoint: Pan } | null => {
    const [a, b] = [...pointers.current.values()];
    const box = viewportRef.current?.getBoundingClientRect();
    if (a === undefined || b === undefined || box === undefined) return null;
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), midpoint: { x: (a.x + b.x) / 2 - box.left, y: (a.y + b.y) / 2 - box.top } };
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const touch = event.pointerType === 'touch';
    if (!touch && (event.target as HTMLElement).closest('[data-scene-node]') !== null) return;
    // A first finger means no other is down: forget one whose end was lost with a token that left the map.
    if (event.isPrimary) pointers.current.clear();
    if (pointers.current.size === 2) return;
    const at = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, at);
    const two = fingers();
    pinch.current = two && { transform, ...two };
    // At 1x one finger scrolls the page. Above it a finger may start on a token too: a touch that moves is never a click.
    drag.current = two !== null || (touch && transform.zoom <= MIN_ZOOM) ? null : { ...at, pan: transform.pan };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const two = fingers();
    if (pinch.current !== null && two !== null) {
      const view = pinchView(pinch.current, two.distance, two.midpoint);
      setZoom(view.zoom);
      setPan(view.pan);
      return;
    }
    const start = drag.current;
    if (start === null) return;
    setPan({ x: start.pan.x + event.clientX - start.x, y: start.pan.y + event.clientY - start.y });
  };
  /** One of two fingers lifting ends the pinch; the other does not start a drag. */
  const endPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    pinch.current = null;
    drag.current = null;
  };

  const zoomBy = (delta: number) => setZoom((value) => clamp(Math.round((value + delta) * 100) / 100, MIN_ZOOM, MAX_ZOOM));
  const fit = () => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
  };

  const enemyById = new Map(model.enemies.map((enemy) => [enemy.workId, enemy]));
  const lines = model.specters.flatMap((specter) =>
    specter.engagedWorkIds.flatMap((workId) => {
      const from = placement.specters.get(specter.bindingId);
      const to = placement.enemies.get(workId);
      return from !== undefined && to !== undefined && enemyById.has(workId) ? [{ key: `${specter.bindingId}:${workId}`, from, to }] : [];
    }),
  );

  /** Which way the effect layer points, from the placements: toward the enemy, mirrored when it stands to the left. */
  const heroFx = (bindingId: string): { animation: HeroAnimation; angle: number; flip: 1 | -1 } => {
    const view = exchanges.heroes.get(bindingId);
    const from = placement.specters.get(bindingId);
    const flinch = exchanges.flinches.get(bindingId);
    if (view === undefined && flinch !== undefined && from !== undefined) {
      const minion = placement.enemies.get(flinch.workId);
      return minion === undefined ? { animation: 'idle', angle: 0, flip: 1 } : { animation: 'flinch', angle: 0, flip: minion.x < from.x ? -1 : 1 };
    }
    const to = view === undefined ? undefined : placement.enemies.get(view.workId);
    if (view === undefined || from === undefined || to === undefined) return { animation: 'idle', angle: 0, flip: 1 };
    const dx = (to.x - from.x) * ARENA_INTRINSIC.width;
    const dy = (to.y - from.y) * ARENA_INTRINSIC.height;
    return { animation: view.kind, angle: effectAngle(dx, dy), flip: dx < 0 ? -1 : 1 };
  };
  const enemyHit = (enemy: SceneEnemy): EnemyTokenProps['hit'] => {
    const view = exchanges.enemies.get(enemy.workId);
    if (view === undefined) return null;
    const here = placement.enemies.get(enemy.workId);
    const there = view.bindingId === null ? undefined : placement.specters.get(view.bindingId);
    return { exchangeId: view.exchangeId, strong: view.strong, power: view.power, impactMs: view.impactMs, recoil: here !== undefined && there !== undefined && here.x < there.x ? -1 : 1 };
  };

  const enemyCounter = (enemy: SceneEnemy): EnemyTokenProps['counter'] => {
    const view = exchanges.counters.get(enemy.workId);
    if (view === undefined) return null;
    const here = placement.enemies.get(enemy.workId);
    const there = placement.specters.get(view.bindingId);
    return here !== undefined && there !== undefined ? { exchangeId: view.exchangeId, lunge: there.x < here.x ? -1 : 1 } : null;
  };

  const drawnIds = useMemo(() => new Set(model.specters.map((specter) => specter.bindingId)), [model]);
  const heroIds = new Map(model.specters.map((specter) => [specter.bindingId, specter.heroId]));
  const strikes = strikeShotsOf(exchanges, (id) => heroIds.get(id) ?? null, (id) => placement.specters.get(id), (id) => placement.enemies.get(id), transform.displayed);
  const ultimates = ultimateShotsOf(exchanges, (id) => heroIds.get(id) ?? null, (id) => placement.specters.get(id), (id) => placement.enemies.get(id), transform.displayed, ULTIMATE_FRAME_SCALE * heroSizePx(transform.displayed.width, transform.displayed.height));

  const sceneStyle: CSSProperties & Record<string, string> = {};
  const mapUrl = mapArt.status === 'ready' ? cssUrl(mapArt.art.url) : null;
  const patchlingUrl = patchling.status === 'ready' ? cssUrl(patchling.art.url) : null;
  const patchbruteUrl = patchbrute.status === 'ready' ? cssUrl(patchbrute.art.url) : null;
  if (mapUrl !== null) sceneStyle['--sa-map'] = mapUrl;
  if (patchlingUrl !== null) sceneStyle['--sa-sprite-patchling'] = patchlingUrl;
  if (patchbruteUrl !== null) sceneStyle['--sa-sprite-patchbrute'] = patchbruteUrl;
  const stripUrl = summons?.stripUrl ?? null;
  const summonStripCss = stripUrl === null ? null : cssUrl(stripUrl);
  if (summonStripCss !== null) sceneStyle['--sa-summon-strip'] = summonStripCss;
  const summonSlots = summonStripCss === null ? null : (summons?.slots ?? null);
  const stageStyle = {
    left: transform.offset.x + transform.pan.x,
    top: transform.offset.y + transform.pan.y,
    width: transform.displayed.width,
    height: transform.displayed.height,
    '--sa-minion-base': `${minionBasePx(transform.displayed.width).toFixed(2)}px`,
    '--sa-hero-size': `${heroSizePx(transform.displayed.width, transform.displayed.height).toFixed(2)}px`,
  } as CSSProperties;

  const hudNode = (
    <div className="sa-arena-hud" role="toolbar" aria-label={HUD.label}>
      <Button onClick={fit}>{HUD.fit}</Button>
      <Button onClick={() => setPan({ x: 0, y: 0 })}>{HUD.reset}</Button>
      <Button onClick={() => zoomBy(-ZOOM_STEP)} disabled={transform.zoom <= MIN_ZOOM} aria-label={HUD.zoomOut}>
        −
      </Button>
      <output className="sa-arena-zoom" aria-live="polite" aria-label={HUD.zoom}>
        {`${transform.zoom.toFixed(2)}×`}
      </output>
      <Button onClick={() => zoomBy(ZOOM_STEP)} disabled={transform.zoom >= MAX_ZOOM} aria-label={HUD.zoomIn}>
        +
      </Button>
      <Button aria-pressed={motion.paused} onClick={motion.togglePause}>
        {motion.paused ? HUD.resume : HUD.pause}
      </Button>
    </div>
  );

  return (
    <section className={`sa-arena-scene ${motion.animate ? 'sa-is-animated' : 'sa-is-static'}`} aria-label="Arena scene" style={sceneStyle}>
      {hudHost === null ? hudNode : createPortal(hudNode, hudHost)}
      <div className="sa-arena-frame">
        <div
          ref={viewportRef}
          className={`sa-arena-viewport${transform.zoom > MIN_ZOOM ? ' sa-is-zoomed' : ''}`}
          role="group"
          aria-label={ARENA.mapLabel}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onPointerLeave={endPointer}
        >
          <div className={`sa-arena-stage${summons?.pending === true ? ' sa-is-summon-pending' : ''}`} style={stageStyle}>
            <span className={`sa-arena-map${mapUrl !== null ? ' sa-has-art' : ''}`} data-map={mapArt.status} aria-hidden="true" />
            <svg className="sa-arena-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {lines.map((line) => (
                <line
                  key={line.key}
                  className="sa-arena-engage"
                  data-engage={line.key}
                  x1={line.from.x * 100}
                  y1={line.from.y * 100}
                  x2={line.to.x * 100}
                  y2={line.to.y * 100}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {patrolMarks}
            {model.specters.map((specter) => (
              <SpecterToken
                key={specter.bindingId}
                specter={specter}
                position={placement.specters.get(specter.bindingId) ?? { x: 0.5, y: 0.5 }}
                selected={isSelected(selection, 'specter', specter.bindingId)}
                roving={activeId === specter.bindingId}
                animate={motion.animate}
                levelUp={levelUps.has(specter.bindingId)}
                {...heroFx(specter.bindingId)}
                summon={summonSlots?.get(specter.bindingId) ?? null}
                onSummonEnd={summons?.onEnd ?? noSummonEnd}
                onSelect={() => onSelect({ kind: 'specter', bindingId: specter.bindingId })}
                register={register(specter.bindingId)}
                bound={waits.own.get(specter.bindingId)}
                wisps={waits.wisps.get(specter.bindingId)}
                freed={waits.freed.has(specter.bindingId)}
                helpers={helpersOf(warbands, specter.bindingId)}
              />
            ))}
            {model.enemies.map((enemy) => (
              <EnemyToken
                key={enemy.workId}
                enemy={enemy}
                position={placement.enemies.get(enemy.workId) ?? { x: 0.5, y: 0.5 }}
                selected={isSelected(selection, 'work', enemy.workId)}
                roving={activeId === enemy.workId}
                animate={motion.animate && (!enemy.defeated || celebrating.has(enemy.workId))}
                celebrating={celebrating.has(enemy.workId)}
                spriteReady={(enemy.size === 'encounter' ? patchbrute : patchling).status === 'ready'}
                hit={enemyHit(enemy)}
                counter={enemyCounter(enemy)}
                onSelect={() => onSelect({ kind: 'work', workId: enemy.workId })}
                register={register(enemy.workId)}
              />
            ))}
            {summonSlots !== null && summonSlots.size > 0 && <SummonKeyDefs />}
            <StrikeLayer shots={strikes} />
            <UltimateLayer shots={ultimates} />
          </div>
          {(mapArt.status === 'failed' || (mapArt.status === 'ready' && mapUrl === null)) && <p className="sa-arena-plate">{ARENA.mapPlate}</p>}
          {collectorPaused && (
            <p className="sa-arena-plate sa-arena-plate--paused" role="status">
              {collectorWords('paused', null)}
            </p>
          )}
          <PresentationCueLayer
            cues={cues}
            onComplete={onCueComplete}
            positions={placement.specters}
            transform={transform}
            drawn={drawnIds}
            animate={motion.animate}
            levelUps={levelUps}
          />
        </div>
        <div className={`sa-arena-overlay sa-arena-overlay--${overview.corner}`} data-corner={overview.corner} style={{ width: overview.box.width }}>
          <ArenaMinimap placement={placement} view={view} hasMap={mapUrl !== null} open={overview.open} covered={overviewCovered} onToggle={() => setMinimapOpen((open) => !open)} rings={waits.hot} />
        </div>
      </div>
    </section>
  );
}
