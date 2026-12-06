import { FIRST_MARRIAGE_2020, type FirstMarriageRate } from "../data/research";
import type { Sex } from "./types";

export interface Horizon {
  years: number;
  probability: number;
}

export interface FirstMarriageCurvePoint {
  age: number;
  ratePerThousand: number;
  annualProbability: number;
  cumulative: number;
}

export interface FirstMarriageProjection {
  available: boolean;
  reason: string | null;
  sex: Sex;
  startAge: number;
  horizons: Horizon[];
  curve: FirstMarriageCurvePoint[];
  sourceYear: number;
  basis: "period";
}

/** 年齢に対応する初婚率（未婚者人口千対）を返す。範囲外は null。 */
export function firstMarriageRate(sex: Sex, age: number): FirstMarriageRate | null {
  if (!Number.isFinite(age) || age < 15 || age > 120) return null;
  const table = FIRST_MARRIAGE_2020[sex];
  return table.rates.find((rate) => age >= rate.from && age <= rate.to) ?? null;
}

/**
 * 期間初婚率から、指定した年数の累積初婚確率 1 − ∏(1 − h_t) を計算する。
 *
 * これは「その年齢の未婚者全体」の期間指標であり、個人の結婚確率ではありません。
 * 希望条件に合う相手との結婚でもありません。年齢以外の属性は反映しません。
 */
export function firstMarriageProjection(
  sex: Sex,
  startAge: number,
  horizons: number[] = [1, 3, 5],
): FirstMarriageProjection {
  const table = FIRST_MARRIAGE_2020[sex];
  const empty: FirstMarriageProjection = {
    available: false,
    reason: null,
    sex,
    startAge,
    horizons: [],
    curve: [],
    sourceYear: table.year,
    basis: "period",
  };

  if (!Number.isFinite(startAge) || startAge < 15 || startAge > 79) {
    return { ...empty, reason: "年齢が15～79歳の範囲外のため、初婚率の参考値を計算できません。" };
  }
  if (!firstMarriageRate(sex, startAge)) {
    return { ...empty, reason: "この年齢の初婚率が公表資料に見つかりません。" };
  }

  const maxYears = Math.max(...horizons.filter((years) => years > 0), 1);
  const curve: FirstMarriageCurvePoint[] = [];
  let survival = 1;
  const probabilities = new Map<number, number>();

  for (let offset = 0; offset < maxYears; offset += 1) {
    const age = startAge + offset;
    const rate = firstMarriageRate(sex, age);
    if (!rate) {
      return { ...empty, reason: `${age}歳の初婚率が公表資料の範囲外です。` };
    }
    const annualProbability = Math.min(1, Math.max(0, rate.perThousand / 1000));
    survival *= 1 - annualProbability;
    const cumulative = 1 - survival;
    curve.push({
      age,
      ratePerThousand: rate.perThousand,
      annualProbability,
      cumulative,
    });
    for (const years of horizons) {
      if (years === offset + 1) probabilities.set(years, cumulative);
    }
  }

  return {
    available: true,
    reason: null,
    sex,
    startAge,
    horizons: horizons
      .filter((years) => years > 0)
      .map((years) => ({ years, probability: probabilities.get(years) ?? 0 })),
    curve,
    sourceYear: table.year,
    basis: "period",
  };
}

/** 1年あたりの初婚率を、指定年数ぶん一定とみなした場合の参考値。 */
export function constantHazardProjection(annualProbability: number, years: number): number {
  if (!Number.isFinite(annualProbability) || !Number.isFinite(years) || years <= 0) return 0;
  const p = Math.min(1, Math.max(0, annualProbability));
  return 1 - (1 - p) ** years;
}
