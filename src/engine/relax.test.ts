import { describe, expect, it } from "vitest";
import { dataset } from "./dataset";
import { computeEstimate } from "./estimate";
import { planRelaxations } from "./relax";
import { DEFAULT_CONDITIONS } from "./url";

const narrow = {
  ...DEFAULT_CONDITIONS,
  ageFrom: 2,
  ageTo: 3,
  maritals: ["never"] as const,
  incomeMin: 700,
  heightMin: 175,
  prefectures: ["13000"],
};

describe("複数条件の緩和計画", () => {
  it("目標に届くまで条件をゆるめ、最終人数が目標以上になる", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const start = computeEstimate(dataset, conditions).matched;
    const plan = planRelaxations(dataset, conditions, start * 3);
    expect(plan.available).toBe(true);
    expect(plan.reached).toBe(true);
    expect(plan.finalMatched).toBeGreaterThanOrEqual(start * 3);
    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps[0].matchedBefore).toBe(start);
  });

  it("各ステップで人数は減らない", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const plan = planRelaxations(dataset, conditions, 1e9);
    for (const step of plan.steps) {
      expect(step.matched).toBeGreaterThanOrEqual(step.matchedBefore);
    }
  });

  it("すでに目標に届いていれば、変更しない", () => {
    const conditions = { ...DEFAULT_CONDITIONS, maritals: [...DEFAULT_CONDITIONS.maritals] };
    const plan = planRelaxations(dataset, conditions, 1);
    expect(plan.reached).toBe(true);
    expect(plan.steps).toHaveLength(0);
  });

  it("動かしてよい条件だけを使う", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const plan = planRelaxations(dataset, conditions, 1e9, ["income"]);
    for (const step of plan.steps) {
      expect(step.label).toContain("年収");
    }
  });

  it("同じ入力なら同じ計画になる", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const a = planRelaxations(dataset, conditions, 1e9);
    const b = planRelaxations(dataset, conditions, 1e9);
    expect(a.steps.map((step) => step.detail)).toEqual(b.steps.map((step) => step.detail));
  });
});
