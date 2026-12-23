import type { CrewId } from "@atlas/contracts";
import type { ReactNode } from "react";

/** 동물마다 정해진 이름과 색. 색은 차트 선과 얼굴 바탕에 쓴다. 순위가 바뀌어도 색은 그대로다 */
export const ANIMAL: Record<CrewId, { name: string; line: string; ground: string }> = {
  cheetah: { name: "치타", line: "#D9930F", ground: "#FFE3A3" },
  eagle: { name: "독수리", line: "#3F6FB5", ground: "#BFD6F2" },
  fox: { name: "여우", line: "#E2602A", ground: "#FFD9C2" },
  frog: { name: "청개구리", line: "#4E9A3F", ground: "#D3EDC0" },
  horse: { name: "경주마", line: "#8C4F2B", ground: "#EBCFB6" },
  goat: { name: "산양", line: "#6F8793", ground: "#CFDEE4" },
  turtle: { name: "거북이", line: "#148C7C", ground: "#BCE6DD" },
  mole: { name: "두더지", line: "#8A5078", ground: "#EBD3E2" },
  meerkat: { name: "미어캣", line: "#B07D3C", ground: "#F5E2BF" },
  sloth: { name: "나무늘보", line: "#5C5F62", ground: "#DDE0D2" },
  owl: { name: "부엉이", line: "#6A54BF", ground: "#D9D1F5" },
};

const INK = "#2A2320";

/** 얼굴 그림 (64×64, 동그라미로 잘린다). 직접 그린 단순한 도형만 쓴다 */
const FACE: Record<CrewId, ReactNode> = {
  cheetah: (
    <>
      <circle cx="16" cy="19" r="7" fill="#D98E1B" />
      <circle cx="48" cy="19" r="7" fill="#D98E1B" />
      <circle cx="16" cy="19" r="3.4" fill={INK} />
      <circle cx="48" cy="19" r="3.4" fill={INK} />
      <path d="M32 13c13 0 20 9 20 20 0 12-9 21-20 21s-20-9-20-21c0-11 7-20 20-20Z" fill="#F2AE35" />
      <ellipse cx="32" cy="45" rx="11.5" ry="8.5" fill="#FFF4DC" />
      <path d="M25 34c-.6 5-2.6 7-3.6 10.500M39 34c.6 5 2.6 7 3.6 10.5" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="24" cy="31" r="3.6" fill={INK} />
      <circle cx="40" cy="31" r="3.6" fill={INK} />
      <circle cx="25.2" cy="29.8" r="1.1" fill="#fff" />
      <circle cx="41.2" cy="29.8" r="1.1" fill="#fff" />
      <path d="M28.5 40h7L32 44Z" fill={INK} />
      <path d="M32 44v3m0 0c-1.5 2-4 2-5 .5M32 47c1.5 2 4 2 5 .5" stroke={INK} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <g fill="#A8620F">
        <circle cx="32" cy="18" r="1.7" />
        <circle cx="26" cy="20.5" r="1.7" />
        <circle cx="38" cy="20.5" r="1.7" />
        <circle cx="32" cy="24" r="1.5" />
        <circle cx="16.5" cy="35" r="1.6" />
        <circle cx="47.5" cy="35" r="1.6" />
        <circle cx="18" cy="41" r="1.4" />
        <circle cx="46" cy="41" r="1.4" />
      </g>
    </>
  ),
  eagle: (
    <>
      <path d="M4 68c0-14 12-21 28-21s28 7 28 21Z" fill="#4B382C" />
      <path d="M32 10c12 0 19 8 19 19 0 7-1 14-4 21l-5-3-4 5-6-4-6 4-4-5-5 3c-3-7-4-14-4-21 0-11 7-19 19-19Z" fill="#FFFFFF" />
      <path d="M17 24.5 28.5 29M47 24.5 35.5 29" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="31.5" r="3.5" fill="#F4B51E" />
      <circle cx="40" cy="31.5" r="3.5" fill="#F4B51E" />
      <circle cx="24.4" cy="31.5" r="1.9" fill={INK} />
      <circle cx="39.6" cy="31.5" r="1.9" fill={INK} />
      <path d="M26 35c3-3.5 9-3.5 12 0 0 5-2.5 8-4 12-.8 2-3.2 2-4 0-1.5-4-4-7-4-12Z" fill="#F4B51E" />
      <path d="M26 36.500c4 1.5 8 1.5 12 0" stroke="#C5850A" strokeWidth="1.5" fill="none" />
    </>
  ),
  fox: (
    <>
      <path d="M9 11c6 1 11 4 14 8h18c3-4 8-7 14-8 2 9 1 17-1 23-3 10-13 20-22 20S13 44 10 34C8 28 7 20 9 11Z" fill="#EC6B2D" />
      <path d="M12.5 15.500c3 .8 5.5 2.5 7.5 5l-6 6c-1.5-3.5-2-7.5-1.5-11ZM51.5 15.500c-3 .8-5.5 2.5-7.5 5l6 6c1.5-3.5 2-7.5 1.5-11Z" fill="#7A2F12" />
      <path d="M10 34c7-1.5 14 1 18 7 1.5 2.5 3 5 4 8 1-3 2.5-5.5 4-8 4-6 11-8.5 18-7-3 10-13 20-22 20S13 44 10 34Z" fill="#FFF7F0" />
      <circle cx="23" cy="32" r="3.3" fill={INK} />
      <circle cx="41" cy="32" r="3.3" fill={INK} />
      <circle cx="24.1" cy="30.9" r="1" fill="#fff" />
      <circle cx="42.1" cy="30.9" r="1" fill="#fff" />
      <ellipse cx="32" cy="49.5" rx="4.2" ry="3.4" fill={INK} />
    </>
  ),
  frog: (
    <>
      <circle cx="18" cy="22" r="10.5" fill="#63B04F" />
      <circle cx="46" cy="22" r="10.5" fill="#63B04F" />
      <ellipse cx="32" cy="38" rx="24" ry="17.5" fill="#63B04F" />
      <ellipse cx="32" cy="46" rx="18" ry="8.5" fill="#A9DB8F" />
      <circle cx="18" cy="21.5" r="7" fill="#fff" />
      <circle cx="46" cy="21.5" r="7" fill="#fff" />
      <circle cx="19" cy="22" r="4" fill={INK} />
      <circle cx="45" cy="22" r="4" fill={INK} />
      <circle cx="20.3" cy="20.5" r="1.2" fill="#fff" />
      <circle cx="46.3" cy="20.5" r="1.2" fill="#fff" />
      <path d="M15 39c5 6 11 8 17 8s12-2 17-8" stroke="#2C5A22" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <circle cx="29" cy="34" r="1.1" fill="#2C5A22" />
      <circle cx="35" cy="34" r="1.1" fill="#2C5A22" />
      <circle cx="14" cy="36" r="2.6" fill="#F2A48C" opacity=".8" />
      <circle cx="50" cy="36" r="2.6" fill="#F2A48C" opacity=".8" />
    </>
  ),
  horse: (
    <>
      <path d="M18 8c4 2 6 5 7 9l-7 5c-2-5-2-10 0-14ZM46 8c-4 2-6 5-7 9l7 5c2-5 2-10 0-14Z" fill="#8A4F2C" />
      <path d="M32 12c10 0 15 6 14.5 15-.3 7-3 12-3.5 19-.4 7-5 11-11 11s-10.6-4-11-11c-.5-7-3.2-12-3.5-19C17 18 22 12 32 12Z" fill="#A9653B" />
      <path d="M32 16c3 7 3 17 1.5 25h-3C29 33 29 23 32 16Z" fill="#FFF3E4" />
      <path d="M21 47c0-6 5-8.5 11-8.500S43 41 43 47c0 6-5 10-11 10s-11-4-11-10Z" fill="#E3B48F" />
      <ellipse cx="27.5" cy="46.5" rx="1.7" ry="2.3" fill="#5A2F17" />
      <ellipse cx="36.5" cy="46.5" rx="1.7" ry="2.3" fill="#5A2F17" />
      <path d="M28 52.500c2.5 1.3 5.5 1.3 8 0" stroke="#5A2F17" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle cx="22.5" cy="30" r="3.3" fill={INK} />
      <circle cx="41.5" cy="30" r="3.3" fill={INK} />
      <circle cx="23.5" cy="28.9" r="1" fill="#fff" />
      <circle cx="42.5" cy="28.9" r="1" fill="#fff" />
      <path d="M23 13c3-6 9-8 16-6 2 .6 2 2 .5 3.5-1 6-5 9-7.5 13-1-4-1.5-5-3-7-1.5 1.5-3 2-5 2 .5-2 .3-3.5-1-5.500Z" fill="#3F2314" />
    </>
  ),
  goat: (
    <>
      <path d="M26 17C24 7 15 3 7 8c6 0 10 4 12 12ZM38 17C40 7 49 3 57 8c-6 0-10 4-12 12Z" fill="#8E7250" />
      <path d="M19 25C12 22 7 24 4 29c5 4 11 4 16 1ZM45 25c7-3 12-1 15 4-5 4-11 4-16 1Z" fill="#E2DACB" />
      <path d="M32 14c9 0 14 6 14 14 0 7-3 11-4 17-1 5-5 8-10 8s-9-3-10-8c-1-6-4-10-4-17 0-8 5-14 14-14Z" fill="#FFFFFF" />
      <path d="M27 51h10c0 6-2 10-5 13-3-3-5-7-5-13Z" fill="#E2DACB" />
      <path d="M26 16c2-4 10-4 12 0 1 3-2 7-6 8-4-1-7-5-6-8Z" fill="#E2DACB" />
      <ellipse cx="24.5" cy="30" rx="3.7" ry="3.1" fill="#EBC25B" />
      <ellipse cx="39.5" cy="30" rx="3.7" ry="3.1" fill="#EBC25B" />
      <rect x="21.8" y="29" width="5.4" height="2.2" rx="1.1" fill={INK} />
      <rect x="36.8" y="29" width="5.4" height="2.2" rx="1.1" fill={INK} />
      <path d="M28 42.500c1-1.8 7-1.8 8 0 .3 2-2.5 3.7-4 3.700s-4.3-1.7-4-3.700Z" fill="#D58E86" />
      <path d="M32 46v2.500m-3.5 1c2 .8 5 .8 7 0" stroke="#8A6A5E" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </>
  ),
  turtle: (
    <>
      <path d="M5 42C5 23 17 10 32 10s27 13 27 32c0 6-54 6-54 0Z" fill="#1E7F70" />
      <path d="M32 10v12m0 0-9 6m9-6 9 6m-18 0-13 1m13-1 1 8m17-8 13 1m-13-1-1 8" stroke="#8FD6C6" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <ellipse cx="13" cy="52" rx="8" ry="6" fill="#7CC07A" />
      <ellipse cx="51" cy="52" rx="8" ry="6" fill="#7CC07A" />
      <circle cx="32" cy="42" r="15" fill="#97D48F" />
      <circle cx="26" cy="40" r="3.2" fill={INK} />
      <circle cx="38" cy="40" r="3.2" fill={INK} />
      <circle cx="27" cy="39" r="1" fill="#fff" />
      <circle cx="39" cy="39" r="1" fill="#fff" />
      <path d="M26 47.500c3.5 3.5 8.5 3.5 12 0" stroke="#2C5A22" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="21.5" cy="45" r="2" fill="#F2A48C" opacity=".8" />
      <circle cx="42.5" cy="45" r="2" fill="#F2A48C" opacity=".8" />
    </>
  ),
  mole: (
    <>
      <path d="M32 12c14 0 22 11 22 26 0 16-9 28-22 28S10 54 10 38c0-15 8-26 22-26Z" fill="#6B5568" />
      <ellipse cx="32" cy="41" rx="13" ry="10" fill="#927A8E" />
      <circle cx="22.5" cy="28.5" r="6.2" fill="#fff" fillOpacity=".2" stroke="#F6D77A" strokeWidth="2" />
      <circle cx="41.5" cy="28.5" r="6.2" fill="#fff" fillOpacity=".2" stroke="#F6D77A" strokeWidth="2" />
      <path d="M28.7 28c2-1.3 4.6-1.3 6.6 0" stroke="#F6D77A" strokeWidth="2" fill="none" />
      <circle cx="22.5" cy="28.5" r="2.3" fill={INK} />
      <circle cx="41.5" cy="28.5" r="2.3" fill={INK} />
      <ellipse cx="32" cy="37" rx="6" ry="4.5" fill="#F29BA8" />
      <ellipse cx="30.5" cy="35.7" rx="1.8" ry="1.1" fill="#fff" opacity=".7" />
      <path d="M28 45.500c2.5 1.8 5.5 1.8 8 0" stroke={INK} strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M9 50c3-3 9-3 11 1 1 3-1 6-5 6-5 0-9-3-6-7ZM55 50c-3-3-9-3-11 1-1 3 1 6 5 6 5 0 9-3 6-7Z" fill="#F29BA8" />
    </>
  ),
  meerkat: (
    <>
      <circle cx="14.5" cy="30" r="5" fill="#5A4030" />
      <circle cx="49.5" cy="30" r="5" fill="#5A4030" />
      <path d="M20 66c0-8 4-14 12-14s12 6 12 14Z" fill="#C99A5B" />
      <path d="M32 9c11 0 18 8 18 19 0 8-3 13-8 18-3 4-6 8-10 8s-7-4-10-8c-5-5-8-10-8-18C14 17 21 9 32 9Z" fill="#DDB075" />
      <path d="M32 36c6 0 9 3 8.5 8-.5 5-4.5 9.5-8.5 9.500S24 49 23.5 44c-.5-5 2.5-8 8.5-8Z" fill="#FBEBD0" />
      <ellipse cx="23.5" cy="29" rx="5.8" ry="6.8" transform="rotate(18 23.5 29)" fill="#5A4030" />
      <ellipse cx="40.5" cy="29" rx="5.8" ry="6.8" transform="rotate(-18 40.5 29)" fill="#5A4030" />
      <circle cx="24.5" cy="29" r="3.3" fill="#fff" />
      <circle cx="39.5" cy="29" r="3.3" fill="#fff" />
      <circle cx="25" cy="29" r="1.9" fill={INK} />
      <circle cx="39" cy="29" r="1.9" fill={INK} />
      <ellipse cx="32" cy="41" rx="4" ry="3" fill={INK} />
      <path d="M32 44v2m-3 2c2 1 4 1 6 0" stroke={INK} strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </>
  ),
  sloth: (
    <>
      <path d="M32 9c14 0 23 10 23 24S46 58 32 58 9 47 9 33 18 9 32 9Z" fill="#9C7E5C" />
      <path d="M25 11c1-3 3-5 5-6m1 5c1-3 3-5 6-5m-1 6c2-2 4-3 6-3" stroke="#7D6246" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M32 18c12 0 18 7 18 16S43 50 32 50 14 43 14 34s6-16 18-16Z" fill="#F1E2C8" />
      <path d="M29 28c-5-1-11 3-14 10 5 3 11 1 14-3 1.5-2 1.5-6 0-7ZM35 28c5-1 11 3 14 10-5 3-11 1-14-3-1.5-2-1.5-6 0-7Z" fill="#6E5439" />
      <circle cx="24.5" cy="32" r="2.6" fill={INK} />
      <circle cx="39.5" cy="32" r="2.6" fill={INK} />
      <path d="M21.5 30.700h6M36.5 30.700h6" stroke="#F1E2C8" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="32" cy="39" rx="4.6" ry="3.3" fill={INK} />
      <path d="M24 43.500c4.5 4.5 11.5 4.5 16 0" stroke={INK} strokeWidth="1.9" strokeLinecap="round" fill="none" />
    </>
  ),
  owl: (
    <>
      <path d="M10 10c5 1 10 3 13 6h18c3-3 8-5 13-6 1 7 0 12-2 16 2 4 3 9 3 14 0 15-10 26-23 26S9 55 9 40c0-5 1-10 3-14-2-4-3-9-2-16Z" fill="#6A58B0" />
      <path d="M32 44c7 0 12 4 12 12 0 5-5 10-12 10s-12-5-12-10c0-8 5-12 12-12Z" fill="#C9BEEE" />
      <circle cx="22" cy="30" r="10.5" fill="#fff" />
      <circle cx="42" cy="30" r="10.5" fill="#fff" />
      <circle cx="23" cy="30.5" r="5.6" fill={INK} />
      <circle cx="41" cy="30.5" r="5.6" fill={INK} />
      <circle cx="25" cy="28.3" r="1.9" fill="#fff" />
      <circle cx="43" cy="28.3" r="1.9" fill="#fff" />
      <path d="M28.5 37h7L32 44Z" fill="#F4B51E" />
      <path d="M27 51c1.5 1.5 3 1.5 4.5 0m1 0c1.5 1.5 3 1.5 4.5 0m-7 5c1.5 1.5 3 1.5 4.5 0" stroke="#6A58B0" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </>
  ),
};

/** 동물 얼굴. 이름이 옆에 있으면 label을 비워 장식으로 둔다 */
export function Animal({ id, size = 40, label = false, className = "" }: { id: CrewId; size?: number; label?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role={label ? "img" : undefined} aria-label={label ? ANIMAL[id].name : undefined} aria-hidden={label ? undefined : true} className={`shrink-0 overflow-hidden rounded-full ${className}`} style={{ background: ANIMAL[id].ground }}>
      {FACE[id]}
    </svg>
  );
}

/** 여러 마리를 겹쳐서. 누가 골랐는지 보여줄 때 */
export function AnimalStack({ ids, size = 28, max = 4 }: { ids: CrewId[]; size?: number; max?: number }) {
  const rest = ids.length - max;
  return (
    <span role="img" aria-label={ids.map((i) => ANIMAL[i].name).join(", ")} className="flex shrink-0 items-center">
      {ids.slice(0, max).map((id, i) => (
        <Animal key={id} id={id} size={size} className={`ring-2 ring-surface-raised ${i ? "-ml-2" : ""}`} />
      ))}
      {rest > 0 && <span className="ml-1 text-[12px] font-medium text-text-secondary">+{rest}</span>}
    </span>
  );
}
