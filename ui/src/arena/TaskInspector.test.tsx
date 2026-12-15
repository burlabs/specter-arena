import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskItemV1 } from '../contracts/types';
import { TaskInspector } from './TaskInspector';
import { clearSceneArtCache } from './sceneAssetCache';
import { buildSceneModel } from './sceneModel';
import { NOW, botOf, creditedOf, inputsOf, notCreditedOf, openSection, taskOf } from './testData';

const api = vi.hoisted(() => ({ mode: 'FIXTURE', getJson: vi.fn(), postJson: vi.fn() }));
vi.mock('../host', async (original) => ({ ...(await original<typeof import('../host')>()), useHostApi: () => api }));

const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const bot = botOf(1, { displayName: 'Atlas' });
const list = buildSceneModel(inputsOf({ roster: [bot] }));

async function show(task: TaskItemV1) {
  api.getJson.mockResolvedValue(task);
  const view = render(<TaskInspector taskId={task.taskId} headingRef={createRef<HTMLHeadingElement>()} list={list} bots={[bot]} known={undefined} onSelect={vi.fn()} onClose={vi.fn()} />);
  await flush();
  openSection(document.body, 'Task details');
  return view;
}

beforeEach(() => {
  clearSceneArtCache();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  api.getJson.mockReset();
});
afterEach(() => vi.useRealTimers());

const facts = (): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const dt of document.querySelectorAll('dt')) out[dt.textContent ?? ''] = dt.nextElementSibling?.textContent ?? '';
  return out;
};

describe('TaskInspector', () => {
  it('shows the evidence of a credited task and says it was credited automatically', async () => {
    await show(creditedOf(1, bot, { kind: 'worker', runMs: 600_000 }));
    expect(screen.getByRole('heading', { level: 2, name: 'Worker task · 10 min' })).toBeTruthy();
    expect(screen.getByText('Auto-credited when the task ended cleanly.')).toBeTruthy();
    const values = facts();
    expect(values.Kind).toBe('Worker task');
    expect(values['Run time']).toBe('10 min');
    expect(values['Size class']).toBe('Medium, ran 2 to under 15 minutes');
    expect(values['Close-out']).toBe('Credited');
    expect(values['XP credited']).toBe('12 XP (xp-policy-2)');
    expect(values.Policy).toBe('xp-policy-2');
    expect(values.Started).not.toBe('');
    expect(values.Ended).not.toBe(values.Started);
  });

  it('states the XP rule in plain words, including the small award for a short bot turn', async () => {
    await show(creditedOf(1, bot, { kind: 'bot-turn', runMs: 5_000, xpCredited: 3, policyVersion: 'xp-policy-3' }));
    expect(screen.getByText(/3 XP under 60 seconds, for at most 6 short turns per bot per hour\. From 60 seconds, and for every worker task, it is 10 XP plus 1 for each full 2 minutes, at most 30\./)).toBeTruthy();
  });

  it.each([
    ['unknown-terminal', 'Not credited: this task ended in a way the app could not read as a clean end.'],
    ['coverage-gap', 'Not credited: a collection gap overlapped this task.'],
    ['waiting-at-end', 'Not credited: an approval or a question was still pending when it ended.'],
  ] as const)('says why a %s task earned nothing', async (reason, words) => {
    await show(notCreditedOf(1, bot, reason));
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByText('Auto-credited when the task ended cleanly.')).toBeNull();
    expect(facts()['XP credited']).toBe('No XP');
    expect(facts()['Close-out']).toBe('Not credited');
  });

  it('describes an open running task, an open task that is no longer observed, and one that has ended and awaits close-out', async () => {
    const view = await show(taskOf(1, bot));
    expect(screen.getByText('Open: still running. It closes by itself when it ends.')).toBeTruthy();
    expect(facts().Ended).toBe('Still running');
    expect(facts()['XP credited']).toBe('No XP yet');
    view.unmount();
    const second = await show(taskOf(2, bot, { attemptState: 'unknown' }));
    expect(screen.getByText('Open: the app can no longer observe this task, so it cannot be closed yet.')).toBeTruthy();
    expect(facts().Ended).toBe('Not observed');
    second.unmount();
    await show(taskOf(3, bot, { attemptState: 'ended', endedAtMs: NOW - 1_000 }));
    expect(screen.getByText('Open: it has ended and is waiting to be closed out.')).toBeTruthy();
  });

  it('keeps size to run time: the note says it is not progress, health or effort', async () => {
    await show(taskOf(1, bot, { runMs: 1_000_000 }));
    expect(facts()['Size class']).toBe('Large, ran 15 minutes or more');
    expect(screen.getByText('Size follows how long the task has run. It does not show progress, health or remaining effort.')).toBeTruthy();
    expect(screen.getByText('XP follows what the app observed. It is not a check that the outcome was right.')).toBeTruthy();
  });

  it('offers no accept, reject, reopen or other write control', async () => {
    await show(creditedOf(1, bot));
    const inspector = document.body;
    for (const name of [/accept/i, /reject/i, /reopen/i, /submit/i, /block/i, /cancel/i]) expect(within(inspector).queryByRole('button', { name })).toBeNull();
    expect(api.postJson).not.toHaveBeenCalled();
  });

  it('shows the loading heading with the arena label while the evidence is on its way', () => {
    api.getJson.mockReturnValue(new Promise(() => undefined));
    render(<TaskInspector taskId="tsk_1" headingRef={createRef<HTMLHeadingElement>()} list={list} bots={[bot]} known={taskOf(1, bot, { kind: 'bot-turn', runMs: 90_000 })} onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Bot turn · 1 min' })).toBeTruthy();
    expect(screen.getByText('Loading evidence…')).toBeTruthy();
  });

  it('falls back to a plain heading while loading with no known task', () => {
    api.getJson.mockReturnValue(new Promise(() => undefined));
    render(<TaskInspector taskId="tsk_1" headingRef={createRef<HTMLHeadingElement>()} list={list} bots={[bot]} known={undefined} onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Task' })).toBeTruthy();
  });
});

const artBody = (key: string) => ({ key, mediaType: 'image/png', width: 256, height: 256, dataBase64: 'QUJD' });

/** The task answers its own route; a scene-asset route answers `art` (a body, or a rejection for a failed asset). */
async function showFirstScreen(task: TaskItemV1, options: { list?: typeof list; onSelect?: () => void; art?: 'ok' | 'fail' } = {}) {
  const requested: string[] = [];
  api.getJson.mockImplementation((path: string) => {
    if (path.includes('/scene-assets/')) {
      requested.push(path.split('/').pop() ?? '');
      return options.art === 'fail' ? Promise.reject(new Error('no art')) : Promise.resolve(artBody(path.split('/').pop() ?? ''));
    }
    return Promise.resolve(task);
  });
  render(<TaskInspector taskId={task.taskId} headingRef={createRef<HTMLHeadingElement>()} list={options.list ?? list} bots={[bot]} known={undefined} onSelect={options.onSelect ?? vi.fn()} onClose={vi.fn()} />);
  await flush();
  return requested;
}

describe('TaskInspector first screen', () => {
  it('shows the minion art, the title, the state, the Bot and the credited XP, with Task details collapsed', async () => {
    const task = creditedOf(1, bot, { kind: 'worker', runMs: 600_000, xpCredited: 12 });
    const requested = await showFirstScreen(task, { list: buildSceneModel(inputsOf({ roster: [bot], tasks: [task] })) });
    expect(requested).toEqual(['minion-patchling-portrait']);
    expect(document.querySelector('img.sa-arena-minion-art')?.getAttribute('src')).toMatch(/^(blob:|data:image\/png)/);
    expect(screen.getByRole('heading', { level: 2, name: 'Worker task · 10 min' })).toBeTruthy();
    expect(screen.getByText('Credited')).toBeTruthy();
    expect(screen.getByText('12 XP credited')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atlas' })).toBeTruthy();
    const details = document.querySelector('details.sa-arena-disclosure') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(within(details).queryByRole('definition')).toBeNull();
    expect(document.querySelector('dl')).toBeNull();
  });

  it('draws the patchbrute for an encounter-sized minion and the patchling otherwise', async () => {
    const task = taskOf(1, bot);
    const base = buildSceneModel(inputsOf({ roster: [bot], tasks: [task] }));
    const brute = { ...base, enemies: base.enemies.map((enemy) => ({ ...enemy, size: 'encounter' as const })) };
    expect(await showFirstScreen(task, { list: brute })).toEqual(['minion-patchbrute-portrait']);
  });

  it('shows no image and no error when the art is missing or fails', async () => {
    await showFirstScreen(taskOf(1, bot), { art: 'fail' });
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
  });

  it('shows no XP line for a task that was not credited', async () => {
    await showFirstScreen(notCreditedOf(1, bot));
    expect(screen.queryByText(/XP credited/)).toBeNull();
  });

  it('selects the Bot only when its Specter is drawn, and names it as plain text otherwise', async () => {
    const task = creditedOf(1, bot);
    const onSelect = vi.fn();
    const drawn = buildSceneModel(inputsOf({ roster: [bot], tasks: [task] }));
    expect(drawn.specters.map((specter) => specter.bindingId)).toContain(bot.bindingId);
    await showFirstScreen(task, { list: drawn, onSelect });
    fireEvent.click(screen.getByRole('button', { name: 'Atlas' }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'specter', bindingId: bot.bindingId });
  });

  it('shows the Bot name as text when the Specter is not drawn', async () => {
    await showFirstScreen(creditedOf(1, bot), { list: buildSceneModel(inputsOf()) });
    expect(screen.queryByRole('button', { name: 'Atlas' })).toBeNull();
    expect(screen.getByText('Atlas')).toBeTruthy();
  });

  it.each([
    ['credited', creditedOf(1, bot)],
    ['open', taskOf(1, bot)],
    ['not-credited', notCreditedOf(1, bot, 'waiting-at-end')],
  ])('uses no acceptance, percentage, HP or damage words in a %s task inspector, closed or open', async (_name, task) => {
    await showFirstScreen(task);
    const text = (): string => document.body.textContent ?? '';
    expect(text()).not.toMatch(/accepted|approved|\d\s?%|\bHP\b|damage|remaining/i);
    openSection(document.body, 'Task details');
    expect(text()).not.toMatch(/accepted|approved|\d\s?%|\bHP\b|damage/i);
  });
});
