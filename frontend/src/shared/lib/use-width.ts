import { useLayoutEffect, useRef, useState } from "react";

/** 요소의 실제 폭(px). 차트를 화면 폭에 맞춰 그릴 때 쓴다 */
export function useWidth<T extends HTMLElement>() {
  const [ref, size] = useSize<T>();
  return [ref, size.width] as const;
}

/** 요소의 실제 폭·높이(px). 옆 패널 높이에 맞춰 차트를 늘릴 때 쓴다 */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 첫 그림 전에 바로 한 번 재고, 이후 크기가 바뀔 때마다 다시 잰다
    const r = el.getBoundingClientRect();
    setSize({ width: r.width, height: r.height });
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}
