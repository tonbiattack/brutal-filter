import { ageClasses, prefectureLabel } from "./dataset";
import { computeEstimate } from "./estimate";
import type { AxisKey } from "./candidates";
import type { Conditions, Dataset, Marital } from "./types";

/**
 * 複数の条件を少しずつゆるめて、目標の人数に届く最小の組み合わせを探す。
 *
 * 単一条件の感度（impact.ts）は「1つだけ動かす」比較。ここでは
 * 「年齢を1歳広げる」「年収の下限を100万円下げる」といった小さな変更を
 * 組み合わせ、変更コストの合計が小さい順に目標到達を探す。
 *
 * コストは「条件をどれだけ崩したか」の重みで、統計的な意味はない。
 * 年齢1歳 = 1、年収100万円 = 1、身長5cm = 1、婚姻区分の追加 = 2、
 * 地域の追加（全国化） = 3 としている。値は engine 内の定数で、UI に明記する。
 */

export interface RelaxStep {
  label: string;
  detail: string;
  cost: number;
  matched: number;
  matchedBefore: number;
  conditions: Conditions;
}

export interface RelaxPlan {
  available: boolean;
  reason?: string;
  steps: RelaxStep[];
  totalCost: number;
  finalMatched: number;
  reached: boolean;
}

const MAX_STEPS = 8;
const MARITAL_COST = 2;
const REGION_COST = 3;

interface Move {
  label: string;
  detail: string;
  cost: number;
  axis: AxisKey;
  conditions: Conditions;
}

function withAge(conditions: Conditions, from: number, to: number): Conditions {
  return { ...conditions, ageFrom: from, ageTo: to };
}

/** 1手で試せる変更を列挙する（同じ条件の重複は除く）。 */
function candidateMoves(conditions: Conditions, axes?: AxisKey[]): Move[] {
  const allowed = (axis: AxisKey) => !axes || axes.includes(axis);
  const moves: Move[] = [];

  if (conditions.incomeMin > 0) {
    const next = Math.max(0, conditions.incomeMin - 100);
    moves.push({
      label: "年収の下限を下げる",
      detail: `年収${conditions.incomeMin}万円以上 → ${next === 0 ? "指定なし" : `${next}万円以上`}`,
      cost: 1,
      axis: "income",
      conditions: { ...conditions, incomeMin: next },
    });
  }
  if (conditions.incomeMax > 0 && conditions.incomeMax < 1500) {
    const next = conditions.incomeMax + 100;
    moves.push({
      label: "年収の上限を上げる",
      detail: `年収${conditions.incomeMax}万円以下 → ${next}万円以下`,
      cost: 1,
      axis: "income",
      conditions: { ...conditions, incomeMax: next },
    });
  }

  const heightMin = conditions.heightMin ?? 0;
  if (heightMin > 0) {
    const next = Math.max(0, heightMin - 5);
    moves.push({
      label: "身長の下限を下げる",
      detail: `身長${heightMin}cm以上 → ${next === 0 ? "指定なし" : `${next}cm以上`}`,
      cost: 1,
      axis: "height",
      conditions: { ...conditions, heightMin: next },
    });
  }

  if (conditions.ageFrom > 0) {
    moves.push({
      label: "年齢の下限を下げる",
      detail: `${ageClasses[conditions.ageFrom]?.label ?? ""} → ${ageClasses[conditions.ageFrom - 1]?.label ?? ""}`,
      cost: 1,
      axis: "age",
      conditions: withAge(conditions, conditions.ageFrom - 1, conditions.ageTo),
    });
  }
  if (conditions.ageTo < ageClasses.length - 1) {
    moves.push({
      label: "年齢の上限を上げる",
      detail: `${ageClasses[conditions.ageTo]?.label ?? ""} → ${ageClasses[conditions.ageTo + 1]?.label ?? ""}`,
      cost: 1,
      axis: "age",
      conditions: withAge(conditions, conditions.ageFrom, conditions.ageTo + 1),
    });
  }

  const maritals = conditions.maritals as Marital[];
  if (!maritals.includes("any") && maritals.length > 0) {
    const next: Marital[] = ["any"];
    moves.push({
      label: "婚姻歴を広げる",
      detail: "こだわらない（総数）にする",
      cost: MARITAL_COST,
      axis: "marital",
      conditions: { ...conditions, maritals: next },
    });
  }

  if (!conditions.prefectures.includes("00000")) {
    const sample = conditions.prefectures.slice(0, 2).map(prefectureLabel).join("・");
    moves.push({
      label: "地域を全国に広げる",
      detail: `${sample}${conditions.prefectures.length > 2 ? "ほか" : ""} → 全国`,
      cost: REGION_COST,
      axis: "prefecture",
      conditions: { ...conditions, prefectures: ["00000"] },
    });
  }

  return moves.filter((move) => allowed(move.axis));
}

export function planRelaxations(
  dataset: Dataset,
  conditions: Conditions,
  target: number,
  axes?: AxisKey[],
): RelaxPlan {
  if (axes && axes.length === 0) {
    return {
      available: false,
      reason: "動かしてよい条件を1つ以上選んでください。",
      steps: [],
      totalCost: 0,
      finalMatched: 0,
      reached: false,
    };
  }
  if (!Number.isFinite(target) || target <= 0) {
    return {
      available: false,
      reason: "目標の人数を1人以上で指定してください。",
      steps: [],
      totalCost: 0,
      finalMatched: 0,
      reached: false,
    };
  }

  const start = computeEstimate(dataset, conditions);
  if (start.matched >= target) {
    return {
      available: true,
      reason: "いまの条件で目標に届いています。",
      steps: [],
      totalCost: 0,
      finalMatched: start.matched,
      reached: true,
    };
  }

  let current = conditions;
  let matched = start.matched;
  let totalCost = 0;
  const steps: RelaxStep[] = [];
  const seen = new Set<string>();

  for (let step = 0; step < MAX_STEPS && matched < target; step += 1) {
    const moves = candidateMoves(current, axes).filter((move) => {
      const key = `${move.label}:${move.conditions.incomeMin}:${move.conditions.incomeMax}:${move.conditions.heightMin ?? 0}:${move.conditions.ageFrom}-${move.conditions.ageTo}:${move.conditions.maritals.join("|")}:${move.conditions.prefectures.join("|")}`;
      return !seen.has(key);
    });
    if (moves.length === 0) break;

    const scored = moves
      .map((move) => {
        const estimate = computeEstimate(dataset, move.conditions);
        return { move, estimate, gain: estimate.matched - matched };
      })
      .filter((item) => item.gain > 0)
      .sort((a, b) => b.gain / b.move.cost - a.gain / a.move.cost || b.gain - a.gain);

    const best = scored[0];
    if (!best) break;

    seen.add(
      `${best.move.label}:${best.move.conditions.incomeMin}:${best.move.conditions.incomeMax}:${best.move.conditions.heightMin ?? 0}:${best.move.conditions.ageFrom}-${best.move.conditions.ageTo}:${best.move.conditions.maritals.join("|")}:${best.move.conditions.prefectures.join("|")}`,
    );
    steps.push({
      label: best.move.label,
      detail: best.move.detail,
      cost: best.move.cost,
      matched: best.estimate.matched,
      matchedBefore: matched,
      conditions: best.move.conditions,
    });
    current = best.move.conditions;
    matched = best.estimate.matched;
    totalCost += best.move.cost;
  }

  return {
    available: true,
    steps,
    totalCost,
    finalMatched: matched,
    reached: matched >= target,
    reason: matched >= target ? undefined : "これ以上ゆるめても目標に届きませんでした。",
  };
}
