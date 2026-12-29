import { setFixtureScenario } from '@kirocrew/app-sdk';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ArenaProps } from '../arena/ArenaLive';
import { ObservatoryPage } from './ObservatoryPage';

const seen = vi.hoisted(() => ({ props: null as ArenaProps | null, truncated: undefined as boolean | undefined }));

vi.mock('../arena/ArenaView', () => ({
  ArenaView: (props: ArenaProps) => {
    seen.props = props;
    return <p>arena stub</p>;
  },
}));
vi.mock('../work/useXp', async (original) => ({
  ...(await original<typeof import('../work/useXp')>()),
  useXp: () => ({ status: 'ready', byBinding: new Map(), truncated: seen.truncated, failure: null, refresh: () => undefined }),
}));

afterEach(() => {
  cleanup();
  seen.props = null;
  seen.truncated = undefined;
});

async function open() {
  setFixtureScenario('default');
  render(<ObservatoryPage />);
  await screen.findByText('arena stub');
}

describe('the Arena XP truncation flag', () => {
  it('passes xp.truncated to the Arena when the XP walk hit its page cap', async () => {
    seen.truncated = true;
    await open();
    expect(seen.props?.xpTruncated).toBe(true);
    expect(seen.props?.xpStatus).toBe('ready');
  });

  it.each([false, undefined])('passes false for a complete walk (%s)', async (truncated) => {
    seen.truncated = truncated;
    await open();
    expect(seen.props?.xpTruncated).toBe(false);
  });
});
