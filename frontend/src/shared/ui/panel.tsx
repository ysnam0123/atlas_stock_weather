import type { ComponentPropsWithoutRef, ElementType } from "react";

/**
 * 흰 패널: 회색 바탕 위에 영역 하나를 담는다 (docs/frontend.md 캡슐 톤).
 * 테두리·그림자 없이 바탕색 차이로 나눈다. 패널 안 구분은 옅은 선(border-border)으로.
 */
export const PANEL = "min-w-0 rounded-[28px] bg-surface-raised p-5 lg:p-6";

type PanelProps<T extends ElementType> = { as?: T; className?: string } & Omit<ComponentPropsWithoutRef<T>, "as" | "className">;

export function Panel<T extends ElementType = "section">({ as, className = "", ...rest }: PanelProps<T>) {
  const Tag = as ?? "section";
  return <Tag className={`${PANEL} ${className}`} {...rest} />;
}
