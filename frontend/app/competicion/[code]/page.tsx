import { CompetitionView } from "@/components/CompetitionView";
import { staticManifest } from "@/lib/manifest";

export const dynamicParams = false;

export function generateStaticParams() {
  const codes = staticManifest().competitionCodes;
  return (codes.length ? codes : ["CL"]).map((code) => ({ code }));
}

export default function Page() {
  return <CompetitionView />;
}
