// SPECTER-SPIKE-ONLY: release entry plus the Three.js developer panel. Built by `vite build --mode spike`, never by the default build.
import { useMemo } from 'react';
import SpecterArenaApp from '../mount.tsx';
import { BlockoutPanel } from './blockout/BlockoutPanel.tsx';
import { HostBlockoutPanel } from './blockout/HostBlockoutPanel.tsx';
import { artFailureForSearch, botLimitForSearch, depthProbeForSearch, heroOverrideForSearch, lightGroundForSearch, navForSearch, treeForSearch } from './blockout/nav/devNav.ts';
import { ThreeSpikePanel } from './ThreeSpikePanel.tsx';
import { readSpikeFlag } from './spikeScene.ts';

/** Named so a measurement harness can mount the panel on its own, without the release app and its host providers. */
export { BlockoutPanel, ThreeSpikePanel };

/** The unchanged release app, plus the panel only while the run-time flag is on. */
export default function SpecterArenaSpikeApp() {
  const heroes = useMemo(() => heroOverrideForSearch(window.location.search), []);
  return (
    <>
      <SpecterArenaApp />
      {readSpikeFlag() ? (
        <>
          <HostBlockoutPanel nav={navForSearch(window.location.search)} botLimit={botLimitForSearch(window.location.search)} heroes={heroes} depthProbe={depthProbeForSearch(window.location.search)} lightGround={lightGroundForSearch(window.location.search)} failArt={artFailureForSearch(window.location.search)} tree={treeForSearch(window.location.search)} />
          <ThreeSpikePanel />
        </>
      ) : null}
    </>
  );
}
