/**
 * The presentation generation: a counter that moves when the mode or the target (a recap period, a practice target) changes.
 * A renderer callback captured under an older generation is dropped, so a late click or lifecycle report cannot act on a scene
 * that is gone.
 */
export interface GenerationGate {
  current: () => number;
  /** Moves to a new generation and returns it. */
  advance: () => number;
  /** Moves only when `key` differs from the last key seen; returns the current generation. */
  track: (key: string) => number;
  /** A copy of `callback` that does nothing once the generation it was made under is no longer current. */
  guard: <Args extends unknown[]>(callback: (...args: Args) => void, generation?: number) => (...args: Args) => void;
}

export function createGenerationGate(): GenerationGate {
  let generation = 0;
  let key: string | null = null;
  const gate: GenerationGate = {
    current: () => generation,
    advance: () => (generation += 1),
    track: (next) => {
      if (key !== null && key !== next) generation += 1;
      key = next;
      return generation;
    },
    guard: (callback, made = generation) => (...args) => {
      if (made === generation) callback(...args);
    },
  };
  return gate;
}

/** The key that decides when the generation moves: a different mode or a different target is a different presentation. */
export const generationKeyOf = (mode: string, target: string): string => `${mode}:${target}`;
