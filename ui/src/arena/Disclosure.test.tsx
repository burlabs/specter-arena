import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Disclosure } from './Disclosure';

const toggle = (open: boolean) => {
  const details = document.querySelector('details') as HTMLDetailsElement;
  details.open = open;
  fireEvent(details, new Event('toggle'));
};

describe('Disclosure', () => {
  it('is closed and mounts no body until it is first opened', () => {
    const body = vi.fn(() => <p>inside</p>);
    const Body = body;
    render(
      <Disclosure title="More">
        <Body />
      </Disclosure>,
    );
    expect((document.querySelector('details') as HTMLDetailsElement).open).toBe(false);
    expect(body).not.toHaveBeenCalled();
    toggle(true);
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('calls onFirstOpen once, and keeps the body after it is closed', () => {
    const onFirstOpen = vi.fn();
    render(
      <Disclosure title="More" onFirstOpen={onFirstOpen}>
        <p>inside</p>
      </Disclosure>,
    );
    toggle(false);
    expect(onFirstOpen).not.toHaveBeenCalled();
    toggle(true);
    toggle(false);
    toggle(true);
    expect(onFirstOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('opens without an onFirstOpen callback', () => {
    render(
      <Disclosure title="More">
        <p>inside</p>
      </Disclosure>,
    );
    toggle(true);
    expect(screen.getByText('inside')).toBeTruthy();
  });
});
