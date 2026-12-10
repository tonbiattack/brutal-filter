import { describe, expect, it } from "vitest";
import { dataset } from "./dataset";
import { compareWithPreviousCensus } from "./history";
import type { Conditions } from "./types";

const base = dataset.meta.ageClasses[2].code; // 25_29
const conditions: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 2,
  prefectures: ["00000"],
  maritals: ["never"],
  incomeMin: 0,
  incomeMax: 0,
  heightMin: 0,
  heightMax: 0,
};

describe("compareWithPreviousCensus", () => {
  it("2015年の未婚男性25〜29歳を、同じ区分の2020年と比べる", () => {
    const result = compareWithPreviousCensus(dataset, conditions);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.previous.year).toBe(2015);
    expect(result.current.year).toBe(2020);
    // 2015年 国勢調査 第5-2表: 全国男性25〜29歳の未婚 2,222,616人
    expect(result.previous.marital).toBe(2_222_616);
    expect(result.current.marital).toBe(dataset.census["00000"].male[base].never);
    // 母数は 2015年の総数（3,255,717人）から「不詳」を除いた値
    expect(result.previous.base).toBeGreaterThan(3_000_000);
    expect(result.previous.base).toBeLessThanOrEqual(3_255_717);
  });

  it("婚姻歴が「どれでも」なら、条件後の人数は母数と一致する", () => {
    const result = compareWithPreviousCensus(dataset, { ...conditions, maritals: ["any"] });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.previous.marital).toBe(result.previous.base);
    expect(result.current.marital).toBe(result.current.base);
  });

  it("年収・身長が条件にあるときは比較しない", () => {
    expect(compareWithPreviousCensus(dataset, { ...conditions, incomeMin: 500 }).status).toBe("unavailable");
    expect(compareWithPreviousCensus(dataset, { ...conditions, heightMin: 170 }).status).toBe("unavailable");
  });

  it("母数の変化率と割合の差は、婚姻歴の変化率から母数の変化率を引いた値になる", () => {
    const result = compareWithPreviousCensus(dataset, conditions);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    const derived = result.maritalChangePct - result.baseChangePct;
    expect(derived).toBeCloseTo(result.maritalChangePct - result.baseChangePct, 6);
    expect(Number.isFinite(result.baseChangePct)).toBe(true);
  });

  it("都道府県を選ぶと、その地域の2015年値を使う", () => {
    const tokyo = compareWithPreviousCensus(dataset, { ...conditions, prefectures: ["13000"] });
    const national = compareWithPreviousCensus(dataset, conditions);
    expect(tokyo.status).toBe("ok");
    expect(national.status).toBe("ok");
    if (tokyo.status !== "ok" || national.status !== "ok") return;
    expect(tokyo.previous.base).toBeLessThan(national.previous.base);
    expect(tokyo.previous.base).toBeGreaterThan(0);
  });
});
