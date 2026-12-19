// SPECTER-SPIKE-ONLY: release entry plus the Three.js developer panel. Built by `vite build --mode spike`, never by the default build.
import SpecterArenaApp from '../mount.tsx';
import { BlockoutPanel } from './blockout/BlockoutPanel.tsx';
import { ThreeSpikePanel } from './ThreeSpikePanel.tsx';
import { readSpikeFlag } from './spikeScene.ts';

/** Named so a measurement harness can mount the panel on its own, without the release app and its host providers. */
export { BlockoutPanel, ThreeSpikePanel };

/** The unchanged release app, plus the panel only while the run-time flag is on. */
export default function SpecterArenaSpikeApp() {
  return (
    <>
      <SpecterArenaApp />
      {readSpikeFlag() ? (
        <>
          <BlockoutPanel />
          <ThreeSpikePanel />
        </>
      ) : null}
    </>
  );
}
