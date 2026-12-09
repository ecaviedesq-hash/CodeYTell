import manifest from "../public/static-api/manifest.json";

export type StaticManifest = {
  matchIds: number[];
  teamIds: number[];
  playerIds: number[];
  competitionCodes: string[];
};

export function staticManifest(): StaticManifest {
  return {
    matchIds: (manifest as StaticManifest).matchIds || [],
    teamIds: (manifest as StaticManifest).teamIds || [],
    playerIds: (manifest as StaticManifest).playerIds || [],
    competitionCodes: (manifest as StaticManifest).competitionCodes || [],
  };
}
