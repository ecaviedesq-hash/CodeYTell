import type { ExplorerPlayer, MatchExplorerData } from "./types";

const POSITION_IMPACT: Record<string, { attack: number; defense: number }> = {
  Goalkeeper: { attack: 0, defense: 0.055 },
  Defence: { attack: 0.015, defense: 0.04 },
  Defender: { attack: 0.015, defense: 0.04 },
  Midfield: { attack: 0.03, defense: 0.025 },
  Midfielder: { attack: 0.03, defense: 0.025 },
  Offence: { attack: 0.05, defense: 0.01 },
  Attacker: { attack: 0.05, defense: 0.01 },
  Forward: { attack: 0.05, defense: 0.01 },
};

function factorial(n: number) {
  let value = 1;
  for (let i = 2; i <= n; i += 1) value *= i;
  return value;
}

function poissonPmf(goals: number, lam: number) {
  if (lam <= 0) return goals === 0 ? 1 : 0;
  return Math.exp(-lam) * lam ** goals / factorial(goals);
}

function tau(homeGoals: number, awayGoals: number, lamHome: number, lamAway: number, rho = -0.1) {
  if (homeGoals === 0 && awayGoals === 0) return Math.max(1 - lamHome * lamAway * rho, 0);
  if (homeGoals === 0 && awayGoals === 1) return Math.max(1 + lamHome * rho, 0);
  if (homeGoals === 1 && awayGoals === 0) return Math.max(1 + lamAway * rho, 0);
  if (homeGoals === 1 && awayGoals === 1) return Math.max(1 - rho, 0);
  return 1;
}

function roundPercentages(weights: Record<string, number>) {
  const cleaned = Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, Math.max(value, 0)]));
  let total = Object.values(cleaned).reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    const share = 1 / Object.keys(cleaned).length;
    for (const key of Object.keys(cleaned)) cleaned[key] = share;
    total = 1;
  }
  for (const key of Object.keys(cleaned)) cleaned[key] /= total;
  const units = 1000;
  const scaled = Object.fromEntries(Object.entries(cleaned).map(([key, value]) => [key, value * units]));
  const base = Object.fromEntries(Object.entries(scaled).map(([key, value]) => [key, Math.floor(value)]));
  let leftover = units - Object.values(base).reduce((sum, value) => sum + value, 0);
  const order = Object.keys(scaled).sort((a, b) => scaled[b] - base[b] - (scaled[a] - base[a]));
  for (let index = 0; index < Math.max(leftover, 0); index += 1) {
    base[order[index % order.length]] += 1;
  }
  return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, value / 10]));
}

function lineupFactors(squad: ExplorerPlayer[], unavailable: number[]) {
  const removed: { id: number; name: string; position?: string | null }[] = [];
  let attackPenalty = 0;
  let defensePenalty = 0;
  for (const player of squad) {
    if (!unavailable.includes(player.id)) continue;
    const impact = POSITION_IMPACT[player.position || ""] || { attack: 0.025, defense: 0.02 };
    attackPenalty += impact.attack;
    defensePenalty += impact.defense;
    removed.push({ id: player.id, name: player.name, position: player.position });
  }
  return {
    attack: Math.max(0.72, 1 - Math.min(attackPenalty, 0.28)),
    defense: Math.max(0.72, 1 - Math.min(defensePenalty, 0.28)),
    removed,
    note: removed.length
      ? "Ajuste de escenario en modo estático (GitHub Pages)."
      : null,
  };
}

function fromLambdas(lamHome: number, lamAway: number) {
  const matrix: { home: number; away: number; probability: number }[] = [];
  let total = 0;
  for (let home = 0; home <= 6; home += 1) {
    for (let away = 0; away <= 6; away += 1) {
      const probability = poissonPmf(home, lamHome) * poissonPmf(away, lamAway) * tau(home, away, lamHome, lamAway);
      matrix.push({ home, away, probability: Math.max(probability, 0) });
      total += Math.max(probability, 0);
    }
  }
  const normalized = matrix.map((item) => ({ ...item, probability: item.probability / total }));
  const pHome = normalized.filter((item) => item.home > item.away).reduce((sum, item) => sum + item.probability, 0);
  const pDraw = normalized.filter((item) => item.home === item.away).reduce((sum, item) => sum + item.probability, 0);
  const pAway = normalized.filter((item) => item.home < item.away).reduce((sum, item) => sum + item.probability, 0);
  const over = normalized.filter((item) => item.home + item.away >= 3).reduce((sum, item) => sum + item.probability, 0);
  const under = normalized.filter((item) => item.home + item.away <= 2).reduce((sum, item) => sum + item.probability, 0);
  const probs = roundPercentages({ home: pHome, draw: pDraw, away: pAway });
  const totals = roundPercentages({ over, under });
  const scorelines = [...normalized]
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 5)
    .map((item) => ({ home: item.home, away: item.away, probability: Math.round(item.probability * 1000) / 10 }));
  return {
    probabilities: { home: probs.home, draw: probs.draw, away: probs.away },
    overUnder: { line: 2.5, over: totals.over, under: totals.under },
    scorelines,
    lambdas: { home: Math.round(lamHome * 100) / 100, away: Math.round(lamAway * 100) / 100 },
  };
}

export function applyExplorerScenario(
  base: MatchExplorerData,
  unavailableHome: number[],
  unavailableAway: number[],
): MatchExplorerData {
  const homeLineup = lineupFactors(base.home.squad, unavailableHome);
  const awayLineup = lineupFactors(base.away.squad, unavailableAway);
  const baseLamHome = base.baseline.lambdas?.home ?? base.scenario.lambdas?.home;
  const baseLamAway = base.baseline.lambdas?.away ?? base.scenario.lambdas?.away;
  if (baseLamHome == null || baseLamAway == null || !base.baseline.available) {
    return {
      ...base,
      unavailable: { home: unavailableHome, away: unavailableAway },
      home: {
        ...base.home,
        squad: base.home.squad.map((player) => ({ ...player, available: !unavailableHome.includes(player.id) })),
      },
      away: {
        ...base.away,
        squad: base.away.squad.map((player) => ({ ...player, available: !unavailableAway.includes(player.id) })),
      },
    };
  }

  const lamHome = Math.min(4.5, Math.max(0.15, (baseLamHome * homeLineup.attack) / Math.max(awayLineup.defense, 0.72)));
  const lamAway = Math.min(4.5, Math.max(0.15, (baseLamAway * awayLineup.attack) / Math.max(homeLineup.defense, 0.72)));
  const scenarioStats = fromLambdas(lamHome, lamAway);
  const baseline = base.baseline.probabilities!;

  return {
    ...base,
    unavailable: { home: unavailableHome, away: unavailableAway },
    home: {
      ...base.home,
      squad: base.home.squad.map((player) => ({ ...player, available: !unavailableHome.includes(player.id) })),
    },
    away: {
      ...base.away,
      squad: base.away.squad.map((player) => ({ ...player, available: !unavailableAway.includes(player.id) })),
    },
    scenario: {
      ...base.scenario,
      available: true,
      probabilities: scenarioStats.probabilities,
      lambdas: scenarioStats.lambdas,
      overUnder: scenarioStats.overUnder,
      scorelines: scenarioStats.scorelines,
      lineup: { home: homeLineup, away: awayLineup },
    },
    delta: {
      home: Math.round((scenarioStats.probabilities.home - baseline.home) * 10) / 10,
      draw: Math.round((scenarioStats.probabilities.draw - baseline.draw) * 10) / 10,
      away: Math.round((scenarioStats.probabilities.away - baseline.away) * 10) / 10,
      lambdaHome: Math.round((scenarioStats.lambdas.home - baseLamHome) * 100) / 100,
      lambdaAway: Math.round((scenarioStats.lambdas.away - baseLamAway) * 100) / 100,
    },
  };
}
