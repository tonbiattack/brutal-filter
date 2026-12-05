import { ageClasses } from "./dataset";
import { computeEstimate } from "./estimate";
import type { Conditions, Dataset, Estimate } from "./types";

export type HeatmapAxis = "income" | "height" | "age";

export interface HeatmapBucket {
  id: string;
  label: string;
  /** 軸を短く書いたもの（表の見出し用） */
  short: string;
  overrides: Partial<Conditions>;
}

export interface HeatmapCell {
  row: number;
  col: number;
  matched: number;
  base: number;
  percentage: number;
  matchedCorrected: number;
  matchedTheoreticalMax: number;
  complete: boolean;
  reason: string | null;
}

export interface HeatmapData {
  rows: HeatmapBucket[];
  cols: HeatmapBucket[];
  cells: HeatmapCell[][];
  maxMatched: number;
  maxPercentage: number;
  anyUnavailable: boolean;
}

export const HEATMAP_AXIS_LABEL: Record<HeatmapAxis, string> = {
  income: "年収",
  height: "身長",
  age: "年齢",
};

export const HEATMAP_PRESETS: { row: HeatmapAxis; col: HeatmapAxis; label: string }[] = [
  { row: "income", col: "height", label: "年収 × 身長" },
  { row: "income", col: "age", label: "年収 × 年齢" },
  { row: "height", col: "age", label: "身長 × 年齢" },
];

function incomeBuckets(): HeatmapBucket[] {
  const bounds = [0, 300, 500, 700, 1000, 0];
  return bounds.slice(0, -1).map((min, index) => {
    const max = bounds[index + 1];
    const label =
      max === 0
        ? "1000万円以上"
        : min === 0
          ? `${max}万円未満`
          : `${min}〜${max}万円未満`;
    return {
      id: `income-${min}-${max}`,
      label,
      short: label,
      overrides: { incomeMin: min, incomeMax: max },
    };
  });
}

function heightBuckets(): HeatmapBucket[] {
  const bounds = [160, 170, 180, 0];
  return bounds.map((max, index) => {
    const min = index === 0 ? 0 : bounds[index - 1];
    const label =
      max === 0 ? "180cm以上" : min === 0 ? `${max}cm未満` : `${min}〜${max}cm未満`;
    return {
      id: `height-${min}-${max}`,
      label,
      short: label,
      overrides: { heightMin: min, heightMax: max },
    };
  });
}

function ageBuckets(): HeatmapBucket[] {
  return ageClasses.map((age, index) => ({
    id: `age-${age.code}`,
    label: age.label,
    short: age.label,
    overrides: { ageFrom: index, ageTo: index },
  }));
}

export function bucketsFor(axis: HeatmapAxis): HeatmapBucket[] {
  if (axis === "income") return incomeBuckets();
  if (axis === "height") return heightBuckets();
  return ageBuckets();
}

function reasonOf(estimate: Estimate): string | null {
  return (
    estimate.unavailableReason ??
    estimate.baseUnavailableReason ??
    estimate.incomeUnavailableReason ??
    estimate.heightUnavailableReason
  );
}

/**
 * 2軸の組み合わせごとに、その他の条件を固定した推計を返す。
 * 年収・身長は「指定した範囲」の区間、年齢は5歳階級で区切る（重複しない区間）。
 */
export function buildHeatmap(
  dataset: Dataset,
  conditions: Conditions,
  rowAxis: HeatmapAxis,
  colAxis: HeatmapAxis,
): HeatmapData {
  const rows = bucketsFor(rowAxis);
  const cols = bucketsFor(colAxis);
  let maxMatched = 0;
  let maxPercentage = 0;
  let anyUnavailable = false;

  const cells = rows.map((rowBucket, rowIndex) =>
    cols.map((colBucket, colIndex) => {
      const next: Conditions = { ...conditions, ...rowBucket.overrides, ...colBucket.overrides };
      const estimate = computeEstimate(dataset, next);
      const complete = estimate.complete;
      if (!complete) anyUnavailable = true;
      if (complete) {
        maxMatched = Math.max(maxMatched, estimate.matched);
        maxPercentage = Math.max(maxPercentage, estimate.percentage);
      }
      return {
        row: rowIndex,
        col: colIndex,
        matched: estimate.matched,
        base: estimate.base,
        percentage: estimate.percentage,
        matchedCorrected: estimate.matchedCorrected,
        matchedTheoreticalMax: estimate.matchedTheoreticalMax,
        complete,
        reason: complete ? null : reasonOf(estimate),
      };
    }),
  );

  return { rows, cols, cells, maxMatched, maxPercentage, anyUnavailable };
}

/** セルを選んだときに反映する条件（その他の条件は維持）。 */
export function conditionsForCell(
  conditions: Conditions,
  rows: HeatmapBucket[],
  cols: HeatmapBucket[],
  row: number,
  col: number,
): Conditions {
  return { ...conditions, ...rows[row]?.overrides, ...cols[col]?.overrides };
}
