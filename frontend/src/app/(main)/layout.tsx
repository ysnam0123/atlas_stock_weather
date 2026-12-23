import { Suspense } from "react";
import { Providers } from "@/shared/ui/providers";
import { Sidebar, SidebarView } from "@/shared/ui/sidebar";
import { TabBar, TabBarView } from "@/shared/ui/tab-bar";
import { TopBar } from "@/shared/ui/top-bar";

// 종목 상세처럼 동적 경로에서는 경로를 프리렌더 때 모르므로 메뉴에 Suspense가 필요하다
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <Providers>
      <div className="sm:flex">
        <Suspense fallback={<SidebarView pathname={null} />}>
          <Sidebar />
        </Suspense>

        {/* 휴대폰(640px 미만)만 위 막대와 아래 탭바를 쓰고 아래 여백을 비운다. 그보다 넓으면 창 폭을 다 쓴다 */}
        <div className="mx-auto w-full min-w-0 max-w-[1480px] px-4 pb-32 sm:py-4 sm:pr-5 sm:pl-1 sm:pb-6 xl:px-6">
          <div className="sm:hidden">
            <TopBar />
          </div>
          <main>{children}</main>
        </div>
      </div>

      <Suspense fallback={<TabBarView pathname={null} />}>
        <TabBar />
      </Suspense>
    </Providers>
  );
}
