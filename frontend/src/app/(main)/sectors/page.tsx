import { redirect } from "next/navigation";

/** 섹터 지도는 시장 화면에 있다. 예전 주소로 오면 그리로 보낸다 */
export default function SectorsPage() {
  redirect("/market");
}
