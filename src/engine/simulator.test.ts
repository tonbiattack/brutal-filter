import { describe, expect, it } from "vitest";
import { dataset } from "./dataset";
import { computeEstimate } from "./estimate";
import { buildSimulatorPayload, PERSONAL_DATA_WARNING, toMarkdown } from "./export";
import {
  censusAgeCodeFor,
  computeMeetupScenario,
  credibilityBaseRate,
  DEFAULT_SELF,
  heightPosition,
  incomePosition,
  neverMarriedShare,
  type SelfProfile,
} from "./simulator";
import { DEFAULT_CONDITIONS } from "./url";

const self = (patch: Partial<SelfProfile> = {}): SelfProfile => ({
  ...DEFAULT_SELF,
  prefecture: "13000",
  income: 500,
  height: 170,
  marital: "never",
  months: 12,
  ...patch,
});

describe("censusAgeCodeFor", () => {
  it("各歳を5歳階級に対応させる", () => {
    expect(censusAgeCodeFor(15)).toBe("15_19");
    expect(censusAgeCodeFor(19)).toBe("15_19");
    expect(censusAgeCodeFor(30)).toBe("30_34");
    expect(censusAgeCodeFor(79)).toBe("75_79");
    expect(censusAgeCodeFor(85)).toBe("85_plus");
    expect(censusAgeCodeFor(90)).toBe("85_plus");
  });

  it("範囲外は null", () => {
    expect(censusAgeCodeFor(14)).toBeNull();
    expect(censusAgeCodeFor(Number.NaN)).toBeNull();
  });
});

describe("incomePosition", () => {
  it("所得が高いほど下位割合が大きくなる（実測分布）", () => {
    const low = incomePosition(dataset, self({ income: 300 }));
    const high = incomePosition(dataset, self({ income: 800 }));
    expect(low.kind).toBe("measured");
    expect(high.kind).toBe("measured");
    expect(low.percentile).not.toBeNull();
    expect(high.percentile).not.toBeNull();
    expect(high.percentile as number).toBeGreaterThan(low.percentile as number);
    expect(high.percentile as number).toBeLessThanOrEqual(1);
  });

  it("収入なしは 0%", () => {
    const position = incomePosition(dataset, self({ income: 0 }));
    expect(position.percentile).toBe(0);
  });

  it("所得分布がない都道府県は算出不可", () => {
    const position = incomePosition(dataset, self({ prefecture: "99999" }));
    expect(position.kind).toBe("unavailable");
    expect(position.percentile).toBeNull();
  });

  it("年収の未指定は0円と区別する", () => {
    const unspecified = incomePosition(dataset, self({ income: null }));
    expect(unspecified.kind).toBe("unspecified");
    expect(unspecified.percentile).toBeNull();
    expect(unspecified.reason).toContain("未指定");

    const zero = incomePosition(dataset, self({ income: 0 }));
    expect(zero.kind).toBe("measured");
    expect(zero.percentile).toBe(0);
  });

  it("都道府県の未指定は全国の分布を使う", () => {
    const nationwide = incomePosition(dataset, self({ prefecture: null }));
    const tokyo = incomePosition(dataset, self({ prefecture: "13000" }));
    expect(nationwide.kind).toBe("measured");
    expect(nationwide.denominator).toContain("全国");
    expect(nationwide.percentile).not.toBe(tokyo.percentile);
  });
});

describe("heightPosition", () => {
  it("未指定は算出せず、0cm として扱わない", () => {
    const position = heightPosition(dataset, self({ height: null }));
    expect(position.kind).toBe("unspecified");
    expect(position.percentile).toBeNull();
  });

  it("正規近似で単調に増える（仮定）", () => {
    const short = heightPosition(dataset, self({ height: 160 }));
    const tall = heightPosition(dataset, self({ height: 180 }));
    expect(short.kind).toBe("assumed");
    expect(short.percentile).not.toBeNull();
    expect(tall.percentile as number).toBeGreaterThan(short.percentile as number);
    expect(tall.percentile as number).toBeLessThanOrEqual(1);
  });
});

describe("neverMarriedShare", () => {
  it("国勢調査の未婚率を返す", () => {
    const share = neverMarriedShare(dataset, self({ age: 30 }));
    expect(share.available).toBe(true);
    expect(share.share as number).toBeGreaterThan(0);
    expect(share.share as number).toBeLessThan(1);
    expect(share.base).toBeGreaterThan(0);
  });
});

describe("computeMeetupScenario", () => {
  it("婚活期間が未指定なら期間依存の計算をしない", () => {
    const result = computeMeetupScenario({ meetingsPerMonth: 2, months: null, probabilityPerCandidate: 0.1 });
    expect(result.available).toBe(false);
    expect(result.probability).toBeNull();
    expect(result.reason).toContain("婚活期間");
  });

  it("確率が未設定なら算出しない", () => {
    const result = computeMeetupScenario({ meetingsPerMonth: 2, months: 12, probabilityPerCandidate: null });
    expect(result.available).toBe(false);
    expect(result.probability).toBeNull();
    expect(result.reason).toContain("未設定");
  });

  it("p=0 なら 0%、p=1 なら 100%", () => {
    const zero = computeMeetupScenario({ meetingsPerMonth: 2, months: 12, probabilityPerCandidate: 0 });
    expect(zero.available).toBe(true);
    expect(zero.n).toBe(24);
    expect(zero.probability).toBe(0);

    const full = computeMeetupScenario({ meetingsPerMonth: 2, months: 12, probabilityPerCandidate: 1 });
    expect(full.probability).toBe(1);
  });

  it("期間0・出会い0では確率0（n=0）", () => {
    const noTime = computeMeetupScenario({ meetingsPerMonth: 2, months: 0, probabilityPerCandidate: 0.1 });
    expect(noTime.n).toBe(0);
    expect(noTime.probability).toBe(0);

    const noMeeting = computeMeetupScenario({ meetingsPerMonth: 0, months: 12, probabilityPerCandidate: 0.1 });
    expect(noMeeting.n).toBe(0);
    expect(noMeeting.probability).toBe(0);
  });

  it("1-(1-p)^n を計算する", () => {
    const result = computeMeetupScenario({ meetingsPerMonth: 1, months: 10, probabilityPerCandidate: 0.2 });
    expect(result.n).toBe(10);
    expect(result.probability as number).toBeCloseTo(1 - Math.pow(0.8, 10), 10);
  });

  it("不正な入力は算出不可", () => {
    expect(computeMeetupScenario({ meetingsPerMonth: -1, months: 12, probabilityPerCandidate: 0.1 }).available).toBe(false);
    expect(computeMeetupScenario({ meetingsPerMonth: 2, months: -3, probabilityPerCandidate: 0.1 }).available).toBe(false);
    expect(computeMeetupScenario({ meetingsPerMonth: 2, months: 12, probabilityPerCandidate: 1.5 }).available).toBe(false);
  });
});

describe("simulator export", () => {
  const estimate = computeEstimate(dataset, { ...DEFAULT_CONDITIONS, maritals: ["never"] });
  const base = {
    dataset,
    estimate,
    scenarios: [],
    generatedAt: "2026-12-06T00:00:00.000Z",
    self: {
      sex: "male" as const,
      age: 30,
      prefecture: "13000",
      income: 500,
      height: 170,
      marital: "never" as const,
      months: 12,
    },
    positions: {
      income: { kind: "measured" as const, percentile: 0.4, headline: "約40%", detail: "…", denominator: "…", source: "…" },
      height: { kind: "assumed" as const, percentile: 0.37, headline: "約37%", detail: "…", denominator: "…", source: "…" },
      neverMarried: { available: true, share: 0.5, base: 1000 },
    },
    meetup: {
      meetingsPerMonth: 2,
      months: 12 as number | null,
      probabilityPerCandidate: 0.1 as number | null,
      n: 24,
      probability: 0.92 as number | null,
      available: true,
      reason: null,
      warnings: ["注意"],
    },
  };

  it("自分の属性と注意書きを含み、共有URLは相手条件のみ", () => {
    const payload = buildSimulatorPayload({ ...base, shareUrl: null });
    const markdown = toMarkdown(payload);
    expect(markdown).toContain(PERSONAL_DATA_WARNING);
    expect(markdown).toContain("## 婚活シミュレーター");
    expect(markdown).toContain("自分の条件");
    expect(markdown).toContain("30歳");
    expect(markdown).toContain("東京都");
    expect(markdown).toContain("1 − (1 − p)^n");
    expect(payload.simulator.partner).toEqual(payload.conditions);
  });

  it("共有URLと、婚活期間が未指定のときの未算出を書き出す", () => {
    const payload = buildSimulatorPayload({
      ...base,
      shareUrl: "https://example.com/?mode=marriage&us=1",
      meetup: {
        ...base.meetup,
        months: null,
        probability: null,
        probabilityPerCandidate: null,
        available: false,
        reason: "婚活期間が未指定です。",
      },
    });
    const markdown = toMarkdown(payload);
    expect(markdown).toContain("https://example.com/?mode=marriage&us=1");
    expect(markdown).toContain("未算出（婚活期間が未指定）");
    expect(markdown).toContain("## 婚活シミュレーター");
  });
});

describe("credibilityBaseRate", () => {
  const partner = {
    sex: "female" as const,
    ageFrom: 2,
    ageTo: 4,
    prefectures: ["13000"],
    maritals: ["never" as const],
    incomeMin: 500,
    incomeMax: 0,
    heightMin: 0,
    heightMax: 0,
  };

  it("婚姻歴まで含めた母集団のうち、年収条件を満たす割合を返す", () => {
    const estimate = computeEstimate(dataset, partner);
    const marital = estimate.steps.reduce((sum, step) => sum + step.maritalCount, 0);
    expect(credibilityBaseRate(dataset, partner)).toBeCloseTo(estimate.matched / marital, 10);
  });

  it("全国・全年齢の割合とは異なる", () => {
    const allAges = credibilityBaseRate(dataset, {
      ...partner,
      ageFrom: 0,
      ageTo: 14,
      prefectures: ["00000"],
      maritals: ["any"],
    });
    expect(allAges).not.toBeNull();
    expect(credibilityBaseRate(dataset, partner)).not.toBeCloseTo(allAges as number, 3);
  });

  it("算出できない母集団では null", () => {
    expect(credibilityBaseRate(dataset, { ...partner, prefectures: ["99999"] })).toBeNull();
  });
});
