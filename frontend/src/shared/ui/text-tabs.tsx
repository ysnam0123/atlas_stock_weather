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
}: {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 탭과 패널을 aria로 잇는 id 앞부분. 패널에는 `${idPrefix}-panel`을 단다 */
  idPrefix: string;
}) {
  return (
    <div role="tablist" className="flex gap-5">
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
            className={`min-h-11 text-[19px] font-semibold tracking-[-0.01em] ${active ? "text-text" : "text-text-faint hover:text-text-muted"}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
