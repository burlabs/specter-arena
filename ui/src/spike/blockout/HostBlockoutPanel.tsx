// SPECTER-SPIKE-ONLY: T09 (FP-44). The blockout panel with the approved sprites read through the app's own scene-assets route and cache.
import { useCallback } from 'react';
import { loadSceneArt } from '../../arena/sceneAssetCache.ts';
import { useHostApi } from '../../host/index.ts';
import { BlockoutPanel } from './BlockoutPanel.tsx';
import type { BlockoutPanelProps } from './BlockoutPanel.tsx';

export function HostBlockoutPanel({ failArt = false, ...props }: Omit<BlockoutPanelProps, 'loadArt'> & { failArt?: boolean }) {
  const api = useHostApi();
  const loadArt = useCallback((key: string) => (failArt ? Promise.reject(new Error(`no art for ${key}`)) : loadSceneArt(api, key)), [api, failArt]);
  return <BlockoutPanel {...props} loadArt={loadArt} />;
}
