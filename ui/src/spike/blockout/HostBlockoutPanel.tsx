// SPECTER-SPIKE-ONLY: T09 (FP-44). The blockout panel with the approved sprites read through the app's own scene-assets route and cache.
import { useCallback } from 'react';
import { loadSceneArt } from '../../arena/sceneAssetCache.ts';
import { useHostApi } from '../../host/index.ts';
import { BlockoutPanel } from './BlockoutPanel.tsx';
import type { BlockoutPanelProps } from './BlockoutPanel.tsx';

export function HostBlockoutPanel(props: Omit<BlockoutPanelProps, 'loadArt'>) {
  const api = useHostApi();
  const loadArt = useCallback((key: string) => loadSceneArt(api, key), [api]);
  return <BlockoutPanel {...props} loadArt={loadArt} />;
}
