import { Suspense } from "react";
import { PlayerView } from "@/components/PlayerView";
import { staticManifest } from "@/lib/manifest";
import { SkeletonCards } from "@/components/ui";

export const dynamicParams = false;

export function generateStaticParams() {
  const ids = staticManifest().playerIds;
  return (ids.length ? ids : [0]).map((id) => ({ id: String(id) }));
}

export default function Page() {
  return (
    <Suspense fallback={<SkeletonCards />}>
      <PlayerView />
    </Suspense>
  );
}
