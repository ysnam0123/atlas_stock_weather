import { redirect } from "next/navigation";

/** 섹터 지도는 시장 화면에 합쳤다 (2026-12-01). 예전 주소로 오면 시장 화면의 섹터로 보낸다 */
export default function SectorsPage() {
  redirect("/market#sectors");
}
