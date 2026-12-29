import { useId } from 'react';
import type { ReactNode } from 'react';

/**
 * The status emblems (FP-65; FP-67 and FP-70 add theirs here). Original drawings: each status has its own outline and its
 * own glyph, so none depends on colour alone. Below 56 px the plain emblem is drawn; from 56 px the winged crest.
 */
export type EmblemStatus = 'approval' | 'question' | 'unknown' | 'on-watch' | 'running' | 'resting' | 'held' | 'down' | 'lost' | 'done' | 'untracked' | 'gone';

const GLYPH = { fill: 'none', stroke: '#fff', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

interface Drawing {
  name: string;
  meaning: string;
  colour: string;
  outline: string;
  glyph: ReactNode;
}

export const EMBLEMS: Readonly<Record<EmblemStatus, Drawing>> = {
  approval: {
    name: 'Needs approval',
    meaning: 'A tool call is waiting for you',
    colour: '#9b7bff',
    outline: 'M21 4H43L60 21V43L43 60H21L4 43V21Z',
    glyph: (
      <>
        <path d="M32 17V35" {...GLYPH} strokeWidth={6} />
        <circle cx="32" cy="46" r="3.8" fill="#fff" />
      </>
    ),
  },
  question: {
    name: 'Has a question',
    meaning: 'A question is waiting for you',
    colour: '#5b9cff',
    outline: 'M12 6H52Q58 6 58 12V42Q58 48 52 48H38L32 61 26 48H12Q6 48 6 42V12Q6 6 12 6Z',
    glyph: (
      <>
        <path d="M24 20a8 8 0 1 1 11 8q-3 1.5-3 5" {...GLYPH} />
        <circle cx="32" cy="40.5" r="2.8" fill="#fff" />
      </>
    ),
  },
  unknown: {
    name: 'Unknown',
    meaning: 'No recent reading',
    colour: '#a5a0b5',
    outline: 'M32 5 40 9 48 8 51 16 59 22 56 31 60 40 52 46 49 55 40 54 32 60 24 54 15 55 12 46 4 40 8 31 5 22 13 16 16 8 24 9Z',
    glyph: <path d="M17 24q7-6 15 0t15 0M17 33q7-6 15 0t15 0M17 42q7-6 15 0t15 0" {...GLYPH} />,
  },
  'on-watch': {
    name: 'On watch',
    meaning: 'A scheduled job that is waiting for its next run',
    colour: '#5fd6a2',
    outline: 'M32 4 56 12V32C56 46 46 56 32 61 18 56 8 46 8 32V12Z',
    glyph: (
      <>
        <path d="M14 32Q32 15 50 32Q32 49 14 32Z" {...GLYPH} />
        <circle cx="32" cy="32" r="4.5" fill="#fff" />
      </>
    ),
  },
  running: {
    name: 'Running',
    meaning: 'A scheduled job that is running now',
    colour: '#4cc9e0',
    outline: 'M32 3 61 32 32 61 3 32Z',
    glyph: <path d="M35 14 22 35H32L28 50 42 29H32Z" {...GLYPH} />,
  },
  resting: {
    name: 'Resting',
    meaning: 'A scheduled job you paused, or one with no run set',
    colour: '#8f86c9',
    outline: 'M32 4A28 28 0 1 1 31.9 4Z',
    glyph: <path d="M38 17A16 16 0 1 0 47 38 13 13 0 0 1 38 17Z" {...GLYPH} />,
  },
  held: {
    name: 'Held',
    meaning: 'A scheduled job held by a usage limit or a sign-in',
    colour: '#f0b14a',
    outline: 'M16 6H48L61 32 48 58H16L3 32Z',
    glyph: (
      <>
        <path d="M24 30V25a8 8 0 0 1 16 0v5" {...GLYPH} />
        <path d="M21 30H43V46H21Z" {...GLYPH} />
      </>
    ),
  },
  down: {
    name: 'Down',
    meaning: 'A scheduled job whose last run failed; a repeating job will try again',
    colour: '#f0566f',
    outline: 'M10 8 24 4 32 10 42 4 54 8V34L46 40 50 50 32 61 14 50 18 40 10 34Z',
    glyph: (
      <>
        <path d="M20 34V30a12 12 0 0 1 24 0V34H38V42H26V34Z" {...GLYPH} />
        <circle cx="27" cy="30" r="2.6" fill="#fff" />
        <circle cx="37" cy="30" r="2.6" fill="#fff" />
      </>
    ),
  },
  lost: {
    name: 'Lost',
    meaning: 'Crew stopped this job after repeated failures; it stays off until you turn it on',
    colour: '#cf8bab',
    outline: 'M30 3 3 32 30 61 27 40 33 32 27 24Z M34 3 61 32 34 61 37 40 31 32 37 24Z',
    glyph: <path d="M22 22 42 42M42 22 22 42" {...GLYPH} />,
  },
  done: {
    name: 'Done',
    meaning: 'A one-time job that ran',
    colour: '#d9b45b',
    outline: 'M32 4 37 7 43 6 46 11 52 13 52 19 56 24 54 30 56 36 52 40 52 46 46 48 43 54 37 53 32 60 27 53 21 54 18 48 12 46 12 40 8 36 10 30 8 24 12 19 12 13 18 11 21 6 27 7Z',
    glyph: <path d="M19 33 28 42 46 22" {...GLYPH} />,
  },
  untracked: {
    name: 'Untracked',
    meaning: 'A bot you hid',
    colour: '#6fa3c7',
    outline: 'M32 10 47 13 62 32 47 51 32 54 17 51 2 32 17 13Z',
    glyph: <path d="M15 29Q32 43 49 29M21 36 17 42M32 38V45M43 36 47 42" {...GLYPH} />,
  },
  gone: {
    name: 'Gone from Crew',
    meaning: 'A bot Crew no longer lists',
    colour: '#b58a6a',
    outline: 'M12 60V24Q12 4 32 4 52 4 52 24V60L42 54 35 60 28 54 20 60Z',
    glyph: <path d="M35 11 25 25 38 33 28 48" {...GLYPH} />,
  },
};

export const CREST_MIN_PX = 56;

interface Props {
  status: EmblemStatus;
  /** Width in CSS pixels. */
  size: number;
  /** The accessible name; defaults to the status name. Ignored when decorative. */
  title?: string;
  /** Hidden from assistive technology because a label beside it already says the status. */
  decorative?: boolean;
  className?: string;
}

export function StatusEmblem({ status, size, title, decorative = false, className }: Props) {
  const raw = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const rim = `${raw}r`;
  const face = `${raw}f`;
  const drawing = EMBLEMS[status];
  const crest = size >= CREST_MIN_PX;
  const shield = (
    <>
      <path d={drawing.outline} fill="#1a1330" />
      <path d={drawing.outline} fill={`url(#${face})`} stroke={`url(#${rim})`} strokeWidth="3" strokeLinejoin="round" />
      {drawing.glyph}
    </>
  );
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={`sa-emblem sa-emblem--${status}${className === undefined ? '' : ` ${className}`}`}
      data-emblem={status}
      width={size}
      height={crest ? (size * 3) / 4 : size}
      viewBox={crest ? '0 0 128 96' : '-2 -2 68 68'}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? 'true' : undefined}
      aria-label={decorative ? undefined : (title ?? drawing.name)}
      focusable="false"
    >
      <defs>
        <linearGradient id={rim} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset=".45" stopColor="#cbb6ff" />
          <stop offset="1" stopColor="#5d4a94" />
        </linearGradient>
        <linearGradient id={face} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={drawing.colour} />
          <stop offset="1" stopColor={drawing.colour} stopOpacity=".35" />
        </linearGradient>
      </defs>
      {crest ? (
        <>
          <g fill={drawing.colour} fillOpacity=".3" stroke={`url(#${rim})`} strokeWidth="1.6" strokeLinejoin="round">
            <path d="M36 30 4 14 13 34 8 36 19 50 15 53 40 68Z" />
            <path d="M92 30 124 14 115 34 120 36 109 50 113 53 88 68Z" />
          </g>
          <path d="M64 0 70 8 64 16 58 8Z" fill={drawing.colour} stroke={`url(#${rim})`} strokeWidth="1.6" />
          <path d="M50 84 64 94 78 84 64 88Z" fill={drawing.colour} stroke={`url(#${rim})`} strokeWidth="1.4" />
          <svg x="30" y="13" width="68" height="70" viewBox="-2 -2 68 68">
            {shield}
          </svg>
        </>
      ) : (
        shield
      )}
    </svg>
  );
}
