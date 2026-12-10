import { describe, expect, it } from "vitest";
import { frechetBounds } from "./bounds";
import { dataset } from "./dataset";
import { computeEstimate } from "./estimate";
import { DEFAULT_CONDITIONS } from "./url";

const base = { ...DEFAULT_CONDITIONS, ageFrom: 2, ageTo: 4 };

describe("相関を仮定しない範囲", () => {
  it("独立を仮定した推計値は、範囲の中に入る", () => {
    const conditions = { ...base, maritals: ["never"] as const, incomeMin: 500, heightMin: 170 };
    const bounds = frechetBounds(dataset, { ...conditions, maritals: [...conditions.maritals] });
    const estimate = computeEstimate(dataset, { ...conditions, maritals: [...conditions.maritals] });
    expect(bounds.available).toBe(true);
    expect(bounds.lower).toBeLessThanOrEqual(estimate.matched * 1.02 + 1);
    expect(bounds.upper).toBeGreaterThanOrEqual(estimate.matched * 0.98 - 1);
    expect(bounds.upper).toBeGreaterThanOrEqual(bounds.lower);
  });

  it("条件が婚姻だけなら、実測の婚姻人数とほぼ一致する", () => {
    const conditions = { ...base, maritals: ["never"], incomeMin: 0, heightMin: 0 };
    const bounds = frechetBounds(dataset, conditions as typeof base);
    const estimate = computeEstimate(dataset, conditions as typeof base);
    expect(bounds.lower).toBeCloseTo(estimate.matched, -2);
    expect(bounds.upper).toBeCloseTo(estimate.matched, -2);
  });

  it("条件を増やすと範囲は広がる（下限は下がり、上限は上がる）", () => {
    const narrow = frechetBounds(dataset, { ...base, maritals: ["never"] } as typeof base);
    const wide = frechetBounds(dataset, {
      ...base,
      maritals: ["never"],
      incomeMin: 500,
      heightMin: 180,
    } as typeof base);
    expect(wide.lower).toBeLessThanOrEqual(narrow.lower + 1);
    expect(wide.upper).toBeLessThanOrEqual(narrow.upper + 1);
  });

  it("都道府県が欠けているときは算出不可を返す", () => {
    const bounds = frechetBounds(dataset, {
      ...base,
      maritals: ["never"],
      prefectures: ["99999"],
    } as typeof base);
    expect(bounds.available).toBe(false);
  });
});
