export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 넓이를 값에 비례하게, 되도록 네모반듯하게 나눈다 (squarified treemap). 값은 큰 순으로 들어온다 */
export function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0);
  const out: Rect[] = [];
  if (!(total > 0) || box.w <= 0 || box.h <= 0) return values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
  const areas = values.map((v) => (v / total) * box.w * box.h);
  let { x, y, w, h } = box;
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(w, h);
    let sum = areas[i];
    let j = i + 1;
    let worst = ratio(areas[i], areas[i], sum, side);
    while (j < areas.length) {
      const next = ratio(areas[i], areas[j], sum + areas[j], side);
      if (next > worst) break;
      worst = next;
      sum += areas[j++];
    }
    const thick = side > 0 ? sum / side : 0;
    let at = 0;
    for (let k = i; k < j; k++) {
      const len = thick > 0 ? areas[k] / thick : 0;
      out.push(w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick });
      at += len;
    }
    if (w >= h) {
      x += thick;
      w = Math.max(0, w - thick);
    } else {
      y += thick;
      h = Math.max(0, h - thick);
    }
    i = j;
  }
  return out;
}

const ratio = (max: number, min: number, sum: number, side: number) => Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
