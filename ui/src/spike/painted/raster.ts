// SPECTER-SPIKE-ONLY: mask tools for the painted-map bake (FP-45). Pure typed-array code; the bake and the tests share it.
export type Poly = readonly (readonly [number, number])[];
export type Run = { x: number; y0: number; y1: number };

/** Even-odd scanline fill at pixel centres. */
export function rasterPolygon(poly: Poly, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  if (poly.length < 3) return out;
  const ys = poly.map((p) => p[1]);
  const yStart = Math.max(0, Math.floor(Math.min(...ys)));
  const yEnd = Math.min(h - 1, Math.ceil(Math.max(...ys)));
  for (let y = yStart; y <= yEnd; y += 1) {
    const cy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      if ((a[1] <= cy && b[1] > cy) || (b[1] <= cy && a[1] > cy)) xs.push(a[0] + ((cy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k]! - 0.5));
      const to = Math.min(w - 1, Math.ceil(xs[k + 1]! - 0.5) - 1);
      for (let x = from; x <= to; x += 1) out[y * w + x] = 1;
    }
  }
  return out;
}

/** Square-window dilation by radius r (separable). */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask.slice();
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    // two sweeps: nearest set pixel to the left and to the right
    let left = -Infinity;
    for (let x = 0; x < w; x += 1) {
      if (mask[y * w + x]) left = x;
      if (x - left <= r) tmp[y * w + x] = 1;
    }
    let right = Infinity;
    for (let x = w - 1; x >= 0; x -= 1) {
      if (mask[y * w + x]) right = x;
      if (right - x <= r) tmp[y * w + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x += 1) {
    let up = -Infinity;
    for (let y = 0; y < h; y += 1) {
      if (tmp[y * w + x]) up = y;
      if (y - up <= r) out[y * w + x] = 1;
    }
    let down = Infinity;
    for (let y = h - 1; y >= 0; y -= 1) {
      if (tmp[y * w + x]) down = y;
      if (down - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

export function erode(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const inv = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i += 1) inv[i] = mask[i] ? 0 : 1;
  const grown = dilate(inv, w, h, r);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i += 1) out[i] = grown[i] ? 0 : 1;
  return out;
}

/** Closing: fills gaps up to 2r wide, such as the dark seams between a pine's tiers. */
export const closeMask = (mask: Uint8Array, w: number, h: number, r: number): Uint8Array => erode(dilate(mask, w, h, r), w, h, r);

/** Distance in pixels to the nearest set pixel (two-pass chamfer, 1 and sqrt 2). Unreached pixels stay at Infinity. */
export function distanceTo(mask: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h).fill(Infinity);
  const R2 = Math.SQRT2;
  for (let i = 0; i < d.length; i += 1) if (mask[i]) d[i] = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 1);
      if (y > 0) {
        v = Math.min(v, d[i - w]! + 1);
        if (x > 0) v = Math.min(v, d[i - w - 1]! + R2);
        if (x < w - 1) v = Math.min(v, d[i - w + 1]! + R2);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y -= 1) {
    for (let x = w - 1; x >= 0; x -= 1) {
      const i = y * w + x;
      let v = d[i]!;
      if (x < w - 1) v = Math.min(v, d[i + 1]! + 1);
      if (y < h - 1) {
        v = Math.min(v, d[i + w]! + 1);
        if (x < w - 1) v = Math.min(v, d[i + w + 1]! + R2);
        if (x > 0) v = Math.min(v, d[i + w - 1]! + R2);
      }
      d[i] = v;
    }
  }
  return d;
}

/** 8-connected components. Returns labels (0 = background) and each label's pixel count at index = label. */
export function components(mask: Uint8Array, w: number, h: number): { labels: Int32Array; areas: number[] } {
  const labels = new Int32Array(w * h);
  const areas = [0];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || labels[start]) continue;
    const id = areas.length;
    let area = 0;
    labels[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      area += 1;
      const x = i % w;
      const y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !labels[j]) {
            labels[j] = id;
            stack.push(j);
          }
        }
      }
    }
    areas.push(area);
  }
  return { labels, areas };
}

/** Drops components smaller than `minArea` pixels. */
export function removeSmall(mask: Uint8Array, w: number, h: number, minArea: number): Uint8Array {
  const { labels, areas } = components(mask, w, h);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i += 1) if (labels[i] && areas[labels[i]!]! >= minArea) out[i] = 1;
  return out;
}

/** Vertical runs of set pixels in column x, bridging gaps of up to `gap` clear pixels and dropping runs shorter than `minLen`. */
export function columnRuns(mask: Uint8Array, w: number, h: number, x: number, gap: number, minLen: number): Run[] {
  const runs: Run[] = [];
  let y0 = -1;
  let y1 = -1;
  const flush = () => {
    if (y0 >= 0 && y1 - y0 + 1 >= minLen) runs.push({ x, y0, y1 });
    y0 = -1;
  };
  for (let y = 0; y < h; y += 1) {
    if (!mask[y * w + x]) continue;
    if (y0 >= 0 && y - y1 - 1 > gap) flush();
    if (y0 < 0) y0 = y;
    y1 = y;
  }
  flush();
  return runs;
}
