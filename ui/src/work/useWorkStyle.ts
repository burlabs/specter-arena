import { useStyleElement } from '../observatory/useInjectedStyle';
import css from './work.css?inline';

/** One scoped <style> for the Work views, removed on unmount. A separate attribute keeps the other style counts unchanged. */
export function useWorkStyle(): void {
  useStyleElement('data-specter-arena-work', css);
}
