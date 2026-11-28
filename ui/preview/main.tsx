// SPECTER-FIXTURE-ONLY: preview harness entry; built into ui/preview-dist, never ui/dist.
import { createRoot } from 'react-dom/client';
import { FIXTURE_BANNER_TEXT, installHostModules } from '../fixtures/host-modules.ts';
import { REAL_ART, registerRealArt } from '../fixtures/real-art.ts';
import SpecterArenaApp from '../src/mount.tsx';
import { SummonGallery } from './SummonGallery.tsx';

const banner = document.getElementById('fixture-banner');
if (banner) banner.textContent = FIXTURE_BANNER_TEXT;

registerRealArt(REAL_ART);
installHostModules();
const container = document.getElementById('app');
const query = new URLSearchParams(window.location.search);
if (container) {
  createRoot(container).render(
    query.get('scenario') === 'summon-gallery' ? <SummonGallery frame={Math.min(15, Math.max(0, Number(query.get('frame') ?? 8) || 0))} hero={query.get('hero')} /> : <SpecterArenaApp />,
  );
}
