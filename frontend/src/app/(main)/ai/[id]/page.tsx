import type { CrewId } from "@atlas/contracts";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AiScreen } from "@/features/crew/ai-screen";
import { ANIMAL } from "@/shared/ui/animal";

/** 주소의 동물은 요청마다 다르다. cacheComponents에서는 Suspense 안에서 읽는다 */
async function Ai({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!Object.hasOwn(ANIMAL, id)) notFound();
  return <AiScreen key={id} id={id as CrewId} />;
}

export default function AiDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Ai params={params} />
    </Suspense>
  );
}
