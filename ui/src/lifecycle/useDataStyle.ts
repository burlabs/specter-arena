import { useStyleElement } from '../observatory/useInjectedStyle';
import css from './data.css?inline';

/** One scoped <style> for the Data tab, removed on unmount. A separate attribute keeps the other style counts unchanged. */
export function useDataStyle(): void {
  useStyleElement('data-specter-arena-data', css);
}
