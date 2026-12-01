import type { Metadata, Viewport } from "next";
import { Noto_Serif_KR } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

/** 본문·숫자 글꼴. 가변 글꼴 하나로 모든 굵기를 쓴다 (npm pretendard 패키지를 직접 담는다) */
const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  weight: "45 920",
  variable: "--font-pretendard",
  display: "swap",
});

/** AI 해설 문장만 */
const serif = Noto_Serif_KR({ weight: ["400", "600"], variable: "--font-serif-kr", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Atlas",
  description: "직장인용 주식 시장 날씨 비서",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#F4F5F6",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`h-full antialiased ${pretendard.variable} ${serif.variable}`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
