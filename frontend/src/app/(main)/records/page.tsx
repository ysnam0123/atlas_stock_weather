import { redirect } from "next/navigation";

/** 매매 기록은 내 종목 화면에 합쳤다 (2026-12-23) */
export default function RecordsPage() {
  redirect("/my#records");
}
