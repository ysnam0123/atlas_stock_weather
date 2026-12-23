"use client";

/** 2~4개 중 하나를 고르는 알약 전환 (시장 보기 전체·미국·한국, 기간 등) */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  /** 스크린 리더용 묶음 이름 */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex gap-0.5 rounded-full bg-text/[0.06] p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`pressable min-h-9 flex-1 whitespace-nowrap rounded-full px-4 text-[14px] ${
              active ? "bg-surface-raised font-semibold text-text shadow-[0_1px_3px_rgb(23_24_26/0.1)]" : "text-text-secondary"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
