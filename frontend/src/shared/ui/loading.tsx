import { Panel } from "./panel";

/** 불러오는 동안 자리만 잡아 둔다 */
export const Skeleton = ({ className = "h-96" }: { className?: string }) => <div aria-busy="true" aria-label="불러오는 중" className={`rounded-[28px] bg-surface-raised motion-safe:animate-pulse ${className}`} />;

/** 못 불러왔을 때: 무엇이 안 됐는지와 다시 시도 */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Panel>
      <p className="text-[17px] font-semibold">{what} 불러오지 못했어요</p>
      <p className="mt-1 text-[14px] text-text-secondary">서버가 켜져 있는지 확인하고 다시 눌러 주세요.</p>
      <button type="button" onClick={onRetry} className="pressable mt-4 min-h-11 rounded-full bg-surface px-5 text-[15px] font-medium">
        다시 불러오기
      </button>
    </Panel>
  );
}
