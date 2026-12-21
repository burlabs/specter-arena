// SPECTER-SPIKE-ONLY: T08 navigation data model (FP-43). Pure data and geometry; imports no renderer.
import type { WorldPoint } from '../worldConfig.ts';

export type Layer = 'ground' | 'deck';

export type Shape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'band'; points: readonly WorldPoint[]; halfWidth: number };

/** Ground that actors may walk on, before the clearance radius is taken off. */
export type WalkableSurface = { id: string; shape: Shape };

/** Where actors may not stand. The footprint is the physical obstacle; the clearance radius is added when it is tested. */
export type Blocker = { id: string; kind: 'water' | 'rock' | 'trunk'; shape: Shape };

/** What is drawn. Never tested for movement: a canopy overhangs a path that its trunk does not block. */
export type VisualProp = { id: string; kind: 'canopy' | 'rock' | 'river'; blockerId: string | null; shape: Shape };

/** An explicit raised crossing. Along `tangent` it spans `length`; across it, `halfWidth` is the clear deck between the rails. */
export type Deck = { id: string; center: WorldPoint; tangent: WorldPoint; length: number; halfWidth: number; height: number };

export type ClickShapes = { specter: number; task: number };

export type NavConfig = {
  revision: { routes: number; obstacles: number };
  /** The actor's radius. Surfaces shrink by it and blockers grow by it. */
  clearance: number;
  cell: number;
  surfaces: readonly WalkableSurface[];
  blockers: readonly Blocker[];
  props: readonly VisualProp[];
  decks: readonly Deck[];
  clickShapes: ClickShapes;
  /** Where each side's staging starts. */
  entries: { ally: WorldPoint; foe: WorldPoint; grove: WorldPoint };
  /** Ground height under an actor. A deck replaces it with its own `height`. */
  groundHeight: (x: number, z: number) => number;
};

export type NavPoint = WorldPoint & { layer: Layer };
