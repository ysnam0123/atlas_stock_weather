"use client";

/**
 * 제목 크기 글자 탭 (내 종목 | 관심 종목). 고른 탭은 진하게, 나머지는 흐리게.
 * 패널 안 영역을 바꿀 때 쓴다. 페이지를 바꾸는 건 메뉴의 몫이다.
 */
export function TextTabs<T extends string>({
  tabs,
  value,
  onChange,
  idPrefix,
  size = "lg",
}: {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 탭과 패널을 aria로 잇는 id 앞부분. 패널에는 `${idPrefix}-panel`을 단다 */
  idPrefix: string;
  /** lg: 제목 자리(19px). sm: 제목 옆 작은 전환(15px, 미국 | 한국) */
  size?: "lg" | "sm";
}) {
  return (
    <div role="tablist" className={`flex ${size === "lg" ? "gap-5" : "gap-3"}`}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            id={`${idPrefix}-${t.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            onClick={() => onChange(t.value)}
            className={`min-h-11 font-semibold tracking-[-0.01em] ${size === "lg" ? "text-[19px]" : "text-[15px]"} ${active ? "text-text" : "text-text-faint hover:text-text-muted"}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
