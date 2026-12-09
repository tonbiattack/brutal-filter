import { describe, expect, it } from "vitest";
import { computeEstimate } from "../engine/estimate";
import { dataset } from "../engine/dataset";
import { DEFAULT_CONDITIONS } from "../engine/url";
import { SCENARIOS, relaxOptions } from "./relax";

const base = { ...DEFAULT_CONDITIONS, sex: "male" as const, ageFrom: 2, ageTo: 3 };

describe("relaxOptions", () => {
  it("年収は100万円きざみで下げ、0なら指定なしになる", () => {
    const option = relaxOptions({ ...base, incomeMin: 500, heightMin: 0, prefectures: [] }).find((o) => o.id === "income")!;
    expect(option.id).toBe("income");
    expect(option.conditions.incomeMin).toBe(400);
    expect(option.label).toContain("400万円");

    const toNone = relaxOptions({ ...base, incomeMin: 100, heightMin: 0, prefectures: [] }).find((o) => o.id === "income")!;
    expect(toNone.conditions.incomeMin).toBe(0);
    expect(toNone.label).toContain("指定なし");
  });

  it("年収の指定がなければ年収の候補は出さない", () => {
    expect(relaxOptions({ ...base, incomeMin: 0 }).map((o) => o.id)).not.toContain("income");
  });

  it("身長は5cmきざみで下げ、0なら指定なしになる", () => {
    const option = relaxOptions({ ...base, incomeMin: 0, heightMin: 170, prefectures: [] }).find((o) => o.id === "height")!;
    expect(option.conditions.heightMin).toBe(165);
    expect(option.detail).toContain("170cm");

    const toNone = relaxOptions({ ...base, incomeMin: 0, heightMin: 5, prefectures: [] }).find((o) => o.id === "height")!;
    expect(toNone.conditions.heightMin).toBe(0);
  });

  it("身長の指定がなければ身長の候補は出さない", () => {
    expect(relaxOptions({ ...base, heightMin: 0 }).map((o) => o.id)).not.toContain("height");
  });

  it("年齢の上限は最後の階級より上には広げない", () => {
    expect(relaxOptions({ ...base, ageTo: 2 }).some((o) => o.id === "age")).toBe(true);
    expect(relaxOptions({ ...base, ageTo: 12 }).some((o) => o.id === "age")).toBe(false);
  });

  it("都道府県を指定していれば全国に広げる候補を出す", () => {
    const option = relaxOptions({ ...base, incomeMin: 0, heightMin: 0, prefectures: ["13000"] }).find((o) => o.id === "prefecture")!;
    expect(option.id).toBe("prefecture");
    expect(option.conditions.prefectures).toEqual([]);
    expect(relaxOptions({ ...base, prefectures: [] }).some((o) => o.id === "prefecture")).toBe(false);
    expect(relaxOptions({ ...base, prefectures: ["00000"] }).some((o) => o.id === "prefecture")).toBe(false);
  });

  it("条件をゆるめると条件に合う人は増える", () => {
    const conditions = { ...base, maritals: ["never" as const], incomeMin: 500, heightMin: 170 };
    const before = computeEstimate(dataset, conditions);
    for (const option of relaxOptions(conditions)) {
      const after = computeEstimate(dataset, option.conditions);
      if (!before.complete || !after.complete) continue;
      expect(after.matched).toBeGreaterThanOrEqual(before.matched);
    }
  });
});

describe("SCENARIOS", () => {
  it("3つのシナリオがあり、値はスライダーの範囲に収まる", () => {
    expect(SCENARIOS).toHaveLength(3);
    for (const scenario of SCENARIOS) {
      expect(scenario.meetPerYear).toBeGreaterThanOrEqual(1);
      expect(scenario.meetPerYear).toBeLessThanOrEqual(200);
      expect(scenario.acceptRate).toBeGreaterThan(0);
      expect(scenario.acceptRate).toBeLessThanOrEqual(0.5);
      expect(scenario.note.length).toBeGreaterThan(0);
    }
  });
});



