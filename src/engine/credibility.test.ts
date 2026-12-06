import { describe, expect, it } from "vitest";
import {
  compareScenarios,
  computeCredibility,
  credibilitySensitivity,
  DEFAULT_CREDIBILITY,
  type CredibilityInputs,
} from "./credibility";

const inputs = (patch: Partial<CredibilityInputs> = {}): CredibilityInputs => ({
  ...DEFAULT_CREDIBILITY,
  enabled: true,
  q: 0.031,
  falsePositive: 0.03,
  sensitivity: 1,
  ...patch,
});

describe("computeCredibility", () => {
  it("q=3.1%、f=3%、s=100% なら r≈51.6%", () => {
    const result = computeCredibility(inputs());
    expect(result.available).toBe(true);
    expect(result.r as number).toBeCloseTo(0.516, 2);
    expect(result.nonMatchShare as number).toBeCloseTo(0.484, 2);
  });

  it("f=0 かつ q×s>0 なら r=100%", () => {
    const result = computeCredibility(inputs({ falsePositive: 0 }));
    expect(result.r).toBe(1);
  });

  it("s=0 なら r=0（誰も申告しない）", () => {
    const result = computeCredibility(inputs({ sensitivity: 0 }));
    expect(result.r).toBe(0);
  });

  it("q=0 なら r=0、q=1 なら r=100%", () => {
    expect(computeCredibility(inputs({ q: 0 })).r).toBe(0);
    expect(computeCredibility(inputs({ q: 1 })).r).toBe(1);
  });

  it("分母が0なら算出不可", () => {
    const result = computeCredibility(inputs({ q: 0, falsePositive: 0 }));
    expect(result.available).toBe(false);
    expect(result.r).toBeNull();
    expect(result.reason).toContain("計算できません");
  });

  it("未設定は0%と区別する", () => {
    const result = computeCredibility(inputs({ falsePositive: null }));
    expect(result.available).toBe(false);
    expect(result.reason).toContain("未設定");
  });

  it("範囲外の値は受け付けない", () => {
    expect(computeCredibility(inputs({ q: 1.2 })).available).toBe(false);
    expect(computeCredibility(inputs({ sensitivity: -0.1 })).available).toBe(false);
  });

  it("f が大きいほど r は小さくなる", () => {
    const low = computeCredibility(inputs({ falsePositive: 0.01 })).r as number;
    const high = computeCredibility(inputs({ falsePositive: 0.1 })).r as number;
    expect(low).toBeGreaterThan(high);
  });
});

describe("compareScenarios", () => {
  it("年間72人・p=1% の例で、真正候補者と補正後のシナリオを出す", () => {
    const result = compareScenarios(72, 0.01, 0.516);
    expect(result.available).toBe(true);
    expect(result.genuineCandidates as number).toBeCloseTo(37.15, 1);
    expect(result.base as number).toBeCloseTo(1 - Math.pow(0.99, 72), 6);
    expect(result.corrected as number).toBeCloseTo(1 - Math.pow(1 - 0.516 * 0.01, 72), 6);
    expect(result.corrected as number).toBeLessThan(result.base as number);
  });

  it("n=0 ならどちらも0%", () => {
    const result = compareScenarios(0, 0.01, 0.5);
    expect(result.base).toBe(0);
    expect(result.corrected).toBe(0);
  });

  it("p か r が未設定なら算出不可", () => {
    expect(compareScenarios(10, null, 0.5).available).toBe(false);
    expect(compareScenarios(10, 0.01, null).available).toBe(false);
  });
});

describe("credibilitySensitivity", () => {
  it("f を 0〜10% で動かした表を返す", () => {
    const rows = credibilitySensitivity(inputs(), 72, 0.01);
    expect(rows.map((row) => row.f)).toEqual([0, 0.01, 0.03, 0.05, 0.1]);
    expect(rows[0].r).toBe(1);
    expect(rows[0].corrected as number).toBeCloseTo(1 - Math.pow(0.99, 72), 6);
  });

  it("p が未設定なら補正後は null", () => {
    const rows = credibilitySensitivity(inputs(), 72, null);
    expect(rows.every((row) => row.corrected === null)).toBe(true);
  });
});
