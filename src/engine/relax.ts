import { ageClasses, heightRangeLabel, incomeRangeLabel, maritalStatuses, prefectureLabel, prefectureListLabel } from "./dataset";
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

export interface ParetoOptions {
  axes?: AxisKey[];
  costs?: Partial<Record<AxisKey, number>>;
  maxSteps?: number;
  maxNodes?: number;
  maxCost?: number;
}

export interface ParetoStep {
  label: string;
  detail: string;
  cost: number;
}

export interface ParetoPoint {
  steps: ParetoStep[];
  cost: number;
  matched: number;
  conditions: Conditions;
  /** 開始条件からの変更点（年齢・年収・身長・婚姻歴・地域）。 */
  changes: string[];
  /** 年齢または地域を動かしており、推計の母数が変わる案。 */
  changesBase: boolean;
}

export interface ParetoResult {
  available: boolean;
  reason?: string;
  target: number;
  points: ParetoPoint[];
  evaluated: number;
  truncated: boolean;
  reached: boolean;
}

const DEFAULT_COSTS: Record<AxisKey, number> = {
  age: 1,
  income: 1,
  height: 1,
  marital: MARITAL_COST,
  prefecture: REGION_COST,
};

function martialLabelList(maritals: Conditions["maritals"]): string {
  return maritals
    .map((value) => maritalStatuses.find((option) => option.code === value)?.label ?? value)
    .join("・");
}

function ageRangeText(from: number, to: number): string {
  const first = ageClasses[from]?.label ?? "";
  const last = ageClasses[to]?.label ?? "";
  const lower = first.match(/\d+/)?.[0] ?? "";
  if (last.includes("以上")) return `${lower}歳以上`;
  const upperNumbers = last.match(/\d+/g) ?? [];
  const upper = upperNumbers[upperNumbers.length - 1] ?? "";
  return lower === upper ? `${lower}歳` : `${lower}〜${upper}歳`;
}

function summarizeChanges(start: Conditions, next: Conditions): string[] {
  const changes: string[] = [];
  if (start.ageFrom !== next.ageFrom || start.ageTo !== next.ageTo) {
    changes.push(`年齢 ${ageRangeText(start.ageFrom, start.ageTo)} → ${ageRangeText(next.ageFrom, next.ageTo)}`);
  }
  if (start.incomeMin !== next.incomeMin || start.incomeMax !== next.incomeMax) {
    changes.push(
      `年収 ${incomeRangeLabel(start.incomeMin, start.incomeMax)} → ${incomeRangeLabel(next.incomeMin, next.incomeMax)}`,
    );
  }
  const startHeightMin = start.heightMin ?? 0;
  const startHeightMax = start.heightMax ?? 0;
  const nextHeightMin = next.heightMin ?? 0;
  const nextHeightMax = next.heightMax ?? 0;
  if (startHeightMin !== nextHeightMin || startHeightMax !== nextHeightMax) {
    changes.push(
      `身長 ${heightRangeLabel(startHeightMin, startHeightMax)} → ${heightRangeLabel(nextHeightMin, nextHeightMax)}`,
    );
  }
  if (start.maritals.join("|") !== next.maritals.join("|")) {
    changes.push(`婚姻歴 ${martialLabelList(start.maritals)} → ${martialLabelList(next.maritals)}`);
  }
  if (start.prefectures.join("|") !== next.prefectures.join("|")) {
    changes.push(`地域 ${prefectureListLabel(start.prefectures)} → ${prefectureListLabel(next.prefectures)}`);
  }
  return changes;
}

function conditionKey(conditions: Conditions): string {
  return [
    conditions.incomeMin,
    conditions.incomeMax,
    conditions.heightMin ?? 0,
    conditions.heightMax ?? 0,
    conditions.ageFrom,
    conditions.ageTo,
    conditions.maritals.join("|"),
    conditions.prefectures.join("|"),
  ].join(":");
}

/**
 * 変更コストと到達人数の Pareto 最適な案を列挙する。
 *
 * 1手ずつ条件をゆるめ、組み合わせを幅優先で試す。同じ条件の組み合わせは1回だけ評価し、
 * 探索ノード数と変更コストに上限を設ける。返すのは「これ以上コストをかけずに人数を増やせない」
 * 案だけで、安い案から並ぶ。母数が変わる案（年齢・地域）には changesBase を立てる。
 */
export function paretoRelaxations(
  dataset: Dataset,
  conditions: Conditions,
  target: number,
  options: ParetoOptions = {},
): ParetoResult {
  const axes = options.axes ?? (Object.keys(DEFAULT_COSTS) as AxisKey[]);
  const costs = { ...DEFAULT_COSTS, ...options.costs };
  const maxSteps = Math.max(1, Math.min(options.maxSteps ?? 3, 6));
  const maxNodes = Math.max(1, Math.min(options.maxNodes ?? 1500, 20000));
  const maxCost = options.maxCost ?? 12;

  if (axes.length === 0) {
    return { available: false, reason: "動かしてよい条件を1つ以上選んでください。", target, points: [], evaluated: 0, truncated: false, reached: false };
  }
  if (!Number.isFinite(target) || target <= 0) {
    return { available: false, reason: "目標の人数を1人以上で指定してください。", target, points: [], evaluated: 0, truncated: false, reached: false };
  }

  const start = computeEstimate(dataset, conditions);
  if (!start.complete || start.matched <= 0) {
    return { available: false, reason: "いまの条件では推計できません。条件を変えてください。", target, points: [], evaluated: 0, truncated: false, reached: false };
  }
  if (start.matched >= target) {
    return { available: true, reason: "いまの条件で目標に届いています。", target, points: [], evaluated: 0, truncated: false, reached: true };
  }

  const startKey = conditionKey(conditions);
  const visited = new Set<string>([startKey]);
  const queue: { conditions: Conditions; steps: ParetoStep[]; cost: number }[] = [
    { conditions, steps: [], cost: 0 },
  ];
  const points: ParetoPoint[] = [];
  let evaluated = 1;
  let truncated = false;

  while (queue.length > 0) {
    const node = queue.shift();
    if (!node) break;
    if (node.steps.length >= maxSteps) continue;

    const moves = candidateMoves(node.conditions, axes)
      .map((move) => ({ move, cost: costs[move.axis] ?? 0 }))
      .filter(({ cost }) => cost > 0 && node.cost + cost <= maxCost)
      .sort((a, b) => a.cost - b.cost || a.move.label.localeCompare(b.move.label, "ja"));

    for (const { move, cost } of moves) {
      const key = conditionKey(move.conditions);
      if (visited.has(key)) continue;
      if (evaluated >= maxNodes) {
        truncated = true;
        break;
      }
      visited.add(key);
      evaluated += 1;

      const estimate = computeEstimate(dataset, move.conditions);
      if (!estimate.complete || estimate.matched <= start.matched) continue;

      const steps = [...node.steps, { label: move.label, detail: move.detail, cost }];
      const totalCost = node.cost + cost;
      const ageChanged = move.conditions.ageFrom !== conditions.ageFrom || move.conditions.ageTo !== conditions.ageTo;
      const regionChanged = move.conditions.prefectures.join("|") !== conditions.prefectures.join("|");

      points.push({
        steps,
        cost: totalCost,
        matched: estimate.matched,
        conditions: move.conditions,
        changes: summarizeChanges(conditions, move.conditions),
        changesBase: ageChanged || regionChanged,
      });
      queue.push({ conditions: move.conditions, steps, cost: totalCost });
    }
    if (truncated) break;
  }

  const frontier: ParetoPoint[] = [];
  let best = 0;
  for (const point of [...points].sort((a, b) => a.cost - b.cost || b.matched - a.matched)) {
    if (point.matched <= best) continue;
    best = point.matched;
    frontier.push(point);
  }

  return {
    available: true,
    target,
    points: frontier,
    evaluated,
    truncated,
    reached: frontier.some((point) => point.matched >= target),
    reason: frontier.length === 0 ? "これ以上ゆるめても人数は増えませんでした。" : undefined,
  };
}