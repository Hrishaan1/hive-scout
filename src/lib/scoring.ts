import type { EntryRow } from './db';

// BIOBUZZ presented by RTX (2026-27) match points, simplified for fast scouting.
export const POINTS = {
  leave: 3, // LEAVE, end of AUTO
  park: 5, // PARK, end of AUTO or TELEOP
  hiveTip: 20, // each HIVE TIP, AUTO or TELEOP
  element: 2, // POLLEN or NECTAR scored (left in the upward cell)
  flowerFilled: 5, // bottom NECTAR bonus per FLOWER
  flowerElement: 2, // POLLEN or NECTAR in a FLOWER we own
  minorFoul: 5, // points handed to the opponent
  majorFoul: 20, // points handed to the opponent
} as const;

export type ScoreFields = Pick<
  EntryRow,
  | 'auto_leave'
  | 'auto_park'
  | 'auto_pollen'
  | 'auto_nectar'
  | 'auto_hive_tips'
  | 'tele_park'
  | 'tele_pollen'
  | 'tele_nectar'
  | 'tele_hive_tips'
  | 'flowers_filled'
  | 'flower_elements'
  | 'minor_fouls'
  | 'major_fouls'
>;

export interface Score {
  auto: number;
  teleop: number;
  end: number;
  total: number;
  penaltyPoints: number;
  hiveTips: number;
  elements: number;
  flowers: number;
}

export function scoreEntry(e: ScoreFields): Score {
  const auto =
    (e.auto_leave ? POINTS.leave : 0) +
    (e.auto_park ? POINTS.park : 0) +
    (e.auto_pollen + e.auto_nectar) * POINTS.element +
    e.auto_hive_tips * POINTS.hiveTip;
  const teleop =
    (e.tele_park ? POINTS.park : 0) +
    (e.tele_pollen + e.tele_nectar) * POINTS.element +
    e.tele_hive_tips * POINTS.hiveTip;
  const end = e.flowers_filled * POINTS.flowerFilled + e.flower_elements * POINTS.flowerElement;
  return {
    auto,
    teleop,
    end,
    total: auto + teleop + end,
    penaltyPoints: e.minor_fouls * POINTS.minorFoul + e.major_fouls * POINTS.majorFoul,
    hiveTips: e.auto_hive_tips + e.tele_hive_tips,
    elements: e.auto_pollen + e.auto_nectar + e.tele_pollen + e.tele_nectar,
    flowers: e.flowers_filled,
  };
}

export interface TeamStats {
  team_number: number;
  matches: number;
  avg: number;
  best: number;
  consistency: number | null; // 0..100, null when fewer than 2 matches
  avgHiveTips: number;
  avgFlowers: number;
  penaltyPoints: number;
}

export function computeRankings(entries: EntryRow[]): TeamStats[] {
  const groups = new Map<number, Score[]>();
  for (const entry of entries) {
    const list = groups.get(entry.team_number) ?? [];
    list.push(scoreEntry(entry));
    groups.set(entry.team_number, list);
  }
  const stats: TeamStats[] = [];
  for (const [team_number, scores] of groups) {
    const totals = scores.map((s) => s.total);
    const mean = totals.reduce((a, b) => a + b, 0) / totals.length;
    const variance = totals.reduce((a, b) => a + (b - mean) ** 2, 0) / totals.length;
    const stdev = Math.sqrt(variance);
    const consistency =
      totals.length < 2 ? null : mean <= 0 ? 0 : Math.max(0, Math.min(100, 100 - (stdev / mean) * 100));
    stats.push({
      team_number,
      matches: totals.length,
      avg: mean,
      best: Math.max(...totals),
      consistency,
      avgHiveTips: scores.reduce((a, s) => a + s.hiveTips, 0) / scores.length,
      avgFlowers: scores.reduce((a, s) => a + s.flowers, 0) / scores.length,
      penaltyPoints: scores.reduce((a, s) => a + s.penaltyPoints, 0) / scores.length,
    });
  }
  return stats;
}

export type SortMode = 'avg' | 'consistency' | 'matches';

export function sortRankings(stats: TeamStats[], mode: SortMode): TeamStats[] {
  const byAvg = (a: TeamStats, b: TeamStats) => b.avg - a.avg || b.matches - a.matches || a.team_number - b.team_number;
  const list = [...stats];
  if (mode === 'consistency') {
    list.sort((a, b) => (b.consistency ?? -1) - (a.consistency ?? -1) || byAvg(a, b));
  } else if (mode === 'matches') {
    list.sort((a, b) => b.matches - a.matches || byAvg(a, b));
  } else {
    list.sort(byAvg);
  }
  return list;
}

export function blankDraft(): ScoreFields & { scout_name: string; notes: string } {
  return {
    auto_leave: false,
    auto_park: false,
    auto_pollen: 0,
    auto_nectar: 0,
    auto_hive_tips: 0,
    tele_park: false,
    tele_pollen: 0,
    tele_nectar: 0,
    tele_hive_tips: 0,
    flowers_filled: 0,
    flower_elements: 0,
    minor_fouls: 0,
    major_fouls: 0,
    scout_name: '',
    notes: '',
  };
}
