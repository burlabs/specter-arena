import { setSceneAssetsFailing } from '@kirocrew/app-sdk';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedSpecter } from './AnimatedSpecter';
import { clearSceneArtCache } from './sceneAssetCache';

beforeEach(() => clearSceneArtCache());
afterEach(() => setSceneAssetsFailing(false));

const sprite = (container: HTMLElement) => container.querySelector<HTMLElement>('.sa-hero');

describe('AnimatedSpecter', () => {
  it('draws the sprite as an img when it is ready', async () => {
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" />);
    expect(container.querySelector('.sa-token__placeholder')).not.toBeNull();
    await waitFor(() => expect(container.querySelector('img.sa-hero__img')).not.toBeNull());
    const image = container.querySelector('img.sa-hero__img');
    expect(image?.getAttribute('alt')).toBe('');
    expect(image?.getAttribute('src')).toMatch(/^(?:blob:|data:image\/png;base64,)/);
    expect(container.querySelector('.sa-token__placeholder')).toBeNull();
  });

  it('shows the initials while loading and when the fetch fails', async () => {
    setSceneAssetsFailing(true);
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" />);
    expect(container.querySelector('.sa-token__placeholder')?.getAttribute('data-initials')).toBe('V');
    await act(async () => undefined);
    expect(container.querySelector('.sa-hero')).toBeNull();
    expect(container.querySelector('.sa-token__placeholder')?.getAttribute('data-initials')).toBe('V');
  });

  it('idles only when animate is true', async () => {
    const moving = render(<AnimatedSpecter heroId="vell" animate initials="V" />);
    await waitFor(() => expect(sprite(moving.container)).not.toBeNull());
    expect(sprite(moving.container)?.className).toContain('sa-is-animated');
    const still = render(<AnimatedSpecter heroId="vell" animate={false} initials="V" />);
    await waitFor(() => expect(sprite(still.container)).not.toBeNull());
    expect(sprite(still.container)?.className).toContain('sa-is-static');
    expect(sprite(still.container)?.className).not.toContain('sa-is-animated');
  });

  it('pivots on the hero anchor and uses the hero idle length', async () => {
    const { container } = render(<AnimatedSpecter heroId="ember" animate initials="E" />);
    await waitFor(() => expect(sprite(container)).not.toBeNull());
    expect(sprite(container)?.style.getPropertyValue('--sa-ax')).toBe('0.56244721');
    expect(sprite(container)?.style.getPropertyValue('--sa-idle-ms')).toBe('1450ms');
    expect(sprite(container)?.style.transformOrigin).toBe('56.24% 90.04%');
    expect(sprite(container)?.className).toContain('sa-hero--ember');
  });

  it('keeps the initials for a hero id whose art the backend does not serve', async () => {
    const { container } = render(<AnimatedSpecter heroId="newcomer" animate initials="N" />);
    await act(async () => undefined);
    expect(sprite(container)).toBeNull();
    expect(container.querySelector('.sa-token__placeholder')).not.toBeNull();
  });

  it('is hidden from assistive technology', async () => {
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" />);
    await waitFor(() => expect(sprite(container)).not.toBeNull());
    expect(sprite(container)?.getAttribute('aria-hidden')).toBe('true');
  });

  it('plays an attack or a cast with its effect layer only while animate is true', async () => {
    const attack = render(<AnimatedSpecter heroId="vell" animate animation="attack" angle={-20} flip={-1} initials="V" />);
    await waitFor(() => expect(sprite(attack.container)).not.toBeNull());
    expect(sprite(attack.container)?.className).toContain('sa-is-attack');
    expect(sprite(attack.container)?.className).not.toContain('sa-is-idle');
    expect(attack.container.querySelector('.sa-fx-vell-wave')).not.toBeNull();
    const fx = attack.container.querySelector<HTMLElement>('.sa-hero__fx');
    expect(fx?.style.getPropertyValue('--sa-fx-angle')).toBe('-20.0deg');
    expect(fx?.style.getPropertyValue('--sa-fx-flip')).toBe('-1');
    const cast = render(<AnimatedSpecter heroId="vell" animate animation="cast" initials="V" />);
    await waitFor(() => expect(cast.container.querySelector('.sa-fx-vell-ward')).not.toBeNull());
    expect(sprite(cast.container)?.className).toContain('sa-is-cast');
    const still = render(<AnimatedSpecter heroId="vell" animate={false} animation="attack" initials="V" />);
    await waitFor(() => expect(sprite(still.container)).not.toBeNull());
    expect(sprite(still.container)?.className).toContain('sa-is-idle');
    expect(sprite(still.container)?.className).toContain('sa-is-static');
    expect(still.container.querySelector('.sa-hero__fx')).toBeNull();
  });

  it('mounts Vi\'s Quill Dart and Slipstream layers only while animate is true, and never mirrors the sprite', async () => {
    const attack = render(<AnimatedSpecter heroId="vi" animate animation="attack" angle={-20} flip={-1} initials="V" />);
    await waitFor(() => expect(sprite(attack.container)).not.toBeNull());
    expect(attack.container.querySelector('.sa-fx-vi-quill')).not.toBeNull();
    expect(attack.container.querySelector<HTMLElement>('.sa-hero__fx')?.style.getPropertyValue('--sa-fx-flip')).toBe('-1');
    expect(sprite(attack.container)?.style.transform).toBe('');
    const cast = render(<AnimatedSpecter heroId="vi" animate animation="cast" initials="V" />);
    await waitFor(() => expect(cast.container.querySelector('.sa-fx-vi-slipstream')).not.toBeNull());
    const still = render(<AnimatedSpecter heroId="vi" animate={false} animation="cast" initials="V" />);
    await waitFor(() => expect(sprite(still.container)).not.toBeNull());
    expect(still.container.querySelector('.sa-hero__fx')).toBeNull();
    expect(sprite(still.container)?.className).toContain('sa-is-static');
  });

  it('flinches away from the minion with no effect layer, and stays idle when motion is off', async () => {
    const flinch = render(<AnimatedSpecter heroId="vell" animate animation="flinch" flip={-1} initials="V" />);
    await waitFor(() => expect(sprite(flinch.container)).not.toBeNull());
    expect(sprite(flinch.container)?.className).toContain('sa-is-flinch');
    expect(sprite(flinch.container)?.style.getPropertyValue('--sa-flinch')).toBe('1');
    expect(flinch.container.querySelector('.sa-hero__fx')).toBeNull();
    const still = render(<AnimatedSpecter heroId="vell" animate={false} animation="flinch" initials="V" />);
    await waitFor(() => expect(sprite(still.container)).not.toBeNull());
    expect(sprite(still.container)?.className).toContain('sa-is-idle');
  });

  it('stays idle for a hero with no combat timing', async () => {
    const { container } = render(<AnimatedSpecter heroId="newcomer" animate animation="attack" initials="N" />);
    await act(async () => undefined);
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
  });
});

describe('AnimatedSpecter ultimate', () => {
  it('plays the gesture with its charge and launch times and the direction away from the target, and draws no in-sprite layer', async () => {
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" animation="ultimate" flip={-1} />);
    await waitFor(() => expect(sprite(container)).not.toBeNull());
    const hero = sprite(container);
    expect(hero?.className).toContain('sa-is-ultimate');
    expect(hero?.getAttribute('data-animation')).toBe('ultimate');
    expect(hero?.style.getPropertyValue('--sa-ult-charge')).toBe('300ms');
    expect(hero?.style.getPropertyValue('--sa-ult-launch')).toBe('150ms');
    expect(hero?.style.getPropertyValue('--sa-ult-dir')).toBe('-1');
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
  });

  it('stays idle when animation is off or the hero has no timing, and sets no gesture variables for other moves', async () => {
    const off = render(<AnimatedSpecter heroId="vell" animate={false} initials="V" animation="ultimate" />);
    await waitFor(() => expect(sprite(off.container)).not.toBeNull());
    expect(sprite(off.container)?.getAttribute('data-animation')).toBe('idle');
    const attack = render(<AnimatedSpecter heroId="vell" animate initials="V" animation="attack" />);
    await waitFor(() => expect(sprite(attack.container)).not.toBeNull());
    expect(sprite(attack.container)?.style.getPropertyValue('--sa-ult-charge')).toBe('');
  });
});

describe('AnimatedSpecter summoning', () => {
  const slot = { bindingId: 'bnd_a', startMs: Date.now() + 500, endMs: Date.now() + 1780 };

  it('draws the summon and no combat layer while one is playing, even when an attack is asked for', async () => {
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" animation="attack" summon={slot} />);
    await waitFor(() => expect(sprite(container)).not.toBeNull());
    const hero = sprite(container);
    expect(hero?.className).toContain('sa-is-summoning');
    expect(hero?.getAttribute('data-animation')).toBe('idle');
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
    expect(container.querySelectorAll('.sa-hero__summon')).toHaveLength(1);
    expect(container.querySelector('.sa-hero__summon')?.getAttribute('data-summon')).toBe('bnd_a');
  });

  it('calls onSummonEnd with the Specter id when the effect ends', async () => {
    const onSummonEnd = vi.fn();
    const { container } = render(<AnimatedSpecter heroId="vell" animate initials="V" summon={slot} onSummonEnd={onSummonEnd} />);
    await waitFor(() => expect(container.querySelector('.sa-hero__summon')).not.toBeNull());
    for (const type of ['animationend', 'webkitAnimationEnd']) {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, 'animationName', { value: 'sa-arena-summon-frames' });
      container.querySelector('.sa-hero__summon')?.dispatchEvent(event);
    }
    expect(onSummonEnd).toHaveBeenCalledExactlyOnceWith('bnd_a');
  });

  it('draws nothing of it when animation is off or no summon is given, and plays an attack as before', async () => {
    const off = render(<AnimatedSpecter heroId="vell" animate={false} initials="V" summon={slot} />);
    await waitFor(() => expect(sprite(off.container)).not.toBeNull());
    expect(off.container.querySelector('.sa-hero__summon')).toBeNull();
    expect(sprite(off.container)?.className).not.toContain('sa-is-summoning');
    const none = render(<AnimatedSpecter heroId="vell" animate initials="V" animation="attack" />);
    await waitFor(() => expect(sprite(none.container)).not.toBeNull());
    expect(none.container.querySelector('.sa-hero__summon')).toBeNull();
    expect(sprite(none.container)?.getAttribute('data-animation')).toBe('attack');
    expect(none.container.querySelector('.sa-hero__fx')).not.toBeNull();
  });
});
