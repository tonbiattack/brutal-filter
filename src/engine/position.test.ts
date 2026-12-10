import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { parseConditions } from "./url";
import { computeEstimate } from "./estimate";
import type { Dataset } from "./types";

const dataset = rawJson as unknown as Dataset;

/**
 * 「条件の希少性」は母数（同年代の人口）に対する割合で示す。
 * 婚姻歴や年収で絞った人数を分母にしないこと、自己属性のパーセンタイルと混同しないことを固定する。
 */
describe("相対的位置（希少性）の定義", () => {
  it("割合は母数に対する matched の比率になる", () => {
    const conditions = parseConditions("?s=female&a=4-5&p=00000&m=never,divorced&i=300");
    const estimate = computeEstimate(dataset, conditions);
    expect(estimate.base).toBeGreaterThan(0);
    expect(estimate.percentage).toBeCloseTo((estimate.matched / estimate.base) * 100, 6);
    expect(estimate.oneInN).toBeCloseTo(estimate.base / estimate.matched, 6);
  });

  it("婚姻歴で絞っても割合の分母は母数のまま（婚姻歴の人数ではない）", () => {
    const conditions = parseConditions("?s=female&a=4-5&p=00000&m=divorced");
    const estimate = computeEstimate(dataset, conditions);
    const maritalShare = (estimate.maritalCount / estimate.base) * 100;
    expect(estimate.percentage).toBeLessThan(maritalShare);
    expect(estimate.percentage).toBeCloseTo((estimate.matched / estimate.base) * 100, 6);
  });

  it("年齢を広げると母数と割合が同じ向きに動く（合成指標ではない）", () => {
    const narrow = computeEstimate(dataset, parseConditions("?s=male&a=4-5&p=00000&m=never&i=500"));
    const wide = computeEstimate(dataset, parseConditions("?s=male&a=3-6&p=00000&m=never&i=500"));
    expect(wide.base).toBeGreaterThan(narrow.base);
    expect(wide.percentage).toBeCloseTo((wide.matched / wide.base) * 100, 6);
  });
});
