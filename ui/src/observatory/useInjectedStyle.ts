import { useLayoutEffect } from 'react';
import css from './observatory.css?inline';

/** One scoped <style>, removed on unmount. useLayoutEffect so the first paint is styled. */
export function useStyleElement(attribute: string, text: string): void {
  useLayoutEffect(() => {
    const element = document.createElement('style');
    element.setAttribute(attribute, '');
    element.textContent = text;
    document.head.appendChild(element);
    return () => {
      element.remove();
    };
  }, [attribute, text]);
}

export function useInjectedStyle(): void {
  useStyleElement('data-specter-arena', css);
}
