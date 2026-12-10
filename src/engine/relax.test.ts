import { describe, expect, it } from "vitest";
import { dataset } from "./dataset";
import { computeEstimate } from "./estimate";
import { paretoRelaxations, planRelaxations } from "./relax";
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

  it("Pareto 案はコストの安い順で、どの案も人数が前の案より多い", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const result = paretoRelaxations(dataset, conditions, 1e9, { maxSteps: 2, maxNodes: 300 });
    expect(result.available).toBe(true);
    expect(result.points.length).toBeGreaterThan(0);
    for (let i = 1; i < result.points.length; i += 1) {
      expect(result.points[i].cost).toBeGreaterThanOrEqual(result.points[i - 1].cost);
      expect(result.points[i].matched).toBeGreaterThan(result.points[i - 1].matched);
    }
    expect(result.evaluated).toBeGreaterThan(1);
  });

  it("コストを変えると案の順序が変わる", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const cheapRegion = paretoRelaxations(dataset, conditions, 1e9, {
      maxSteps: 1,
      costs: { prefecture: 0.5 },
    });
    expect(
      cheapRegion.points.some((point) => point.steps.some((step) => step.label.includes("地域"))),
    ).toBe(true);
    const expensiveRegion = paretoRelaxations(dataset, conditions, 1e9, {
      maxSteps: 1,
      costs: { prefecture: 99 },
      maxCost: 5,
    });
    expect(
      expensiveRegion.points.every((point) => point.steps.every((step) => !step.label.includes("地域"))),
    ).toBe(true);
  });

  it("母数が変わる案に印を付ける", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const ageOnly = paretoRelaxations(dataset, conditions, 1e9, {
      maxSteps: 1,
      maxCost: 1,
      costs: { income: 5, height: 5, marital: 5, prefecture: 5 },
    });
    expect(ageOnly.points.length).toBeGreaterThan(0);
    expect(ageOnly.points.every((point) => point.changesBase)).toBe(true);

    const incomeOnly = paretoRelaxations(dataset, conditions, 1e9, { axes: ["income"], maxSteps: 1 });
    expect(incomeOnly.points.length).toBeGreaterThan(0);
    expect(incomeOnly.points.every((point) => point.changesBase === false)).toBe(true);
  });

  it("探索上限に達したら打ち切りを返す", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const result = paretoRelaxations(dataset, conditions, 1e9, { maxSteps: 3, maxNodes: 5 });
    expect(result.truncated).toBe(true);
    expect(result.evaluated).toBeLessThanOrEqual(5);
  });

  it("各案に変更点の要約が付く", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const result = paretoRelaxations(dataset, conditions, 1e9, { maxSteps: 2, maxNodes: 200 });
    expect(result.points.length).toBeGreaterThan(0);
    for (const point of result.points) {
      expect(point.changes.length).toBeGreaterThan(0);
      expect(point.changes.join("")).not.toContain("→  ");
    }
    const incomePoint = result.points.find((point) => point.changes.some((change) => change.startsWith("年収")));
    expect(incomePoint?.changes.some((change) => change.includes("年収"))).toBe(true);
  });

  it("同じ入力なら同じ計画になる", () => {
    const conditions = { ...narrow, maritals: [...narrow.maritals] };
    const a = planRelaxations(dataset, conditions, 1e9);
    const b = planRelaxations(dataset, conditions, 1e9);
    expect(a.steps.map((step) => step.detail)).toEqual(b.steps.map((step) => step.detail));
  });
});
