import { describe, expect, it } from "vitest";
import { dataset, prefectures } from "./dataset";
import { computeEstimate } from "./estimate";
import { DEFAULT_CONDITIONS } from "./url";
import { buildExportPayload, toJson, toMarkdown } from "./export";
import { bucketsFor, buildHeatmap, conditionsForCell } from "./heatmap";
import { prefectureRows, sortPrefectureRows, totalMatched, countUnavailable } from "./ranking";
import { relaxCandidates, solveTarget } from "./candidates";

describe("ranking", () => {
  const conditions = { ...DEFAULT_CONDITIONS, ageFrom: 2, ageTo: 4 };
  const rows = prefectureRows(dataset, conditions);

  it("returns 47 prefectures excluding 全国", () => {
    expect(rows).toHaveLength(47);
    expect(rows.some((row) => row.code === "00000")).toBe(false);
  });

  it("sums to the estimate for the union of all 47 prefectures", () => {
    const all = computeEstimate(dataset, {
      ...conditions,
      prefectures: prefectures
        .filter((prefecture) => prefecture.code !== "00000")
        .map((prefecture) => prefecture.code),
    });
    expect(all.complete).toBe(true);
    expect(Math.abs(totalMatched(rows) - all.matched)).toBeLessThan(1);
  });

  it("sorts by count and puts unavailable regions last", () => {
    const sorted = sortPrefectureRows(rows, "count");
    const complete = sorted.filter((row) => row.estimate.complete);
    expect(complete[0].estimate.matched).toBeGreaterThanOrEqual(
      complete[complete.length - 1].estimate.matched,
    );
    expect(countUnavailable(rows)).toBe(0);
  });

  it("sorts by share independently from count", () => {
    const byShare = sortPrefectureRows(rows, "pct");
    expect(byShare[0].estimate.percentage).toBeGreaterThanOrEqual(
      byShare[byShare.length - 1].estimate.percentage,
    );
  });
});

describe("heatmap", () => {
  it("builds disjoint income and height buckets", () => {
    const incomes = bucketsFor("income");
    expect(incomes).toHaveLength(5);
    expect(incomes[0].label).toBe("300万円未満");
    expect(incomes[4].label).toBe("1000万円以上");
    const heights = bucketsFor("height");
    expect(heights.map((bucket) => bucket.label)).toEqual([
      "160cm未満",
      "160〜170cm未満",
      "170〜180cm未満",
      "180cm以上",
    ]);
  });

  it("computes every cell and keeps the max of complete cells", () => {
    const data = buildHeatmap(dataset, DEFAULT_CONDITIONS, "income", "height");
    expect(data.rows).toHaveLength(5);
    expect(data.cols).toHaveLength(4);
    expect(data.cells).toHaveLength(5);
    expect(data.cells[0]).toHaveLength(4);
    for (const line of data.cells) {
      for (const cell of line) {
        expect(cell.matched).toBeGreaterThanOrEqual(0);
        expect(cell.base).toBeGreaterThan(0);
      }
    }
    const completeCells = data.cells.flat().filter((cell) => cell.complete);
    expect(completeCells.length).toBeGreaterThan(0);
    expect(data.maxMatched).toBe(Math.max(...completeCells.map((cell) => cell.matched)));
  });

  it("keeps disjoint income buckets within the column base", () => {
    const data = buildHeatmap(dataset, DEFAULT_CONDITIONS, "income", "height");
    for (let col = 0; col < data.cols.length; col += 1) {
      const sum = data.cells.reduce((total, line) => total + line[col].matched, 0);
      expect(sum).toBeLessThanOrEqual(data.cells[0][col].base + 1);
    }
  });

  it("a higher income floor never increases the estimate", () => {
    const high = computeEstimate(dataset, { ...DEFAULT_CONDITIONS, incomeMin: 700 });
    const low = computeEstimate(dataset, { ...DEFAULT_CONDITIONS, incomeMin: 500 });
    expect(low.matched).toBeGreaterThanOrEqual(high.matched);
  });

  it("applies a cell as conditions without losing other filters", () => {
    const data = buildHeatmap(dataset, DEFAULT_CONDITIONS, "income", "height");
    const next = conditionsForCell(DEFAULT_CONDITIONS, data.rows, data.cols, 1, 2);
    expect(next.incomeMin).toBe(300);
    expect(next.incomeMax).toBe(500);
    expect(next.heightMin).toBe(170);
    expect(next.heightMax).toBe(180);
    expect(next.maritals).toEqual(DEFAULT_CONDITIONS.maritals);
  });
});

describe("candidates", () => {
  it("relaxes one axis at a time and removes duplicates", () => {
    const candidates = relaxCandidates(DEFAULT_CONDITIONS);
    expect(candidates.length).toBeGreaterThan(2);
    const ids = new Set(candidates.map((candidate) => candidate.id));
    expect(ids.size).toBe(candidates.length);
    for (const candidate of candidates) {
      expect(candidate.axes).toHaveLength(1);
      expect(candidate.changes).toHaveLength(1);
    }
    expect(candidates.some((candidate) => candidate.changes[0].axis === "income")).toBe(true);
  });

  it("honours the axes filter", () => {
    const candidates = relaxCandidates(DEFAULT_CONDITIONS, ["marital"]);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((candidate) => candidate.axes[0] === "marital")).toBe(true);
  });

  it("reports already-met targets", () => {
    const result = solveTarget(dataset, DEFAULT_CONDITIONS, 100);
    expect(result.status).toBe("already");
    expect(result.candidates).toHaveLength(0);
  });

  it("finds candidates for a reachable target and sorts by changed axes", () => {
    const result = solveTarget(dataset, DEFAULT_CONDITIONS, 1_200_000);
    expect(result.status).toBe("found");
    expect(result.candidates.length).toBeGreaterThan(0);
    const first = result.candidates[0];
    expect(first.estimate.matched).toBeGreaterThanOrEqual(1_200_000);
    const axisCounts = result.candidates.map((candidate) => candidate.axes.length);
    expect([...axisCounts].sort((a, b) => a - b)).toEqual(axisCounts);
  });

  it("does not claim success for an impossible target", () => {
    const result = solveTarget(dataset, DEFAULT_CONDITIONS, 10_000_000);
    expect(["unreachable", "unavailable"]).toContain(result.status);
    expect(result.candidates).toHaveLength(0);
  });
});

describe("export", () => {
  const estimate = computeEstimate(dataset, DEFAULT_CONDITIONS);
  const payload = buildExportPayload({
    dataset,
    estimate,
    scenarios: [],
    shareUrl: "https://example.com/?s=male",
    generatedAt: "2026-12-05T00:00:00.000Z",
  });

  it("serialises a versioned payload with sources and caveats", () => {
    const parsed = JSON.parse(toJson(payload));
    expect(parsed.schemaVersion).toBe(1);
    // 所得割合を掛けた値は、画面と同じく100人単位に丸めて出す。
    expect(parsed.result.matched % 100).toBe(0);
    expect(parsed.result.percentage).toBeCloseTo(
      (parsed.result.matched / parsed.result.base) * 100,
      6,
    );
    expect(parsed.sources.length).toBeGreaterThanOrEqual(4);
    expect(parsed.caveats.length).toBeGreaterThan(0);
    expect(parsed.prompt.length).toBeGreaterThan(10);
    expect(parsed.conditions.incomeLabel).toBe("500万円以上");
  });

  it("includes breakdown, impact and sensitivity rows", () => {
    expect(payload.breakdown.map((row) => row.label)).toEqual(["母数", "婚姻歴", "年収"]);
    expect(payload.impact.length).toBeGreaterThan(0);
    expect(payload.sensitivity.income.length).toBeGreaterThan(0);
    expect(payload.sensitivity.age.map((row) => row.label)).toEqual([
      "30～34歳",
      "25～39歳",
      "20～44歳",
    ]);
  });

  it("renders Markdown with a prompt, tables, sources and no undefined", () => {
    const markdown = toMarkdown(payload);
    expect(markdown).toContain("# Brutal Filter");
    expect(markdown).toContain("統計上の限界");
    expect(markdown).toContain("| 段階 | 内容 | 人数 |");
    expect(markdown).toContain("## 出典");
    expect(markdown).toContain("国勢調査");
    expect(markdown).toContain("https://example.com/?s=male");
    expect(markdown).not.toContain("undefined");
    expect(markdown).not.toContain("NaN");
    // 「約約266人に1人」のような二重の接頭辞を出さない。
    expect(markdown).not.toContain("約約");
    expect(markdown).toContain("（約");
  });

  it("marks unavailable results instead of printing zero", () => {
    const broken = computeEstimate(dataset, { ...DEFAULT_CONDITIONS, prefectures: ["99999"] });
    const md = toMarkdown(
      buildExportPayload({ dataset, estimate: broken, scenarios: [], generatedAt: "2026-12-05" }),
    );
    expect(broken.complete).toBe(false);
    expect(md).toContain("算出不可");
    expect(md).not.toContain("- 該当人数: 0人");
  });

  it("exports saved scenarios with their names", () => {
    const withScenario = buildExportPayload({
      dataset,
      estimate,
      scenarios: [{ id: "url-1", name: "広めの条件", conditions: { ...DEFAULT_CONDITIONS, incomeMin: 400 } }],
      generatedAt: "2026-12-05",
    });
    expect(withScenario.comparison).toHaveLength(2);
    const md = toMarkdown(withScenario);
    expect(md).toContain("広めの条件");
  });
});
