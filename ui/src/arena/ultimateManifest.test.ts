// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import { ULTIMATE_ANCHOR, ULTIMATE_FLIGHT_FPS, ULTIMATE_FRAME, ULTIMATE_NAMES, ULTIMATE_PHASES, ULTIMATE_PHASE_FRAMES, ultimateNameOf, ultimateSheetUrl } from './ultimateManifest';
import { ULTIMATE_TIMING } from './ultimateTiming';

const dir = fileURLToPath(new URL('../../ultimates/', import.meta.url));
const manifest = JSON.parse(readFileSync(`${dir}manifest.json`, 'utf8')) as {
  frameSize: [number, number];
  heroes: Record<string, { spellName: string; phases: Record<string, { file: string; frames: number; anchor: [number, number]; loop: boolean; width: number; height: number }> }>;
};

/** Canvas size from the VP8X chunk libwebp writes for an image with alpha. */
function canvasOf(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  expect(bytes.toString('latin1', 8, 16)).toBe('WEBPVP8X');
  return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
}

describe('ultimateManifest constants', () => {
  it('match ui/ultimates/manifest.json and the pixel size of all 55 files', () => {
    expect(manifest.frameSize).toEqual([ULTIMATE_FRAME.width, ULTIMATE_FRAME.height]);
    expect(Object.keys(manifest.heroes).sort()).toEqual([...HERO_IDS].sort());
    for (const heroId of HERO_IDS) {
      expect(manifest.heroes[heroId]?.spellName).toBe(ULTIMATE_NAMES[heroId]);
      for (const phase of ULTIMATE_PHASES) {
        const entry = manifest.heroes[heroId]?.phases[phase];
        expect(entry?.file).toBe(`${heroId}-${phase}.webp`);
        expect(entry?.frames).toBe(ULTIMATE_PHASE_FRAMES[phase]);
        expect(entry?.anchor).toEqual([...ULTIMATE_ANCHOR[phase]]);
        expect(entry?.loop).toBe(phase === 'flight');
        expect(canvasOf(`${dir}${entry?.file}`)).toEqual({ width: ULTIMATE_PHASE_FRAMES[phase] * ULTIMATE_FRAME.width, height: ULTIMATE_FRAME.height });
      }
    }
  });

  it('runs the looping flight at 24 fps over exactly the frame count', () => {
    expect(ULTIMATE_FLIGHT_FPS).toBe(24);
    expect((ULTIMATE_PHASE_FRAMES.flight / ULTIMATE_FLIGHT_FPS) * 1_000).toBe(500);
  });

  it('keeps the launch phase at 20 ms a frame or slower for every hero', () => {
    for (const heroId of HERO_IDS) expect(ULTIMATE_TIMING[heroId].launch / ULTIMATE_PHASE_FRAMES.launch).toBeGreaterThanOrEqual(20);
  });

  it('names the 11 Ultimates and returns null for an unknown hero', () => {
    expect(new Set(Object.values(ULTIMATE_NAMES)).size).toBe(11);
    expect(ultimateNameOf('vell')).toBe('Veil Lance');
    expect(ultimateNameOf('newcomer')).toBeNull();
    expect(ultimateNameOf('toString')).toBeNull();
  });

  it('builds the sheet URL below a base that ends in a slash', () => {
    expect(ultimateSheetUrl('/apps/specter-arena/ui/ultimates/', 'vell', 'flight')).toBe('/apps/specter-arena/ui/ultimates/vell-flight.webp');
  });
});
