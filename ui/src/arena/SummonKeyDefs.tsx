export const SUMMON_KEY_FILTER_ID = 'sa-summon-key';

/**
 * Keys the strip's near-black pixels out at draw time. The art has binary alpha and opaque, almost black halos around the glow, so
 * the filter turns luminance into alpha: below about 40/255 a pixel is clear, from about 68/255 up it is opaque. The file is not edited.
 */
export function SummonKeyDefs() {
  return (
    <svg className="sa-summon-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id={SUMMON_KEY_FILTER_ID} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  1.9 6.4 0.65 0 -1.4" />
      </filter>
    </svg>
  );
}
