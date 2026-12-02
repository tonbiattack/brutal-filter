import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { ageClasses, INCOME_OPTIONS, prefectures } from "./dataset";
import { computeEstimate, incomeSplit, sensitivityByAge, sensitivityByIncome } from "./estimate";
import type { Conditions, Dataset } from "./types";

const raw = rawJson as unknown as Dataset;

const base: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 4,
  prefecture: "00000",
  marital: "never",
  incomeMin: 500,
};

describe("computeEstimate", () => {
  it("母数は国勢調査の該当セルの合計と一致する", () => {
    const estimate = computeEstimate(raw, base);
    const expected = (["25_29", "30_34", "35_39"] as const).reduce(
      (sum, age) => sum + raw.census["00000"].male[age].any,
      0,
    );
    expect(estimate.base).toBe(expected);
    expect(estimate.steps).toHaveLength(3);
  });

  it("婚姻歴の人数は母数を超えず、当てはまる人数は婚姻歴の人数を超えない", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.maritalCount).toBeLessThanOrEqual(estimate.base);
    expect(estimate.matched).toBeLessThanOrEqual(estimate.maritalCount);
    expect(estimate.matched).toBeGreaterThan(0);
  });

  it("割合と「何人に1人」が整合する", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.percentage).toBeCloseTo((estimate.matched / estimate.base) * 100, 10);
    expect(estimate.oneInN).toBeCloseTo(estimate.base / estimate.matched, 10);
  });

  it("婚姻歴を問わない場合は母数と婚姻歴の人数が一致する", () => {
    const estimate = computeEstimate(raw, { ...base, marital: "any" });
    expect(estimate.maritalCount).toBe(estimate.base);
  });

  it("不詳を按分した上限は下限以上になる", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.matchedUpper).toBeGreaterThanOrEqual(estimate.matched);
    expect(estimate.percentageUpper).toBeGreaterThanOrEqual(estimate.percentage);
  });

  it("年収下限を上げると当てはまる人数は増えない", () => {
    const results = INCOME_OPTIONS.map((incomeMin) =>
      computeEstimate(raw, { ...base, incomeMin }).matched,
    );
    for (let index = 1; index < results.length; index += 1) {
      expect(results[index]).toBeLessThanOrEqual(results[index - 1] + 1e-9);
    }
  });

  it("年収下限が0でも無業者は条件を満たさないものとして扱う", () => {
    const estimate = computeEstimate(raw, { ...base, incomeMin: 0 });
    expect(estimate.matched).toBeLessThan(estimate.maritalCount);
    expect(estimate.matched).toBeGreaterThan(0);
  });

  it("当てはまる人が0人のときは「何人に1人」を出さない", () => {
    const estimate = computeEstimate(raw, {
      sex: "female",
      ageFrom: 0,
      ageTo: 0,
      prefecture: "00000",
      marital: "any",
      incomeMin: 1000,
    });
    expect(estimate.matched).toBe(0);
    expect(estimate.oneInN).toBeNull();
    expect(estimate.percentage).toBe(0);
    expect(estimate.unavailableReason).toBeNull();
  });

  it("統計表が無い組み合わせは算出不可として明示する", () => {
    const estimate = computeEstimate(raw, { ...base, prefecture: "99999" });
    expect(estimate.base).toBe(0);
    expect(estimate.unavailableReason).not.toBeNull();
    expect(estimate.matched).toBe(0);
    expect(estimate.oneInN).toBeNull();
  });

  it("全都道府県の母数の合計は全国の母数と一致する", () => {
    const national = computeEstimate(raw, base).base;
    const total = prefectures
      .filter((prefecture) => prefecture.code !== "00000")
      .reduce(
        (sum, prefecture) => sum + computeEstimate(raw, { ...base, prefecture: prefecture.code }).base,
        0,
      );
    expect(total).toBe(national);
  });

  it("年齢階級の境界（最年少・最年長）でも破綻しない", () => {
    const youngest = computeEstimate(raw, { ...base, ageFrom: 0, ageTo: 0 });
    const oldest = computeEstimate(raw, {
      ...base,
      ageFrom: ageClasses.length - 1,
      ageTo: ageClasses.length - 1,
    });
    expect(youngest.steps).toHaveLength(1);
    expect(oldest.steps).toHaveLength(1);
    expect(youngest.base).toBeGreaterThan(0);
    expect(oldest.base).toBeGreaterThan(0);
  });
});

describe("incomeSplit", () => {
  it("所得不詳は有業者総数から既知の階級の合計を引いた値になる", () => {
    const split = incomeSplit(raw, "male", "30_34", "never", 500);
    const known = raw.employed.male["30_34"].never.byClass.reduce((a, b) => a + b, 0);
    expect(split.unknown).toBeCloseTo(raw.employed.male["30_34"].never.total - known, 6);
    expect(split.unknown).toBeGreaterThanOrEqual(0);
  });

  it("割合の分母には無業者を含む", () => {
    const split = incomeSplit(raw, "male", "30_34", "never", 500);
    expect(split.rate).toBeCloseTo(split.atLeast / (split.employedTotal + split.nonEmployed), 12);
    expect(split.rateUpper).toBeGreaterThanOrEqual(split.rate);
    expect(split.rateUpper).toBeLessThanOrEqual(1);
  });
});

describe("sensitivity", () => {
  it("年収の感度分析は現在の条件を含み単調に増える", () => {
    const rows = sensitivityByIncome(raw, base, INCOME_OPTIONS);
    expect(rows).toHaveLength(INCOME_OPTIONS.length);
    expect(rows[0].min).toBe(0);
    for (let index = 1; index < rows.length; index += 1) {
      expect(rows[index].matched).toBeLessThanOrEqual(rows[index - 1].matched + 1e-9);
    }
  });

  it("年齢を広げると当てはまる人数は増える", () => {
    const rows = sensitivityByAge(raw, base, [-1, 0, 1]);
    expect(rows[0].matched).toBeLessThan(rows[1].matched);
    expect(rows[1].matched).toBeLessThan(rows[2].matched);
    expect(rows[1].delta).toBe(0);
  });

  it("年齢の端で広げても配列外参照しない", () => {
    const rows = sensitivityByAge(raw, { ...base, ageFrom: 0, ageTo: 0 }, [-1, 1]);
    expect(rows).toHaveLength(2);
    expect(Number.isFinite(rows[0].matched)).toBe(true);
  });
});
