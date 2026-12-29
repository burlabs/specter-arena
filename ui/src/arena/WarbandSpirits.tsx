import type { WarbandMemberV1 } from '../contracts/types';
import { EYES, STATES } from './warbands';

/**
 * The helpers of one Specter: small hooded flames on an arc at its feet, five at most. Decorative and never a target: the
 * token's accessible name and the inspector carry the totals. "+N" is drawn by CSS, so the token's visible text stays its
 * printed name. 96 drawing units are one hero size.
 */
export function WarbandSpirits({ members }: { members: readonly WarbandMemberV1[] }) {
  const all = STATES.flatMap((state) => members.filter((member) => member.state === state && EYES[state] !== null));
  const drawn = all.slice(0, 5);
  const more = all.length - drawn.length;
  return all.length === 0 ? null : (
    <span className="sa-warband" aria-hidden="true" data-more={more ? `+${more}` : ''}>
      <svg viewBox="0 0 96 96" overflow="visible">
        {drawn.map(({ memberId, state }, index) => {
          const x = (2 * index + 1) / drawn.length - 1;
          return <path key={memberId} data-spirit={state} d={`M-20 24V6Q-20-10 0-25 20-10 20 6V24L12 18 6 25 0 19-6 25-12 18Z${EYES[state]}`} transform={`translate(${150 * x} ${53 - 53 * x * x})`} />;
        })}
      </svg>
    </span>
  );
}
