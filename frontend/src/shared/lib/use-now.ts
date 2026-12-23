import { useSyncExternalStore } from "react";

let now: Date | null = null;
const subscribe = (cb: () => void) => {
  const tick = () => {
    now = new Date();
    cb();
  };
  const timer = setInterval(tick, 60_000);
  return () => clearInterval(timer);
};
const read = () => (now ??= new Date());

/** 지금 시각 (1분마다). 서버 렌더에서는 null이라 시각이 든 글자는 마운트 뒤에 채워진다 */
export const useNow = () => useSyncExternalStore(subscribe, read, () => null);
