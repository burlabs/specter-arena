// SPECTER-SPIKE-ONLY: T09 labels (FP-44). DOM text that follows each actor's head anchor; decorative, the List and the rail carry the same names.
import { worldToScreen } from '../blockoutCamera.ts';
import type { CameraState, Viewport } from '../blockoutCamera.ts';
import type { ActorAnchor } from './actorLayer.ts';

type Props = { anchors: readonly ActorAnchor[]; camera: CameraState; viewport: Viewport };

export function ActorLabels({ anchors, camera, viewport }: Props) {
  return (
    <div className="specter-arena-actor-labels" data-testid="actor-labels" aria-hidden="true">
      {anchors.map((anchor) => {
        const at = worldToScreen(camera, viewport, anchor.head);
        const visible = at.x >= 0 && at.x <= viewport.width && at.y >= 0 && at.y <= viewport.height;
        if (!visible || (anchor.label === null && !anchor.cue)) return null;
        return (
          <span
            key={anchor.id}
            className={`actor-label actor-label--${anchor.kind}${anchor.selected ? ' is-selected' : ''}${anchor.placeholder ? ' is-placeholder' : ''}`}
            data-actor={anchor.id}
            data-art={anchor.placeholder ? 'placeholder' : 'sprite'}
            style={{ left: Math.round(at.x), top: Math.round(at.y) }}
          >
            {anchor.cue ? <i className="actor-cue">{'\u2726'}</i> : null}
            {anchor.label}
          </span>
        );
      })}
    </div>
  );
}
