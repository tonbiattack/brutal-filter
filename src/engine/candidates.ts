import {
  ageClasses,
  HEIGHT_MAX_OPTIONS,
  HEIGHT_OPTIONS,
  INCOME_MAX_OPTIONS,
  INCOME_OPTIONS,
  prefectureLabel,
} from "./dataset";
import { computeEstimate } from "./estimate";
import { serializeConditions } from "./url";
import type { Conditions, Dataset, Estimate, Marital } from "./types";

/** 緩和できる条件の軸。 */
export type AxisKey = "age" | "income" | "height" | "marital" | "prefecture";

export const AXIS_LABEL: Record<AxisKey, string> = {
  age: "年齢",
  income: "年収",
  height: "身長",
  marital: "婚姻歴",
  prefecture: "都道府県",
};

export const ALL_AXES: AxisKey[] = ["age", "income", "height", "marital", "prefecture"];

export interface CandidateChange {
  axis: AxisKey;
  field: keyof Conditions;
  /** 変更前の表示（数値そのものではなく、人が読める形） */
  from: string;
  /** 変更後の表示 */
  to: string;
  label: string;
}

export interface RelaxCandidate {
  id: string;
  changes: CandidateChange[];
  conditions: Conditions;
  axes: AxisKey[];
}

const MARITAL_LABEL: Record<Marital, string> = {
  any: "こだわらない",
  never: "未婚",
  married: "有配偶",
  widowed: "死別",
  divorced: "離別",
};

function nextLowerIncome(min: number): number | null {
  if (min <= 0) return null;
  const lower = [...INCOME_OPTIONS].filter((value) => value < min).sort((a, b) => b - a)[0];
  return lower ?? 0;
}

function nextHigherIncome(max: number, min: number): number | null {
  if (max <= 0) return null;
  const higher = [...INCOME_MAX_OPTIONS].filter((value) => value > max).sort((a, b) => a - b)[0];
  // 下限を下回る上限は設定しない。
  if (higher !== undefined && higher > min) return higher;
  return 0;
}

/**
 * 条件を「少しだけ」緩めた候補を作る。1候補につき1軸だけを動かし、
 * 年収の下限を1階級下げる／年齢の上限を1階級広げる、といった段階的な変更にする。
 * 変える条件を axes で絞れる（逆算シミュレーターと共有）。
 */
export function relaxCandidates(
  conditions: Conditions,
  axes: AxisKey[] = ALL_AXES,
): RelaxCandidate[] {
  const enabled = new Set(axes);
  const candidates: RelaxCandidate[] = [];
  const seen = new Set<string>([serializeConditions(conditions)]);
  const last = ageClasses.length - 1;
  const heightMin = conditions.heightMin ?? 0;
  const heightMax = conditions.heightMax ?? 0;

  const push = (change: CandidateChange, next: Conditions) => {
    const key = serializeConditions(next);
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ id: `${change.axis}-${key}`, changes: [change], conditions: next, axes: [change.axis] });
  };

  if (enabled.has("age")) {
    if (conditions.ageTo < last) {
      push(
        {
          axis: "age",
          field: "ageTo",
          from: ageClasses[conditions.ageTo].label,
          to: ageClasses[conditions.ageTo + 1].label,
          label: `年齢の上限を${ageClasses[conditions.ageTo].label}から${ageClasses[conditions.ageTo + 1].label}へ`,
        },
        { ...conditions, ageTo: conditions.ageTo + 1 },
      );
    }
    if (conditions.ageFrom > 0) {
      push(
        {
          axis: "age",
          field: "ageFrom",
          from: ageClasses[conditions.ageFrom].label,
          to: ageClasses[conditions.ageFrom - 1].label,
          label: `年齢の下限を${ageClasses[conditions.ageFrom].label}から${ageClasses[conditions.ageFrom - 1].label}へ`,
        },
        { ...conditions, ageFrom: conditions.ageFrom - 1 },
      );
    }
  }

  if (enabled.has("income")) {
    const lower = nextLowerIncome(conditions.incomeMin);
    if (lower !== null) {
      push(
        {
          axis: "income",
          field: "incomeMin",
          from: `${conditions.incomeMin}万円`,
          to: lower === 0 ? "下限なし" : `${lower}万円`,
          label:
            lower === 0
              ? "年収の下限を外す"
              : `年収の下限を${conditions.incomeMin}万円から${lower}万円へ`,
        },
        { ...conditions, incomeMin: lower },
      );
    }
    const higher = nextHigherIncome(conditions.incomeMax, conditions.incomeMin);
    if (higher !== null) {
      push(
        {
          axis: "income",
          field: "incomeMax",
          from: `${conditions.incomeMax}万円`,
          to: higher === 0 ? "上限なし" : `${higher}万円`,
          label:
            higher === 0
              ? "年収の上限を外す"
              : `年収の上限を${conditions.incomeMax}万円から${higher}万円へ`,
        },
        { ...conditions, incomeMax: higher },
      );
    }
  }

  if (enabled.has("height") && (heightMin > 0 || heightMax > 0)) {
    if (heightMin > 0) {
      const lower = [...HEIGHT_OPTIONS].filter((value) => value < heightMin).sort((a, b) => b - a)[0];
      const next = lower ?? 0;
      push(
        {
          axis: "height",
          field: "heightMin",
          from: `${heightMin}cm`,
          to: next === 0 ? "指定なし" : `${next}cm`,
          label: next === 0 ? "身長の下限を外す" : `身長の下限を${heightMin}cmから${next}cmへ`,
        },
        { ...conditions, heightMin: next },
      );
    }
    if (heightMax > 0) {
      const higher = [...HEIGHT_MAX_OPTIONS]
        .filter((value) => value > heightMax)
        .sort((a, b) => a - b)[0];
      const next = higher ?? 0;
      push(
        {
          axis: "height",
          field: "heightMax",
          from: `${heightMax}cm`,
          to: next === 0 ? "上限なし" : `${next}cm`,
          label: next === 0 ? "身長の上限を外す" : `身長の上限を${heightMax}cmから${next}cmへ`,
        },
        { ...conditions, heightMax: next },
      );
    }
  }

  if (enabled.has("marital") && !conditions.maritals.includes("any")) {
    for (const marital of ["never", "married", "widowed", "divorced"] as Marital[]) {
      if (conditions.maritals.includes(marital)) continue;
      push(
        {
          axis: "marital",
          field: "maritals",
          from: conditions.maritals.map((value) => MARITAL_LABEL[value]).join("・"),
          to: [...conditions.maritals, marital].map((value) => MARITAL_LABEL[value]).join("・"),
          label: `婚姻歴に${MARITAL_LABEL[marital]}を加える`,
        },
        { ...conditions, maritals: [...conditions.maritals, marital] },
      );
    }
  }

  if (
    enabled.has("prefecture") &&
    !(conditions.prefectures.length === 1 && conditions.prefectures[0] === "00000")
  ) {
    if (conditions.prefectures.length > 1) {
      const dropped = conditions.prefectures[conditions.prefectures.length - 1];
      push(
        {
          axis: "prefecture",
          field: "prefectures",
          from: conditions.prefectures.map(prefectureLabel).join("・"),
          to: conditions.prefectures.slice(0, -1).map(prefectureLabel).join("・"),
          label: `${prefectureLabel(dropped)}を条件から外す`,
        },
        { ...conditions, prefectures: conditions.prefectures.slice(0, -1) },
      );
    } else {
      push(
        {
          axis: "prefecture",
          field: "prefectures",
          from: prefectureLabel(conditions.prefectures[0]),
          to: "全国",
          label: "都道府県を全国に広げる",
        },
        { ...conditions, prefectures: ["00000"] },
      );
    }
  }

  return candidates;
}

export type SolverStatus = "already" | "found" | "unreachable" | "unavailable";

export interface SolverCandidate {
  changes: CandidateChange[];
  conditions: Conditions;
  axes: AxisKey[];
  estimate: Estimate;
}

export interface SolverResult {
  status: SolverStatus;
  target: number;
  current: Estimate;
  /** 目標を満たした候補（変更する軸の少ない順） */
  candidates: SolverCandidate[];
  /** 目標に届かなかったが、到達できた最大の候補 */
  best: SolverCandidate | null;
  /** 探索した候補数 */
  explored: number;
  /** 到達できる最大の人数（完結した候補がないときは null） */
  maxReachable: number | null;
  note: string;
}

const MAX_EXPLORED = 400;

/**
 * 目標人数以上になる条件の組み合わせを、緩和候補を1〜2段階たどって探す。
 * 変更した軸の数でまとめ、その中で目標人数に近い順に並べる（異なる単位の変更を同じ物差しで評価しない）。
 */
export function solveTarget(
  dataset: Dataset,
  conditions: Conditions,
  target: number,
  axes: AxisKey[] = ALL_AXES,
  maxSteps = 2,
): SolverResult {
  const current = computeEstimate(dataset, conditions);
  const candidates: SolverCandidate[] = [];
  let best: SolverCandidate | null = null;
  let explored = 0;
  let completeNodes = 0;
  const seen = new Set<string>([serializeConditions(conditions)]);

  if (current.complete && current.matched >= target) {
    return {
      status: "already",
      target,
      current,
      candidates: [],
      best: null,
      explored: 1,
      maxReachable: current.matched,
      note: "現在の条件ですでに目標人数を満たしています。",
    };
  }

  type Node = { conditions: Conditions; changes: CandidateChange[]; axes: AxisKey[] };
  let frontier: Node[] = [{ conditions, changes: [], axes: [] }];

  for (let depth = 1; depth <= maxSteps && frontier.length > 0 && explored < MAX_EXPLORED; depth += 1) {
    const nextFrontier: Node[] = [];
    outer: for (const node of frontier) {
      for (const candidate of relaxCandidates(node.conditions, axes)) {
        const key = serializeConditions(candidate.conditions);
        if (seen.has(key)) continue;
        seen.add(key);
        if (explored >= MAX_EXPLORED) break outer;
        explored += 1;
        const estimate = computeEstimate(dataset, candidate.conditions);
        if (!estimate.complete) continue;
        completeNodes += 1;
        const merged: SolverCandidate = {
          changes: [...node.changes, ...candidate.changes],
          conditions: candidate.conditions,
          axes: [...new Set([...node.axes, ...candidate.axes])],
          estimate,
        };
        if (best === null || estimate.matched > best.estimate.matched) best = merged;
        if (estimate.matched >= target) {
          candidates.push(merged);
        } else if (depth < maxSteps) {
          nextFrontier.push({
            conditions: candidate.conditions,
            changes: merged.changes,
            axes: merged.axes,
          });
        }
      }
    }
    frontier = nextFrontier;
  }

  candidates.sort((a, b) => {
    if (a.axes.length !== b.axes.length) return a.axes.length - b.axes.length;
    return Math.abs(a.estimate.matched - target) - Math.abs(b.estimate.matched - target);
  });

  if (candidates.length > 0) {
    return {
      status: "found",
      target,
      current,
      candidates: candidates.slice(0, 12),
      best,
      explored,
      maxReachable: best?.estimate.matched ?? null,
      note: "変更する条件が少ない順に並べています。条件どうしは独立ではなく、変更の大きさも軸ごとに違うため、候補どうしの優劣を示すものではありません。",
    };
  }

  if (completeNodes === 0) {
    return {
      status: "unavailable",
      target,
      current,
      candidates: [],
      best: null,
      explored,
      maxReachable: null,
      note: "探索した範囲に、欠損なく推計できる条件がありませんでした。",
    };
  }

  return {
    status: "unreachable",
    target,
    current,
    candidates: [],
    best,
    explored,
    maxReachable: best?.estimate.matched ?? null,
    note: "この範囲の緩和では目標人数に届きませんでした。到達できた最大の条件を表示しています。",
  };
}
