import { MatchExplorer } from "@/components/MatchExplorer";
import { staticManifest } from "@/lib/manifest";

export const dynamicParams = false;

export function generateStaticParams() {
  const ids = staticManifest().matchIds;
  return (ids.length ? ids : [0]).map((id) => ({ id: String(id) }));
}

export default function Page() {
  return <MatchExplorer />;
}
