import { TeamView } from "@/components/TeamView";
import { staticManifest } from "@/lib/manifest";

export const dynamicParams = false;

export function generateStaticParams() {
  const ids = staticManifest().teamIds;
  return (ids.length ? ids : [0]).map((id) => ({ id: String(id) }));
}

export default function Page() {
  return <TeamView />;
}
