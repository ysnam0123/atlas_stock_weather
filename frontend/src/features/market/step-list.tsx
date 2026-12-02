import { Check } from "lucide-react";

export interface Step {
  done: boolean;
  text: string;
  note?: string;
}

/** 날씨가 바뀌는 조건 목록. 채운 조건은 주황 체크, 다음에 채울 조건 하나만 점선 원 (미국 "다시 맑아지려면", 한국 날씨 기준) */
export function StepList({ steps }: { steps: Step[] }) {
  const next = steps.findIndex((x) => !x.done);
  return (
    <ul className="mt-4 space-y-3.5">
      {steps.map((step, i) => (
        <li key={step.text} className="flex gap-3">
          {step.done ? (
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-white" aria-label="충족">
              <Check size={14} strokeWidth={3} />
            </span>
          ) : (
            <span className={`size-6 shrink-0 rounded-full border-2 ${i === next ? "border-primary border-dashed" : "border-border"}`} aria-label="아직" />
          )}
          <div>
            <p className="pt-0.5 text-[15px] leading-snug">{step.text}</p>
            {step.note && <p className="mt-1 text-[13px] leading-[1.5] text-text-secondary">{step.note}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
