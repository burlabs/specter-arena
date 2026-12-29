import { useId } from 'react';
import type { ReactNode } from 'react';

/**
 * The status emblems (FP-65; FP-67 adds its statuses here). Original drawings: each status has its own outline and its
 * own glyph, so none depends on colour alone. Below 56 px the plain emblem is drawn; from 56 px the winged crest.
 */
export type EmblemStatus = 'approval' | 'question' | 'unknown';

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
