import { describe, expect, it } from "vitest";
import datasetJson from "../data/dataset.json";
import type { Conditions, Dataset } from "./types";
import { computeEstimate } from "./estimate";

/**
 * 独立再計算。
 *
 * 推計エンジンの数字が正しいかを、エンジンの関数を使わずに
 * dataset.json から素直に積み上げ直して照合するためのテスト。
 * 実装を変えたときに、代表的な条件の数字が動いたらここで気づけるようにする。
 */
const dataset = datasetJson as unknown as Dataset;

const SEX = ["male", "female"] as const;

/** 国勢調査の年齢階級 → 就業構造基本調査の年齢区分。 */
const ESTAT_AGE: Record<string, string> = {
  "15_19": "01",
  "20_24": "02",
  "25_29": "03",
  "30_34": "04",
  "35_39": "05",
  "40_44": "06",
  "45_49": "07",
  "50_54": "08",
  "55_59": "09",
  "60_64": "10",
  "65_69": "11",
  "70_74": "12",
  "75_79": "13",
  "80_84": "13",
  "85_plus": "13",
};

/** 婚姻区分。未婚は「うち未婚」、それ以外は「総数 − うち未婚」を使う。 */
type IncomeClass = "any" | "never" | "nonNever";

function incomeClassOf(marital: string): IncomeClass {
  if (marital === "any") return "any";
  if (marital === "never") return "never";
  return "nonNever";
}

function incomeCell(
  pref: string,
  sex: "male" | "female",
  ageCode: string,
  klass: IncomeClass,
) {
  const estat = ESTAT_AGE[ageCode];
  const any = dataset.income[pref]?.[sex]?.[estat]?.any;
  if (!any) return null;
  if (klass === "any") return any;
  const never = dataset.income[pref]?.[sex]?.[estat]?.never;
  if (klass === "never") return never ?? null;
  if (!never) return null;
  const byClass = any.byClass.map((value, index) =>
    Math.max(0, value - (never.byClass[index] ?? 0)),
  );
  return {
    total: Math.max(0, any.total - never.total),
    byClass,
    unknown: Math.max(0, any.unknown - never.unknown),
    flags: any.flags,
  };
}

function nonEmployed(
  pref: string,
  sex: "male" | "female",
  ageCode: string,
  klass: IncomeClass,
) {
  const estat = ESTAT_AGE[ageCode];
  const any = dataset.nonEmployed[pref]?.[sex]?.[estat]?.any;
  if (!any) return null;
  if (klass === "any") return any.count;
  const never = dataset.nonEmployed[pref]?.[sex]?.[estat]?.never;
  if (klass === "never") return never?.count ?? null;
  if (!never) return null;
  return Math.max(0, any.count - never.count);
}

/** 所得条件を満たす割合。エンジンと同じ定義を、別の書き方で。 */
function incomeRate(
  pref: string,
  sex: "male" | "female",
  ageCode: string,
  klass: IncomeClass,
  incomeMin: number,
  incomeMax: number,
) {
  const income = incomeCell(pref, sex, ageCode, klass);
  const notWorking = nonEmployed(pref, sex, ageCode, klass);
  if (!income || notWorking === null) return null;
  if (income.flags.missing || income.flags.suppressed) return null;

  const atLeast = income.byClass.reduce((sum, value, index) => {
    const cls = dataset.meta.incomeClasses[index];
    if (!cls) return sum;
    const inRange = cls.min >= incomeMin && (incomeMax <= 0 || cls.min < incomeMax);
    return inRange ? sum + value : sum;
  }, 0);

  const denominator = income.total + notWorking;
  if (denominator <= 0) return null;
  return atLeast / denominator;
}

/** 標準正規分布の上側確率（別実装: Zelen & Severo の近似）。 */
function normalSurvivalAlternate(value: number, mean: number, sd: number) {
  if (sd <= 0) return 1;
  const z = (value - mean) / sd;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const poly =
    t *
    (0.319381530 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const cdf = z >= 0 ? 1 - density * poly : density * poly;
  return 1 - cdf;
}

function heightRate(
  sex: "male" | "female",
  ageCode: string,
  heightMin: number,
  heightMax: number,
) {
  if (heightMin <= 0 && heightMax <= 0) return 1;
  const stat = dataset.meta.height[sex]?.[ageCode];
  if (!stat || stat.n <= 0 || stat.sd <= 0) return null;
  const min = Math.min(heightMin || 0, heightMax > 0 ? heightMax : Infinity);
  const maxBound = heightMax > 0 ? heightMax : Infinity;
  const lower = normalSurvivalAlternate(min, stat.mean, stat.sd);
  const upper = maxBound === Infinity ? 0 : normalSurvivalAlternate(maxBound, stat.mean, stat.sd);
  return Math.min(1, Math.max(0, lower - upper));
}

/** 条件から人数を積み上げる（独立実装）。 */
function independentMatched(conditions: Conditions) {
  const prefs = conditions.prefectures.length > 0 ? conditions.prefectures : ["00000"];
  const maritals = conditions.maritals.length > 0 ? conditions.maritals : ["any"];
  let base = 0;
  let matched = 0;
  let complete = true;

  for (let ageIndex = conditions.ageFrom; ageIndex <= conditions.ageTo; ageIndex += 1) {
    const age = dataset.meta.ageClasses[ageIndex];
    if (!age) continue;
    for (const pref of prefs) {
      const anyCell = dataset.census[pref]?.[conditions.sex]?.[age.code]?.any;
      if (typeof anyCell === "number") base += anyCell;
      else complete = false;
      for (const marital of maritals) {
        const cell = dataset.census[pref]?.[conditions.sex]?.[age.code]?.[
          marital as "any"
        ];
        if (typeof cell !== "number") {
          complete = false;
          continue;
        }
        const klass = incomeClassOf(marital);
        const rate =
          conditions.incomeMin <= 0 && conditions.incomeMax <= 0
            ? 1
            : incomeRate(
                pref,
                conditions.sex,
                age.code,
                klass,
                conditions.incomeMin,
                conditions.incomeMax,
              );
        const hRate = heightRate(
          conditions.sex,
          age.code,
          conditions.heightMin ?? 0,
          conditions.heightMax ?? 0,
        );
        if (rate === null || hRate === null) {
          complete = false;
          continue;
        }
        matched += cell * rate * hRate;
      }
    }
  }
  return { base, matched, complete };
}

function conditionsOf(patch: Partial<Conditions>): Conditions {
  return {
    sex: "female",
    ageFrom: 3,
    ageTo: 6,
    prefectures: ["13000"],
    maritals: ["never"],
    incomeMin: 500,
    incomeMax: 0,
    heightMin: 0,
    heightMax: 0,
    ...patch,
  };
}

const CASES: Array<[string, Conditions]> = [
  ["東京都・未婚・500万円以上", conditionsOf({})],
  [
    "東京都＋神奈川県・未婚と離別・500〜800万円",
    conditionsOf({
      prefectures: ["13000", "14000"],
      maritals: ["never", "divorced"],
      incomeMax: 800,
    }),
  ],
  [
    "全国・配偶者なし・所得指定なし",
    conditionsOf({
      prefectures: ["00000"],
      maritals: ["never", "widowed", "divorced"],
      incomeMin: 0,
    }),
  ],
  [
    "東京都・未婚・身長160〜180cm・500万円以上",
    conditionsOf({ heightMin: 160, heightMax: 180 }),
  ],
  [
    "男性25〜34歳・未婚・400万円以上",
    conditionsOf({
      sex: "male",
      ageFrom: 2,
      ageTo: 3,
      prefectures: ["00000"],
      incomeMin: 400,
    }),
  ],
];

describe("推計値の独立再計算", () => {
  it.each(CASES)("%s", (_label, conditions) => {
    const independent = independentMatched(conditions);
    const estimate = computeEstimate(dataset, conditions);
    expect(independent.complete).toBe(true);
    expect(estimate.complete).toBe(true);
    expect(independent.base).toBe(estimate.base);
    // 浮動小数の加算順が違うので、人数の1/1000未満の差は許容する
    expect(Math.abs(independent.matched - estimate.matched)).toBeLessThan(
      Math.max(0.001, independent.matched * 1e-9),
    );
  });

  it("47都道府県の合計は全国と一致する（母数・婚姻歴・推計人数）", () => {
    const all = dataset.meta.prefectures
      .map((pref) => pref.code)
      .filter((code) => code !== "00000");

    for (const sex of SEX) {
      for (const marital of ["any", "never", "married"] as const) {
        const national = computeEstimate(
          dataset,
          conditionsOf({
            sex,
            ageFrom: 0,
            ageTo: 14,
            prefectures: ["00000"],
            maritals: [marital],
            incomeMin: 300,
          }),
        );
        const sum = computeEstimate(
          dataset,
          conditionsOf({
            sex,
            ageFrom: 0,
            ageTo: 14,
            prefectures: all,
            maritals: [marital],
            incomeMin: 300,
          }),
        );
        expect(sum.base).toBe(national.base);
        // 全国は全国の所得分布、47都道府県はそれぞれの県の分布を使うため、
        // 合計は一致しない（実測の集計効果）。実測では最大でも約1.7%（女性・未婚・300万円以上）
        // だったので、3%未満であることだけを確かめる。
        const relative = Math.abs(sum.matched - national.matched) / national.matched;
        expect(relative).toBeLessThan(0.03);
      }
    }
  });

  it("所得条件を外すと、人数は婚姻歴の人口と一致する", () => {
    const conditions = conditionsOf({
      prefectures: ["00000"],
      maritals: ["never", "divorced"],
      incomeMin: 0,
    });
    const estimate = computeEstimate(dataset, conditions);
    expect(estimate.incomeApplied).toBe(false);
    expect(estimate.matched).toBe(estimate.maritalCount);
  });
});
