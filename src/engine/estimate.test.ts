import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { ageClasses, INCOME_OPTIONS, prefectures } from "./dataset";
import { computeEstimate, heightSplit, incomeSplit, sensitivityByAge, sensitivityByIncome } from "./estimate";
import type { Conditions, Dataset } from "./types";

const raw = rawJson as unknown as Dataset;

const base: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 4,
  prefectures: ["00000"],
  maritals: ["never"],
  incomeMin: 500,
  incomeMax: 0,
  heightMin: 0,
};

/** 深いコピーを作り、特定セルだけ壊して欠損・秘匿の伝播を確かめる。 */
function cloneDataset(): Dataset {
  return structuredClone(raw);
}

describe("computeEstimate", () => {
  it("母数は国勢調査の該当セルの合計と一致する", () => {
    const estimate = computeEstimate(raw, base);
    const expected = (["25_29", "30_34", "35_39"] as const).reduce(
      (sum, age) => sum + raw.census["00000"].male[age].any,
      0,
    );
    expect(estimate.base).toBe(expected);
    expect(estimate.steps).toHaveLength(3);
  });

  it("婚姻歴の人数は母数を超えず、当てはまる人数は婚姻歴の人数を超えない", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.maritalCount).toBeLessThanOrEqual(estimate.base);
    expect(estimate.matched).toBeLessThanOrEqual(estimate.maritalCount);
    expect(estimate.matched).toBeGreaterThan(0);
  });

  it("割合と「何人に1人」が整合する", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.percentage).toBeCloseTo((estimate.matched / estimate.base) * 100, 10);
    expect(estimate.oneInN).toBeCloseTo(estimate.base / estimate.matched, 10);
  });

  it("婚姻歴を問わない場合は母数と婚姻歴の人数が一致する", () => {
    const estimate = computeEstimate(raw, { ...base, maritals: ["any"] });
    expect(estimate.maritalCount).toBe(estimate.base);
  });

  it("婚姻歴を複数選ぶと該当する区分の合計になる", () => {
    const estimate = computeEstimate(raw, { ...base, maritals: ["never", "divorced"] });
    const expected = (["25_29", "30_34", "35_39"] as const).reduce(
      (sum, age) => sum + raw.census["00000"].male[age].never + raw.census["00000"].male[age].divorced,
      0,
    );
    expect(estimate.maritalCount).toBe(expected);
    expect(estimate.matched).toBeLessThanOrEqual(estimate.maritalCount);
  });

  it("配偶者なし（未婚＋死別＋離別）は婚姻歴不詳を除いた合計になる", () => {
    const estimate = computeEstimate(raw, { ...base, maritals: ["never", "widowed", "divorced"] });
    const any = computeEstimate(raw, { ...base, maritals: ["any"] });
    expect(estimate.maritalCount).toBeLessThan(any.maritalCount);
    expect(estimate.maritalCount).toBeGreaterThan(0);
  });

  it("都道府県を複数選ぶと母数と推計値が単独選択の合計になる", () => {
    const tokyo = computeEstimate(raw, { ...base, prefectures: ["13000"] });
    const kanagawa = computeEstimate(raw, { ...base, prefectures: ["14000"] });
    const both = computeEstimate(raw, { ...base, prefectures: ["13000", "14000"] });
    expect(both.base).toBe(tokyo.base + kanagawa.base);
    expect(both.maritalCount).toBe(tokyo.maritalCount + kanagawa.maritalCount);
    expect(both.matched).toBeCloseTo(tokyo.matched + kanagawa.matched, 6);
    expect(both.prefectureLabel).toBe("東京都・神奈川県");
  });

  it("関東の一括選択は7都県の合計になる", () => {
    const kanto = ["08000", "09000", "10000", "11000", "12000", "13000", "14000"];
    const bulk = computeEstimate(raw, { ...base, prefectures: kanto });
    const total = kanto.reduce(
      (sum, code) => sum + computeEstimate(raw, { ...base, prefectures: [code] }).base,
      0,
    );
    expect(bulk.base).toBe(total);
    expect(bulk.prefectureLabel).toBe("関東（7都道府県）");
  });

  it("全国と個別都道府県を同時に選んでも二重計上しない", () => {
    const estimate = computeEstimate(raw, { ...base, prefectures: ["13000", "00000"] });
    expect(estimate.base).toBe(computeEstimate(raw, base).base);
  });

  it("補正推計と理論上限は下限以上、婚姻歴の人数以下になる", () => {
    const estimate = computeEstimate(raw, base);
    expect(estimate.matchedCorrected).toBeGreaterThanOrEqual(estimate.matched);
    expect(estimate.matchedTheoreticalMax).toBeGreaterThanOrEqual(estimate.matchedCorrected);
    expect(estimate.matchedTheoreticalMax).toBeLessThanOrEqual(estimate.maritalCount);
    expect(estimate.percentageTheoreticalMax).toBeLessThanOrEqual(100);
  });

  it("年収下限を上げると当てはまる人数は増えない", () => {
    const results = INCOME_OPTIONS.map((incomeMin) =>
      computeEstimate(raw, { ...base, incomeMin }).matched,
    );
    for (let index = 1; index < results.length; index += 1) {
      expect(results[index]).toBeLessThanOrEqual(results[index - 1] + 1e-9);
    }
  });

  it("年収の範囲を指定すると、その範囲の階級だけを数える", () => {
    const range = computeEstimate(raw, { ...base, incomeMin: 500, incomeMax: 800, heightMin: 0 });
    const lower = computeEstimate(raw, { ...base, incomeMin: 500 });
    const upper = computeEstimate(raw, { ...base, incomeMin: 800 });
    expect(range.matched).toBeGreaterThan(0);
    expect(range.matched).toBeLessThan(lower.matched);
    expect(range.matched).toBeCloseTo(lower.matched - upper.matched, 6);
    expect(range.conditions.incomeMin).toBe(500);
    expect(range.conditions.incomeMax).toBe(800);
  });

  it("年収の上限だけを指定できる", () => {
    const maxOnly = computeEstimate(raw, { ...base, incomeMin: 0, incomeMax: 800, heightMin: 0 });
    expect(maxOnly.incomeApplied).toBe(true);
    expect(maxOnly.matched).toBeGreaterThan(0);
    expect(maxOnly.matched).toBeLessThan(computeEstimate(raw, { ...base, incomeMin: 0, incomeMax: 0, heightMin: 0 }).matched);
  });

  it("年収「指定なし」は所得・就業状態で絞り込まず、婚姻歴までの人数を返す", () => {
    const estimate = computeEstimate(raw, { ...base, incomeMin: 0, incomeMax: 0, heightMin: 0 });
    expect(estimate.incomeApplied).toBe(false);
    expect(estimate.matched).toBe(estimate.maritalCount);
    expect(estimate.matchedCorrected).toBe(estimate.maritalCount);
    expect(estimate.matchedTheoreticalMax).toBe(estimate.maritalCount);
    expect(estimate.methods.some((m) => m.text.includes("所得の推計は行わず"))).toBe(true);
  });

  it("当てはまる人が0人のときは「何人に1人」を出さない", () => {
    const estimate = computeEstimate(raw, {
      sex: "female",
      ageFrom: 0,
      ageTo: 0,
      prefectures: ["00000"],
      maritals: ["any"],
      incomeMin: 1000,
      incomeMax: 0,
    });
    expect(estimate.matched).toBe(0);
    expect(estimate.oneInN).toBeNull();
    expect(estimate.percentage).toBe(0);
    expect(estimate.unavailableReason).toBeNull();
  });

  it("統計表が無い組み合わせは算出不可として明示する", () => {
    const estimate = computeEstimate(raw, { ...base, prefectures: ["99999"] });
    expect(estimate.base).toBe(0);
    expect(estimate.unavailableReason).not.toBeNull();
    expect(estimate.matched).toBe(0);
    expect(estimate.oneInN).toBeNull();
  });

  it("所得セルが秘匿（X）なら0人にせず、年収だけを算出不可にする", () => {
    const broken = cloneDataset();
    broken.income["13000"].female["04"].never.flags.suppressed = 1;
    const estimate = computeEstimate(broken, {
      sex: "female",
      ageFrom: 3,
      ageTo: 3,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 500,
      incomeMax: 0,
    });
    expect(estimate.unavailableReason).toBeNull();
    expect(estimate.incomeUnavailable).toBe(true);
    expect(estimate.complete).toBe(false);
    expect(estimate.incomeUnavailableReason).toContain("秘匿");
    expect(estimate.base).toBeGreaterThan(0);
    expect(estimate.maritalCount).toBeGreaterThan(0);
    expect(estimate.steps[0].incomeAvailable).toBe(false);
    expect(estimate.steps[0].matched).toBe(0);
  });

  it("所得セルが欠測なら0人にせず、年収だけを算出不可にする", () => {
    const broken = cloneDataset();
    broken.income["13000"].female["04"].never.flags.missing = 1;
    const estimate = computeEstimate(broken, {
      sex: "female",
      ageFrom: 3,
      ageTo: 3,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 500,
      incomeMax: 0,
    });
    expect(estimate.incomeUnavailable).toBe(true);
    expect(estimate.incomeUnavailableReason).toContain("欠測");
    expect(estimate.base).toBe(raw.census["13000"].female["30_34"].any);
  });

  it("無業者セルが欠けても0人にせず、年収だけを算出不可にする", () => {
    const broken = cloneDataset();
    delete (broken.nonEmployed["13000"].female as Record<string, unknown>)["04"];
    const estimate = computeEstimate(broken, {
      sex: "female",
      ageFrom: 3,
      ageTo: 3,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 500,
      incomeMax: 0,
    });
    expect(estimate.incomeUnavailable).toBe(true);
    expect(estimate.base).toBeGreaterThan(0);
    expect(estimate.matched).toBe(0);
  });

  it("一部の年齢だけ所得が欠けても、母数と婚姻歴は実測値の合計を保つ", () => {
    const broken = cloneDataset();
    broken.income["13000"].female["04"].never.flags.missing = 1;
    const estimate = computeEstimate(broken, {
      sex: "female",
      ageFrom: 3,
      ageTo: 5,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 500,
      incomeMax: 0,
    });
    const expectedBase = (["30_34", "35_39", "40_44"] as const).reduce(
      (sum, age) => sum + raw.census["13000"].female[age].any,
      0,
    );
    const expectedMarital = (["30_34", "35_39", "40_44"] as const).reduce(
      (sum, age) => sum + raw.census["13000"].female[age].never,
      0,
    );
    expect(estimate.base).toBe(expectedBase);
    expect(estimate.maritalCount).toBe(expectedMarital);
    expect(estimate.complete).toBe(false);
    expect(estimate.incomeUnavailableReason).toContain("30～34歳");
    // 欠けていない年齢は推計値を保持する
    expect(estimate.steps.filter((step) => step.incomeAvailable)).toHaveLength(2);
  });

  it("年収の指定がなければ所得セルが欠けていても母数と婚姻歴は返す", () => {
    const broken = cloneDataset();
    delete (broken.income["13000"].female as Record<string, unknown>)["04"];
    const estimate = computeEstimate(broken, {
      sex: "female",
      ageFrom: 3,
      ageTo: 3,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 0,
      incomeMax: 0,
    });
    expect(estimate.unavailableReason).toBeNull();
    expect(estimate.incomeUnavailable).toBe(false);
    expect(estimate.complete).toBe(true);
    expect(estimate.matched).toBeGreaterThan(0);
  });

  it("真に0件の条件は算出不可ではなく、完結した推計として扱う", () => {
    const estimate = computeEstimate(raw, {
      sex: "female",
      ageFrom: 0,
      ageTo: 0,
      prefectures: ["00000"],
      maritals: ["any"],
      incomeMin: 1000,
      incomeMax: 0,
    });
    expect(estimate.matched).toBe(0);
    expect(estimate.complete).toBe(true);
    expect(estimate.incomeUnavailable).toBe(false);
  });

  it("全都道府県の母数の合計は全国の母数と一致する", () => {
    const national = computeEstimate(raw, base).base;
    const total = prefectures
      .filter((prefecture) => prefecture.code !== "00000")
      .reduce(
        (sum, prefecture) => sum + computeEstimate(raw, { ...base, prefectures: [prefecture.code] }).base,
        0,
      );
    expect(total).toBe(national);
  });

  it("年齢階級の境界（最年少・最年長）でも破綻しない", () => {
    const youngest = computeEstimate(raw, { ...base, ageFrom: 0, ageTo: 0 });
    const oldest = computeEstimate(raw, {
      ...base,
      ageFrom: ageClasses.length - 1,
      ageTo: ageClasses.length - 1,
    });
    expect(youngest.steps).toHaveLength(1);
    expect(oldest.steps).toHaveLength(1);
    expect(youngest.base).toBeGreaterThan(0);
    expect(oldest.base).toBeGreaterThan(0);
  });

  it("75歳以上は就業構造基本調査の1区分を共通に使う", () => {
    const a = incomeSplit(raw, "00000", "male", "75_79", ["any"], 500, 0);
    const b = incomeSplit(raw, "00000", "male", "85_plus", ["any"], 500, 0);
    expect(a.rate).toBeCloseTo(b.rate, 12);
  });
});

describe("incomeSplit", () => {
  it("所得不詳は有業者総数から既知の階級の合計を引いた値になる", () => {
    const split = incomeSplit(raw, "00000", "male", "30_34", ["never"], 500, 0);
    const cell = raw.income["00000"].male["04"].never;
    const known = cell.byClass.reduce((a, b) => a + b, 0);
    expect(split.unknown).toBeCloseTo(Math.max(0, cell.total - known), 6);
    expect(split.unknown).toBeGreaterThanOrEqual(0);
  });

  it("割合の分母には無業者を含む", () => {
    const split = incomeSplit(raw, "00000", "male", "30_34", ["never"], 500, 0);
    expect(split.rate).toBeCloseTo(split.atLeast / (split.employedTotal + split.nonEmployed), 12);
    expect(split.rateCorrected).toBeGreaterThanOrEqual(split.rate);
    expect(split.rateTheoreticalMax).toBeGreaterThanOrEqual(split.rateCorrected);
    expect(split.rateTheoreticalMax).toBeLessThanOrEqual(1);
  });

  it("都道府県ごとに実測の割合が異なる", () => {
    const tokyo = incomeSplit(raw, "13000", "female", "30_34", ["never"], 500, 0);
    const okinawa = incomeSplit(raw, "47000", "female", "30_34", ["never"], 500, 0);
    expect(tokyo.rate).toBeGreaterThan(0);
    expect(okinawa.rate).toBeGreaterThan(0);
    expect(tokyo.rate).not.toBeCloseTo(okinawa.rate, 6);
  });

  it("年収上限が高い階級だけを数える", () => {
    const split = incomeSplit(raw, "00000", "male", "30_34", ["never"], 1000, 0);
    const cell = raw.income["00000"].male["04"].never;
    const expected = cell.byClass
      .map((value, index) => ({ value, min: raw.meta.incomeClasses[index].min }))
      .filter((row) => row.min >= 1000)
      .reduce((sum, row) => sum + row.value, 0);
    expect(split.atLeast).toBe(expected);
  });

  it("範囲指定は下限以上かつ上限未満の階級を数える", () => {
    const split = incomeSplit(raw, "00000", "male", "30_34", ["never"], 500, 800);
    const cell = raw.income["00000"].male["04"].never;
    const expected = cell.byClass
      .map((value, index) => ({ value, min: raw.meta.incomeClasses[index].min }))
      .filter((row) => row.min >= 500 && row.min < 800)
      .reduce((sum, row) => sum + row.value, 0);
    expect(split.atLeast).toBe(expected);
  });
});

describe("sensitivity", () => {
  it("年収の感度分析は現在の条件を含み単調に増える", () => {
    const rows = sensitivityByIncome(raw, base, INCOME_OPTIONS);
    expect(rows).toHaveLength(INCOME_OPTIONS.length);
    expect(rows[0].min).toBe(0);
    for (let index = 1; index < rows.length; index += 1) {
      expect(rows[index].matched).toBeLessThanOrEqual(rows[index - 1].matched + 1e-9);
    }
  });

  it("年齢は平行移動ではなく、上下を対称に広げる・狭める", () => {
    const rows = sensitivityByAge(raw, base);
    const narrow = rows.find((row) => row.key === "narrow");
    const current = rows.find((row) => row.key === "base");
    const wide = rows.find((row) => row.key === "wide");
    expect(narrow?.label).toBe("30～34歳");
    expect(current?.label).toBe("25～39歳");
    expect(wide?.label).toBe("20～44歳");
    expect((narrow?.matched ?? 0) < (current?.matched ?? 0)).toBe(true);
    expect((current?.matched ?? 0) < (wide?.matched ?? 0)).toBe(true);
  });

  it("感度分析の行は算出可否と理由を保持し、0人と混同しない", () => {
    const broken = cloneDataset();
    broken.income["13000"].female["04"].never.flags.suppressed = 1;
    const conditions: Conditions = {
      sex: "female",
      ageFrom: 3,
      ageTo: 4,
      prefectures: ["13000"],
      maritals: ["never"],
      incomeMin: 500,
      incomeMax: 0,
    };
    const incomeRows = sensitivityByIncome(broken, conditions, INCOME_OPTIONS);
    const current = incomeRows.find((row) => row.min === 500);
    expect(current?.available).toBe(false);
    expect(current?.reason).toContain("秘匿");

    const ageRows = sensitivityByAge(broken, conditions);
    const baseRow = ageRows.find((row) => row.key === "base");
    expect(baseRow?.available).toBe(false);
    expect(baseRow?.reason).toContain("秘匿");

    // 年収「指定なし」なら同じ欠損データでも算出できる
    const noIncome = sensitivityByIncome(broken, { ...conditions, incomeMin: 0 }, [0]);
    expect(noIncome[0].available).toBe(true);
  });

  it("年齢の端では広げる／狭めるの両方が消えても破綻しない", () => {
    const rows = sensitivityByAge(raw, { ...base, ageFrom: 0, ageTo: 0 });
    expect(rows.map((row) => row.key)).toEqual(["base"]);
    expect(rows.every((row) => row.available)).toBe(true);
    expect(Number.isFinite(rows[0].matched)).toBe(true);
  });

  it("最年長の年齢でも配列外参照しない", () => {
    const last = ageClasses.length - 1;
    const rows = sensitivityByAge(raw, { ...base, ageFrom: last, ageTo: last });
    expect(rows.map((row) => row.key)).toEqual(["base"]);
  });

  it("身長は指定なしなら割合1、指定すると単調に減る", () => {
    expect(heightSplit(raw, "male", "25_29", 0).rate).toBe(1);
    const rates = [160, 165, 170, 175, 180].map(
      (height) => heightSplit(raw, "male", "25_29", height).rate,
    );
    expect(rates.every((rate) => rate > 0 && rate < 1)).toBe(true);
    for (let index = 1; index < rates.length; index += 1) {
      expect(rates[index]).toBeLessThan(rates[index - 1]);
    }
    // 平均 171.2cm 前後なので、170cm 以上はおよそ半数
    expect(rates[2]).toBeGreaterThan(0.4);
    expect(rates[2]).toBeLessThan(0.7);
  });

  it("身長条件は人数に反映され、割合も整合する", () => {
    const withHeight = computeEstimate(raw, { ...base, heightMin: 170 });
    const without = computeEstimate(raw, base);
    expect(withHeight.heightApplied).toBe(true);
    expect(withHeight.matched).toBeLessThan(without.matched);
    expect(withHeight.percentage).toBeCloseTo((withHeight.matched / withHeight.base) * 100, 8);
    expect(withHeight.steps.every((step) => step.heightRate > 0 && step.heightRate <= 1)).toBe(true);
    expect(withHeight.methods.some((method) => method.text.includes("正規分布"))).toBe(true);
  });
});

describe("身長条件の欠測と範囲", () => {
  it("身長の統計がない年齢では、条件を黙って無視せず算出不可として伝播する", () => {
    const broken = structuredClone(raw);
    delete broken.meta.height.female["30_34"];
    const estimate = computeEstimate(broken, {
      ...base,
      sex: "female",
      heightMin: 170,
      incomeMin: 0,
    });
    expect(estimate.heightUnavailable).toBe(true);
    expect(estimate.heightUnavailableReason).toContain("30");
    expect(estimate.complete).toBe(false);
    // 母数と婚姻歴は実測値として保持し、身長で黙って落とさない
    expect(estimate.base).toBeGreaterThan(0);
    expect(estimate.maritalCount).toBeGreaterThan(0);
    // 欠けた年齢だけ合計から外し、部分集計を完全な答えとして扱わない
    expect(estimate.matched).toBeLessThan(estimate.maritalCount);
    const brokenStep = estimate.steps.find((step) => step.ageCode === "30_34");
    expect(brokenStep?.heightAvailable).toBe(false);
    expect(brokenStep?.matched).toBe(0);
  });

  it("身長条件を指定していなければ、統計がなくても算出は完結する", () => {
    const broken = structuredClone(raw);
    delete broken.meta.height.male["25_29"];
    const estimate = computeEstimate(broken, { ...base, heightMin: 0, incomeMin: 0 });
    expect(estimate.heightUnavailable).toBe(false);
    expect(estimate.complete).toBe(true);
  });

  it("身長の範囲指定は、下限だけの指定より狭い割合になる", () => {
    const onlyMin = heightSplit(raw, "male", "25_29", 165);
    const range = heightSplit(raw, "male", "25_29", 165, 175);
    expect(onlyMin.available).toBe(true);
    expect(range.available).toBe(true);
    expect(range.rate).toBeGreaterThan(0);
    expect(range.rate).toBeLessThan(onlyMin.rate);
  });

  it("誰も入らない範囲は0人として扱い、算出不可とは区別する", () => {
    const estimate = computeEstimate(raw, { ...base, heightMin: 250, incomeMin: 0 });
    expect(estimate.complete).toBe(true);
    expect(estimate.matched).toBe(0);
    expect(estimate.unavailableReason).toBeNull();
    expect(estimate.heightUnavailable).toBe(false);
  });

  it("上下限が逆転していても入れ替えて計算する", () => {
    const normal = computeEstimate(raw, { ...base, heightMin: 160, heightMax: 180, incomeMin: 0 });
    const reversed = computeEstimate(raw, { ...base, heightMin: 180, heightMax: 160, incomeMin: 0 });
    expect(reversed.matched).toBeCloseTo(normal.matched, 6);
  });
});
