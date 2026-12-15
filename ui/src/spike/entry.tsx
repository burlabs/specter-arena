// SPECTER-SPIKE-ONLY: release entry plus the Three.js developer panel. Built by `vite build --mode spike`, never by the default build.
import SpecterArenaApp from '../mount.tsx';
import { ThreeSpikePanel } from './ThreeSpikePanel.tsx';
import { readSpikeFlag } from './spikeScene.ts';

/** The unchanged release app, plus the panel only while the run-time flag is on. */
export default function SpecterArenaSpikeApp() {
  return (
    <>
      <SpecterArenaApp />
      {readSpikeFlag() ? <ThreeSpikePanel /> : null}
    </>
  );
}
