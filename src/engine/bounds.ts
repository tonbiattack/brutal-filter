import { ageClasses, isNational } from "./dataset";
import { heightSplit, incomeSplit, maritalCountOf } from "./estimate";
import type { Conditions, Dataset, Marital } from "./types";

/**
 * 相関を仮定しないときの同時該当人数の範囲（Fréchet の不等式）。
 *
 * 年齢・性別・地域ごとに、婚姻歴・年収・身長のそれぞれの割合（周辺分布）は
 * 公表値から分かる。しかし「未婚かつ年収500万円以上」のような同時分布は
 * 公表されていない。そこで、周辺分布だけから数学的に言える下限・上限を出す。
 *
 *   下限 = max(0, p1 + p2 + p3 − 2)
 *   上限 = min(p1, p2, p3)
 *
 * 下限は「該当ができるだけ重ならない」場合、上限は「できるだけ重なる」場合。
 * 実際の値はこの間に必ず入るが、幅が広いときは「その条件の組み合わせが
 * 実際にどれくらい重なるか」をデータが語っていない、という意味になる。
 * 信頼区間ではない（確率モデルではなく、不等式から出る範囲）。
 */
export interface FrechetBounds {
  lower: number;
  upper: number;
  available: boolean;
  unavailableReason?: string;
  /** 幅が母数のどれくらいかを示す（0〜1）。広いほど解釈に注意。 */
  widthRatio: number;
}

function normalizeMaritals(maritals: Marital[]): Marital[] {
  if (maritals.includes("any") || maritals.length === 0) return ["any"];
  return [...new Set(maritals)];
}

export function frechetBounds(dataset: Dataset, conditions: Conditions): FrechetBounds {
  const { sex, ageFrom, ageTo } = conditions;
  const prefectures = isNational(conditions.prefectures)
    ? ["00000"]
    : [...new Set(conditions.prefectures)];
  const maritals = normalizeMaritals(conditions.maritals);

  let incomeMin = Math.max(0, conditions.incomeMin);
  let incomeMax = Math.max(0, conditions.incomeMax);
  if (incomeMax > 0 && incomeMin > incomeMax) {
    [incomeMin, incomeMax] = [incomeMax, incomeMin];
  } else if (incomeMax > 0 && incomeMin === incomeMax) {
    incomeMax = 0;
  }
  const incomeApplied = incomeMin > 0 || incomeMax > 0;

  const rawMin = Math.max(0, conditions.heightMin ?? 0);
  const rawMax = Math.max(0, conditions.heightMax ?? 0);
  const heightMin = rawMax > 0 && rawMin > rawMax ? rawMax : rawMin;
  const heightMax = rawMax > 0 && rawMin > rawMax ? rawMin : rawMax;
  const heightApplied = heightMin > 0 || heightMax > 0;

  let lower = 0;
  let upper = 0;
  let base = 0;

  for (let index = ageFrom; index <= ageTo; index += 1) {
    const age = ageClasses[index];
    if (!age) continue;

    for (const prefecture of prefectures) {
      const cell = dataset.census[prefecture]?.[sex]?.[age.code];
      if (!cell || cell.any <= 0) {
        return {
          lower: 0,
          upper: 0,
          available: false,
          unavailableReason: `${age.label}の国勢調査の値がありません。`,
          widthRatio: 0,
        };
      }

      const population = cell.any;
      const maritalShare = maritalCountOf(cell, maritals) / population;

      let incomeShare = 1;
      if (incomeApplied) {
        const split = incomeSplit(
          dataset,
          prefecture,
          sex,
          age.code,
          "any",
          incomeMin,
          incomeMax,
        );
        if (!split.available) {
          return {
            lower: 0,
            upper: 0,
            available: false,
            unavailableReason: `${age.label}の所得分布が公表されていません。`,
            widthRatio: 0,
          };
        }
        incomeShare = split.rate;
      }

      let heightShare = 1;
      if (heightApplied) {
        const split = heightSplit(dataset, sex, age.code, heightMin, heightMax);
        if (!split.available) {
          return {
            lower: 0,
            upper: 0,
            available: false,
            unavailableReason: `${age.label}の身長の平均・標準偏差が公表されていません。`,
            widthRatio: 0,
          };
        }
        heightShare = split.rate;
      }

      const ageLower = Math.max(0, maritalShare + incomeShare + heightShare - 2);
      const ageUpper = Math.min(maritalShare, incomeShare, heightShare);
      lower += population * ageLower;
      upper += population * ageUpper;
      base += population;
    }
  }

  return {
    lower,
    upper,
    available: true,
    widthRatio: base > 0 ? (upper - lower) / base : 0,
  };
}
