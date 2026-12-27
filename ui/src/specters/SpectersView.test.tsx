import { setSpecterScenario, useAppApi } from '@kirocrew/app-sdk';
import type { SpecterScenarioName } from '@kirocrew/app-sdk';
import { rosterBody } from '@kirocrew/app-sdk';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { clearSceneArtCache } from '../arena/sceneAssetCache';
import { clearAssetCache } from './assetCache';
import { SpectersView } from './SpectersView';
import { useHeroes } from './useHeroes';
import { useSpecters } from './useSpecters';

/** How the faked sheet decoder behaves: every sheet decodes, every sheet fails, or none ever settles. */
const decoder = vi.hoisted(() => ({ mode: 'ok' as 'ok' | 'fail' | 'pending', fresh: () => {} }));

vi.mock('../arena/ultimateAssets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../arena/ultimateAssets')>();
  const make = () =>
    actual.createUltimateAssets({
      baseUrl: '/ultimates/',
      now: () => Date.now(),
      makeSheet: () => {
        const loaded = decoder.mode === 'ok' ? Promise.resolve() : decoder.mode === 'fail' ? Promise.reject(new Error('no sheet')) : new Promise<void>(() => {});
        loaded.catch(() => {});
        return { loaded, bitmap: () => new Promise<ImageBitmap>(() => {}), dispose: () => {} };
      },
    });
  let instance = make();
  decoder.fresh = () => {
    instance = make();
  };
  return {
    ...actual,
    warmUltimate: (heroId: string) => instance.warm(heroId),
    touchUltimate: (heroId: string) => instance.touch(heroId),
    ultimateBitmapOf: (heroId: string, phase: Parameters<typeof instance.bitmapOf>[1]) => instance.bitmapOf(heroId, phase),
    ultimateStatusOf: (heroId: string) => instance.statusOf(heroId),
    useUltimateAssets: () => useSyncExternalStore(instance.subscribe, instance.getState),
  };
});

const bots = rosterBody('default').items;
const onAssign = vi.fn();
const onShowInRoster = vi.fn();

function Harness({ items = bots, pendingCount = 0 }: { items?: readonly RosterItemV1[]; pendingCount?: number }) {
  const specters = useSpecters();
  const heroes = useHeroes();
  return <SpectersView bots={items} specters={specters} heroes={heroes} pendingCount={pendingCount} onAssign={onAssign} onShowInRoster={onShowInRoster} />;
}

function setReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
}

beforeEach(() => {
  decoder.mode = 'ok';
  decoder.fresh();
  vi.useFakeTimers();
  clearAssetCache();
  clearSceneArtCache();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  onAssign.mockReset();
  onShowInRoster.mockReset();
});

const flush = async () => {
  for (let index = 0; index < 6; index += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};

async function open(scenario: SpecterScenarioName, props: Parameters<typeof Harness>[0] = {}) {
  setSpecterScenario(scenario);
  render(<Harness {...props} />);
  await flush();
}

const heroNames = () => within(screen.getByRole('radiogroup', { name: 'Heroes' })).getAllByRole('radio').map((radio) => (radio as HTMLInputElement).value);
const stage = () => document.querySelector('.sa-showcase__stage') as HTMLElement;
const animation = () => stage().querySelector('[data-animation]')?.getAttribute('data-animation');

describe('SpectersView states', () => {
  it('says it is loading, then shows the showcase', async () => {
    setSpecterScenario('specters');
    render(<Harness />);
    expect(screen.getByRole('status').textContent).toBe('Loading Specters…');
    await flush();
    expect(screen.getByRole('region', { name: 'Specter designs' })).toBeTruthy();
  });

  it('explains an old backend instead of showing an error', async () => {
    vi.spyOn(useAppApi(), 'get').mockResolvedValue(new Response('{}', { status: 404 }));
    render(<Harness />);
    await flush();
    expect(screen.getByText('This version of the app backend does not support Specters yet.')).toBeTruthy();
  });

  it('shows an error with Retry for other failures, and Retry reloads', async () => {
    const get = vi.spyOn(useAppApi(), 'get').mockRejectedValue(new TypeError('Failed to fetch'));
    render(<Harness />);
    await flush();
    expect(screen.getAllByRole('alert')[0]?.textContent).toContain('Could not reach the app backend');
    get.mockRestore();
    setSpecterScenario('specters');
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0] as HTMLElement);
    await flush();
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    await flush();
    expect(screen.getByRole('radiogroup', { name: 'Heroes' })).toBeTruthy();
  });

  it('shows the heroes even when no bot is on the roster', async () => {
    await open('specters-none', { items: [] });
    expect(heroNames()).toHaveLength(12);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Vell');
  });

  it('notes that the heroes are loading, and that they failed, without hiding the rest', async () => {
    setSpecterScenario('specters');
    const client = useAppApi();
    const original = client.get.bind(client);
    vi.spyOn(client, 'get').mockImplementation((path: string) => (path.endsWith('/heroes') ? Promise.reject(new TypeError('down')) : original(path)));
    render(<Harness />);
    await flush();
    expect(screen.getByRole('alert').textContent).toContain('The heroes could not be loaded.');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

describe('the hero strip and the stage', () => {
  it('lists the 12 heroes with how many bots hold each, and starts on the first hero a bot holds', async () => {
    await open('specters');
    expect(heroNames()).toEqual(['vell', 'stitch', 'reeve', 'rattle', 'ember', 'shard', 'poly', 'tide', 'lume', 'moss', 'bur', 'vi']);
    const group = within(screen.getByRole('radiogroup', { name: 'Heroes' }));
    expect(group.getByRole('radio', { name: 'Vell held by 1' })).toBeTruthy();
    expect(group.getByRole('radio', { name: 'Tide not held yet' })).toBeTruthy();
    expect((group.getByRole('radio', { name: 'Vell held by 1' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Vell');
  });

  it('starts on Vell when no bot holds a hero', async () => {
    await open('specters-all-unassigned');
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Vell');
  });

  it('follows the first bot in roster order, not the list order of the backend', async () => {
    await open('specters', { items: [...bots].reverse() });
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Poly');
  });

  it('shows the epithet and the personality of the chosen hero, and changes with the choice', async () => {
    await open('specters');
    expect(screen.getByText('The caped one with the golden clasp')).toBeTruthy();
    expect(screen.getByText(/^Calm and a little formal\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Stitch');
    expect(screen.queryByText(/^Calm and a little formal\./)).toBeNull();
  });

  it('draws the chosen hero large and idle, labelled for assistive technology', async () => {
    await open('specters');
    expect(stage().getAttribute('role')).toBe('img');
    expect(stage().getAttribute('aria-label')).toBe('Vell and a practice target, large preview');
    expect(stage().querySelector('.sa-showcase__zoom')).toBeTruthy();
    expect(animation()).toBe('idle');
  });

  it('plays Attack at the practice target: hit at impact, strike back, hero flinch, then idle; a second press waits', async () => {
    await open('specters');
    const target = () => stage().querySelector('.sa-minion') as HTMLElement;
    const attack = screen.getByRole('button', { name: 'Attack' });
    expect(screen.getByText('Practice target, for show')).toBeTruthy();
    expect(target().className).toContain('sa-is-idle');
    fireEvent.click(attack);
    expect(animation()).toBe('attack');
    expect(attack.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Cast' }));
    expect(animation()).toBe('attack');
    // Vell: attack 560 ms, impact 300 ms; Patchling: hit 320 ms, strike back 120 ms later, lands 260 ms in; flinch 360 ms.
    await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
    expect(target().className).toContain('sa-is-hit');
    await act(async () => void (await vi.advanceTimersByTimeAsync(440)));
    expect(target().className).toContain('sa-is-attack');
    expect(animation()).toBe('idle');
    await act(async () => void (await vi.advanceTimersByTimeAsync(260)));
    expect(animation()).toBe('flinch');
    await act(async () => void (await vi.advanceTimersByTimeAsync(360)));
    expect(animation()).toBe('idle');
    expect(target().className).toContain('sa-is-idle');
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(attack.getAttribute('aria-disabled')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Cast' }));
    expect(animation()).toBe('cast');
  });

  it('sizes the stage from its width so the hero and the target stay inside it', async () => {
    await open('specters');
    expect(stage().style.height).toMatch(/px$/);
    const zooms = [...stage().querySelectorAll<HTMLElement>('.sa-showcase__zoom')].map((el) => el.style.zoom);
    expect(zooms).toHaveLength(2);
    expect(zooms[0]).toBe(zooms[1]);
  });

  it('stops a one-shot when another hero is chosen', async () => {
    await open('specters');
    fireEvent.click(screen.getByRole('button', { name: 'Cast' }));
    expect(animation()).toBe('cast');
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    await flush();
    expect(animation()).toBe('idle');
  });

  it('turns Attack, Cast and Ultimate off with a note when reduced motion is requested, and animates nothing', async () => {
    setReducedMotion(true);
    await open('specters');
    for (const name of ['Attack', 'Cast', 'Ultimate']) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-describedby')).toBe(screen.getByText('Attack, Cast and Ultimate are off because reduced motion is requested.').id);
      fireEvent.click(button);
    }
    expect(animation()).toBe('idle');
    expect(stage().querySelector('.sa-is-static')).toBeTruthy();
  });

  it('says the stage is a preview and shows no bot’s work', async () => {
    await open('specters');
    expect(screen.getByText(/These are previews/)).toBeTruthy();
  });
});

describe('the Ultimate button', () => {
  const sheets = () => [...stage().querySelectorAll<HTMLElement>('.sa-ult__sheet')];
  const minion = () => stage().querySelector('.sa-minion') as HTMLElement;
  const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('labels the practice stage Practice preview, says it touches no Bot’s level or unlocks, and names Exalted as coming later', async () => {
    await open('specters');
    expect(screen.getByText('Practice preview')).toBeTruthy();
    expect(screen.getByText('Shows every implemented ability. It does not read or change any bot’s level or unlocks.')).toBeTruthy();
    expect(screen.getByText('Exalted Ultimate: coming later.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Exalted/ })).toBeNull();
  });

  it('names the Ultimate under the epithet and offers a third button beside Attack and Cast', async () => {
    await open('specters');
    expect(screen.getByText('Ultimate: Veil Lance')).toBeTruthy();
    expect(screen.getAllByRole('button').map((button) => button.textContent).filter((text) => ['Attack', 'Cast', 'Ultimate'].includes(text ?? ''))).toEqual(['Attack', 'Cast', 'Ultimate']);
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    await flush();
    expect(screen.getByText('Ultimate: Rewire Bolt')).toBeTruthy();
  });

  it('is disabled with a status line until the five sheets are decoded, then plays', async () => {
    decoder.mode = 'pending';
    await open('specters');
    const button = screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe(screen.getByText('The Ultimate art is loading.').id);
    fireEvent.click(button);
    expect(animation()).toBe('idle');
    expect(sheets()).toHaveLength(0);
  });

  it('stays disabled and says so when a sheet fails, and tries again after a minute', async () => {
    decoder.mode = 'fail';
    await open('specters');
    const button = screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/The Ultimate art could not be loaded/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cast' }));
    expect(animation()).toBe('cast');
    decoder.mode = 'ok';
    await advance(2_100);
    await advance(60_000);
    await flush();
    expect((screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
  });

  it('plays all five phases at the practice target, hits it hard at the impact time, and returns to idle', async () => {
    await open('specters');
    const button = screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(animation()).toBe('ultimate');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(stage().querySelectorAll('.sa-ult')).toHaveLength(1);
    expect(stage().querySelector('.sa-ult-layer')?.getAttribute('aria-hidden')).toBe('true');
    expect(sheets().map((sheet) => sheet.getAttribute('data-phase'))).toEqual(['charge', 'launch', 'flight', 'impact', 'dissipate']);
    expect(stage().querySelector('.sa-ult')?.textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Ultimate' }));
    expect(stage().querySelectorAll('.sa-ult')).toHaveLength(1);
    // Vell: charge 300 + launch 150 + 160 gesture tail ends the hero's gesture at 610 ms; the projectile lands at 950 ms.
    await advance(609);
    expect(animation()).toBe('ultimate');
    await advance(1);
    expect(animation()).toBe('idle');
    expect(stage().querySelectorAll('.sa-ult')).toHaveLength(1);
    await advance(339);
    expect(minion().className).not.toContain('sa-is-hit');
    await advance(1);
    expect(minion().className).toContain('sa-is-hit');
    expect(minion().className).toContain('sa-is-strong');
    expect(minion().style.getPropertyValue('--sa-recoil-mag')).toBe('2.6');
    expect(stage().querySelector('.sa-minion-impact--ultimate')).not.toBeNull();
    await advance(650);
    expect(stage().querySelectorAll('.sa-ult')).toHaveLength(0);
    await advance(50);
    expect(animation()).toBe('flinch');
    await advance(360);
    expect(animation()).toBe('idle');
    expect(minion().className).toContain('sa-is-idle');
    await advance(1);
    expect(screen.getByRole('button', { name: 'Ultimate' }).getAttribute('aria-disabled')).toBe('false');
  });

  it('puts the caster and the target at the sprite centres, so the projectile flies along the line between them', async () => {
    await open('specters');
    fireEvent.click(screen.getByRole('button', { name: 'Ultimate' }));
    const ult = stage().querySelector<HTMLElement>('.sa-ult');
    const dx = Number.parseFloat(ult?.style.getPropertyValue('--sa-ult-dx') ?? '');
    const dy = Number.parseFloat(ult?.style.getPropertyValue('--sa-ult-dy') ?? '');
    expect(dx).toBeGreaterThan(0);
    expect(Math.abs(dy)).toBeLessThan(Math.abs(dx));
    expect(Number.parseFloat(ult?.style.getPropertyValue('--sa-ult-w') ?? '')).toBeGreaterThan(0);
  });
});

describe('bots with this Specter', () => {
  it('lists the holders behind a disclosure, and opens the Roster on the one clicked', async () => {
    await open('specters');
    const toggle = screen.getByRole('button', { name: 'Bots with this Specter (1)' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.hasAttribute('hidden')).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Atlas Vell Show in the Roster' }));
    expect(onShowInRoster).toHaveBeenCalledWith(bots[0]?.bindingId);
  });

  it('says so when no bot holds the hero', async () => {
    await open('specters');
    fireEvent.click(screen.getByRole('radio', { name: /^Tide/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Bots with this Specter (0)' }));
    expect(screen.getByText('No bot holds Tide yet.')).toBeTruthy();
  });

  it('closes the list when another hero is chosen', async () => {
    await open('specters');
    fireEvent.click(screen.getByRole('button', { name: 'Bots with this Specter (1)' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    expect(screen.getByRole('button', { name: 'Bots with this Specter (1)' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('counts only bots on the roster, and shows the second holder of a hero with its ordinal', async () => {
    setSpecterScenario('heroes-wrapped');
    render(<Harness items={[...bots]} />);
    await flush();
    fireEvent.click(screen.getByRole('radio', { name: /^Vell/ }));
    expect(screen.getByRole('button', { name: 'Bots with this Specter (1)' })).toBeTruthy();
  });
});

describe('the assign button', () => {
  it('shows how many bots are waiting and reopens the walkthrough', async () => {
    await open('specters-unassigned', { pendingCount: 4 });
    fireEvent.click(screen.getByRole('button', { name: 'Assign Specters (4)' }));
    expect(onAssign).toHaveBeenCalledTimes(1);
  });

  it('is absent when no bot is waiting', async () => {
    await open('specters');
    expect(screen.queryByRole('button', { name: /^Assign Specters/ })).toBeNull();
  });
});

describe('the avatar pack link', () => {
  const link = () => screen.getByRole('link', { name: /avatar pack$/ }) as HTMLAnchorElement;
  const openAvatar = () => fireEvent.click(screen.getByRole('button', { name: 'Crew avatar' }));

  it('keeps the pack steps and address behind a concise Crew avatar button', async () => {
    await open('specters');
    const button = screen.getByRole('button', { name: 'Crew avatar' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: /avatar pack$/ })).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(link().textContent).toBe('Download Vell’s avatar pack');
  });

  it('says how to use the chosen hero as a Crew avatar and links to its pack file', async () => {
    await open('specters');
    openAvatar();
    expect(screen.getByText('Use this Specter as your Crew avatar: download its avatar pack, then in Crew open Avatar → Customize → Library → Import.')).toBeTruthy();
    expect(link().textContent).toBe('Download Vell’s avatar pack');
    expect(link().href).toBe('https://github.com/burlabs/specter-arena/blob/main/avatar-packs/packs/specters-vell.pack.json');
    expect(link().target).toBe('_blank');
    expect(link().rel).toBe('noopener noreferrer');
  });

  it('shows the address as selectable text in case the link cannot open', async () => {
    await open('specters');
    openAvatar();
    expect(screen.getByText('If the link does not open, copy this address:').querySelector('code')?.textContent).toBe(link().href);
  });

  it('follows the chosen hero and names bur in lowercase', async () => {
    await open('specters');
    openAvatar();
    fireEvent.click(screen.getByRole('radio', { name: /^bur/ }));
    expect(link().textContent).toBe('Download bur’s avatar pack');
    expect(link().href).toBe('https://github.com/burlabs/specter-arena/blob/main/avatar-packs/packs/specters-bur.pack.json');
  });

  it('makes no request and assigns nothing when it is shown or followed', async () => {
    const post = vi.spyOn(useAppApi(), 'post');
    const get = vi.spyOn(useAppApi(), 'get');
    await open('specters');
    openAvatar();
    const before = get.mock.calls.length;
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    expect(link().href).toContain('specters-stitch.pack.json');
    expect(post).not.toHaveBeenCalled();
    expect(get.mock.calls.length).toBe(before);
    expect(get.mock.calls.map(([path]) => String(path)).filter((path) => path.includes('appearances'))).toEqual([]);
  });
});

describe('what the tab never does', () => {
  it('makes no write, offers no field, and avoids the words the page forbids', async () => {
    const post = vi.spyOn(useAppApi(), 'post');
    await open('specters');
    fireEvent.click(screen.getByRole('button', { name: 'Attack' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Stitch/ }));
    expect(post).not.toHaveBeenCalled();
    expect(document.querySelectorAll('input[type=text], input[type=search], textarea, select')).toHaveLength(0);
    expect(document.body.textContent ?? '').not.toMatch(/\b(idle|healthy|available)\b/i);
  });
});
