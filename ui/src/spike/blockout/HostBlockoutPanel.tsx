// SPECTER-SPIKE-ONLY: T09 (FP-44). The blockout panel with the approved sprites read through the app's own scene-assets route and cache.
import { useCallback } from 'react';
import { loadSceneArt } from '../../arena/sceneAssetCache.ts';
import { useHostApi } from '../../host/index.ts';
import { loadHauntedTree } from './props/hauntedTree.ts';
import { BlockoutPanel } from './BlockoutPanel.tsx';
import type { BlockoutPanelProps } from './BlockoutPanel.tsx';

/** Module level, so the panel's effect keeps one renderer across re-renders. */
const loadTree = () => loadHauntedTree();

export function HostBlockoutPanel({ failArt = false, tree = true, ...props }: Omit<BlockoutPanelProps, 'loadArt' | 'loadTree'> & { failArt?: boolean; tree?: boolean }) {
  const api = useHostApi();
  const loadArt = useCallback((key: string) => (failArt ? Promise.reject(new Error(`no art for ${key}`)) : loadSceneArt(api, key)), [api, failArt]);
  return <BlockoutPanel {...props} loadArt={loadArt} loadTree={tree ? loadTree : undefined} />;
}
