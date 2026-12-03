import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { impactOfConditions } from "./impact";
import type { Conditions, Dataset } from "./types";

const raw = rawJson as unknown as Dataset;

const base: Conditions = {
  sex: "female",
  ageFrom: 3,
  ageTo: 6,
  prefectures: ["13000", "14000"],
  maritals: ["never"],
  incomeMin: 500,
  incomeMax: 0,
};

describe("条件を1つ外したときの比較", () => {
  it("条件ごとの行を返し、外すと人数は増える", () => {
    const rows = impactOfConditions(raw, base);
    expect(rows.map((row) => row.key).sort()).toEqual(["age", "income", "marital", "prefecture"]);
    for (const row of rows) {
      expect(row.available).toBe(true);
      expect(row.matched).toBeGreaterThan(0);
      expect(row.delta).toBeGreaterThan(0);
      expect(row.multiplier).toBeGreaterThan(1);
    }
    expect(rows.filter((row) => row.binding)).toHaveLength(1);
  });

  it("全国・全年齢・婚姻歴なし・所得指定なしのときは比較する条件がない", () => {
    const wide: Conditions = {
      ...base,
      ageFrom: 0,
      ageTo: 14,
      prefectures: ["00000"],
      maritals: ["any"],
      incomeMin: 0,
    };
    expect(impactOfConditions(raw, wide)).toEqual([]);
  });

  it("身長を指定すると、外したときの行が増える", () => {
    const rows = impactOfConditions(raw, { ...base, heightMin: 170 });
    const height = rows.find((row) => row.key === "height");
    expect(height?.available).toBe(true);
    expect(height?.matched).toBeGreaterThan(impactOfConditions(raw, base)[0].delta);
  });

  it("現在の推計が算出不可なら、比較も算出不可として扱う", () => {
    const broken = structuredClone(raw);
    broken.income["13000"].female["04"].never.flags.suppressed = 1;
    const rows = impactOfConditions(broken, base);
    expect(rows.every((row) => !row.available)).toBe(true);
    expect(rows.every((row) => row.reason !== null)).toBe(true);
  });
});

describe("身長の範囲と欠測", () => {
  it("身長の範囲を1つの条件として外す", () => {
    const rows = impactOfConditions(raw, {
      ...base,
      heightMin: 160,
      heightMax: 180,
    });
    const height = rows.find((row) => row.key === "height");
    expect(height?.label).toBe("160cm以上180cm未満");
    expect(height?.available).toBe(true);
    expect(height?.multiplier).toBeGreaterThan(1);
  });

  it("身長の統計が欠けているときは、比較の行も算出不可にする", () => {
    const broken = structuredClone(raw);
    delete broken.meta.height.female["30_34"];
    const rows = impactOfConditions(broken, { ...base, heightMin: 170 });
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.available).toBe(false);
      expect(row.reason).toBeTruthy();
    }
  });
});

describe("issue #7: 国勢調査の欠損は比較にも伝播する", () => {
  it("母数が一部欠けているときは、すべての比較行を算出不可にする", () => {
    const broken = structuredClone(raw);
    delete (broken.census["13000"].female as Record<string, unknown>)["30_34"];
    const rows = impactOfConditions(broken, {
      ...base,
      sex: "female",
      ageFrom: 3,
      ageTo: 4,
      prefectures: ["13000"],
    });
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.available).toBe(false);
      expect(row.reason).toContain("国勢調査");
    }
  });
});
