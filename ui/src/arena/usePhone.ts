import { useEffect, useState } from 'react';

/** The one phone rule (FP-68 D-1). `arena.css` repeats it in its one phone block; `usePhone.test.tsx` holds the two equal. */
export const PHONE = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)';

/** Absent in a browser without `matchMedia`, which jsdom is. */
const query = (): MediaQueryList | undefined => (window as Partial<Window>).matchMedia?.(PHONE);

/** True while the window has the phone layout. Turning a phone keeps it true, so nothing remounts. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query();
    const update = () => setPhone(media?.matches ?? false);
    media?.addEventListener('change', update);
    update();
    return () => media?.removeEventListener('change', update);
  }, []);
  return phone;
}
