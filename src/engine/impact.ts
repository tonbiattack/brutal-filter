import { ageClasses, heightRangeLabel, prefectureListLabel } from "./dataset";
import { ageRangeLabel, computeEstimate } from "./estimate";
import type { Conditions, Dataset } from "./types";

export type ImpactKey = "age" | "prefecture" | "marital" | "income" | "height";

export interface ImpactRow {
  key: ImpactKey;
  /** 現在の条件の呼び方 */
  label: string;
  /** その条件を外したときの呼び方 */
  relaxedLabel: string;
  /** 条件を外したときの推計人数 */
  matched: number;
  /** 条件を外すことで増える人数 */
  delta: number;
  /** 条件を外したときの倍率（現在が0人のときは null） */
  multiplier: number | null;
  /** その条件を外した推計が完結しているか */
  available: boolean;
  reason: string | null;
  /** 外したときの増加が最も大きい条件 */
  binding: boolean;
}

const MARITAL_LABEL: Record<string, string> = {
  any: "こだわらない（総数）",
  never: "未婚",
  married: "有配偶（既婚）",
  widowed: "死別",
  divorced: "離別",
};

function maritalLabel(maritals: Conditions["maritals"]): string {
  if (maritals.includes("any")) return "こだわらない（総数）";
  return maritals.map((marital) => MARITAL_LABEL[marital]).join("・");
}

/**
 * 条件を1つずつ外したときの人数を比べ、どの条件が最も効いているかを返す。
 * 相関する条件を同時に外さない（各条件の寄与を混ぜない）ための分析。
 */
export function impactOfConditions(dataset: Dataset, conditions: Conditions): ImpactRow[] {
  const current = computeEstimate(dataset, conditions);
  const currentComplete = current.complete;
  const relaxations: { key: ImpactKey; label: string; relaxedLabel: string; next: Conditions }[] = [];

  const ageApplied = conditions.ageFrom > 0 || conditions.ageTo < ageClasses.length - 1;
  if (ageApplied) {
    relaxations.push({
      key: "age",
      label: ageRangeLabel(conditions.ageFrom, conditions.ageTo),
      relaxedLabel: ageRangeLabel(0, ageClasses.length - 1),
      next: { ...conditions, ageFrom: 0, ageTo: ageClasses.length - 1 },
    });
  }

  const prefecturesApplied = !(conditions.prefectures.length === 1 && conditions.prefectures[0] === "00000");
  if (prefecturesApplied) {
    relaxations.push({
      key: "prefecture",
      label: prefectureListLabel(conditions.prefectures),
      relaxedLabel: "全国",
      next: { ...conditions, prefectures: ["00000"] },
    });
  }

  if (!conditions.maritals.includes("any")) {
    relaxations.push({
      key: "marital",
      label: maritalLabel(conditions.maritals),
      relaxedLabel: "こだわらない（総数）",
      next: { ...conditions, maritals: ["any"] },
    });
  }

  if (conditions.incomeMin > 0 || conditions.incomeMax > 0) {
    relaxations.push({
      key: "income",
      label: current.incomeLabel,
      relaxedLabel: "所得の指定なし",
      next: { ...conditions, incomeMin: 0, incomeMax: 0 },
    });
  }

  const heightMin = conditions.heightMin ?? 0;
  const heightMax = conditions.heightMax ?? 0;
  if (heightMin > 0 || heightMax > 0) {
    relaxations.push({
      key: "height",
      label: heightRangeLabel(heightMin, heightMax),
      relaxedLabel: "身長の指定なし",
      next: { ...conditions, heightMin: 0, heightMax: 0 },
    });
  }

  const rows = relaxations.map((relaxation) => {
    const relaxed = computeEstimate(dataset, relaxation.next);
    // 現在の条件と外した条件の両方が完結しているときだけ比較する。
    const available = currentComplete && relaxed.complete;
    const matched = available ? relaxed.matched : 0;
    return {
      key: relaxation.key,
      label: relaxation.label,
      relaxedLabel: relaxation.relaxedLabel,
      matched,
      delta: matched - current.matched,
      multiplier: current.matched > 0 && available ? matched / current.matched : null,
      available,
      reason: available
        ? null
        : (current.unavailableReason ??
          current.baseUnavailableReason ??
          current.incomeUnavailableReason ??
          current.heightUnavailableReason ??
          relaxed.unavailableReason ??
          relaxed.baseUnavailableReason ??
          relaxed.incomeUnavailableReason ??
          relaxed.heightUnavailableReason),
      binding: false,
    };
  });

  const positive = rows.filter((row) => row.available && row.delta > 0);
  if (positive.length > 0) {
    const max = Math.max(...positive.map((row) => row.multiplier ?? 0));
    for (const row of positive) {
      if (row.multiplier !== null && Math.abs(row.multiplier - max) < 1e-9) {
        row.binding = true;
        break;
      }
    }
  }


  return rows;
}
