/** 조건 n개 중 몇 개를 통과했는지 점으로 (AI 매수 규칙 체크리스트 요약) */
export function ConditionDots({ passed, total }: { passed: number; total: number }) {
  return (
    <span role="img" aria-label={`조건 ${total}개 중 ${passed}개 통과`} className="flex shrink-0 gap-[3px]">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`size-[7px] rounded-full ${i < passed ? "bg-text" : "bg-border"}`} />
      ))}
    </span>
  );
}
