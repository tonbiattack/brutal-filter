import { describe, expect, it } from "vitest";
import { dataset } from "../engine/dataset";
import {
  formatPercentile,
  formatProbability,
  formatYears,
  histogram,
  matchModel,
  runOneLife,
  simulateLives,
  specPosition,
  type Assumptions,
} from "./model";

const base: Assumptions = { meetPerYear: 30, acceptRate: 0.2, years: 5 };
const simple = { matched: 50, base: 1000, complete: true };

describe("matchModel", () => {
  it("条件に合う割合と相互選択の仮定から p と確率を出す", () => {
    const model = matchModel(simple, base)!;
    expect(model.share).toBeCloseTo(0.05, 6);
    expect(model.p).toBeCloseTo(0.01, 6);
    expect(model.pYear).toBeCloseTo(0.2603, 4);
    // 1−(1−0.01)^(30×5)
    expect(model.withinWindow).toBeCloseTo(1 - Math.pow(0.99, 150), 6);
    expect(model.within[5]).toBeCloseTo(model.withinWindow, 10);
  });

  it("幾何分布の期待と中央値", () => {
    const model = matchModel(simple, base)!;
    expect(model.expectedYears!).toBeCloseTo(1 / (30 * 0.01), 6);
    expect(model.medianYears!).toBeCloseTo(Math.log(0.5) / Math.log(0.99) / 30, 6);
    expect(model.medianYears!).toBeLessThan(model.expectedYears!);
  });

  it("期間が長いほど確率は上がり、未成立は下がる", () => {
    const short = matchModel(simple, { ...base, years: 1 })!;
    const long = matchModel(simple, { ...base, years: 10 })!;
    expect(long.withinWindow).toBeGreaterThan(short.withinWindow);
    expect(long.unmatched).toBeLessThan(short.unmatched);
    expect(long.unmatched).toBeCloseTo(1 - long.withinWindow, 10);
  });

  it("知り合う人数が増えるほど確率は上がる", () => {
    const few = matchModel(simple, { ...base, meetPerYear: 5 })!;
    const many = matchModel(simple, { ...base, meetPerYear: 120 })!;
    expect(many.withinWindow).toBeGreaterThan(few.withinWindow);
  });

  it("推計が不完全・母集団なし・条件適合0ならnull", () => {
    expect(matchModel({ ...simple, complete: false }, base)).toBeNull();
    expect(matchModel({ matched: 50, base: 0, complete: true }, base)).toBeNull();
    expect(matchModel({ matched: 0, base: 1000, complete: true }, base)).toBeNull();
  });

  it("相互選択の割合が0なら確率0で、期待年数は出さない", () => {
    const model = matchModel(simple, { ...base, acceptRate: 0 })!;
    expect(model.p).toBe(0);
    expect(model.withinWindow).toBe(0);
    expect(model.expectedYears).toBeNull();
    expect(model.medianYears).toBeNull();
  });
});

describe("simulateLives", () => {
  it("同じシードなら同じ結果", () => {
    const model = matchModel(simple, base)!;
    const a = simulateLives(model, base, { trials: 400, seed: 7 });
    const b = simulateLives(model, base, { trials: 400, seed: 7 });
    expect(a.years).toEqual(b.years);
    expect(a.matched).toBe(b.matched);
    expect(a.years).toHaveLength(400);
    const c = simulateLives(model, base, { trials: 400, seed: 8 });
    expect(c.years).not.toEqual(a.years);
  });

  it("試行回数だけ結果が返り、成立は期間内に収まる", () => {
    const model = matchModel(simple, { ...base, years: 3 })!;
    const sim = simulateLives(model, { ...base, years: 3 }, { trials: 2000, seed: 1 });
    expect(sim.trials).toBe(2000);
    expect(sim.matched).toBeLessThanOrEqual(2000);
    for (const year of sim.years) {
      if (year !== null) expect(year).toBeLessThanOrEqual(3);
    }
  });

  it("成立する割合は理論値の近くに収まる", () => {
    const model = matchModel(simple, base)!;
    const sim = simulateLives(model, base, { trials: 20000, seed: 3 });
    expect(sim.matched / sim.trials).toBeCloseTo(model.withinWindow, 1);
    expect(Math.abs(sim.matched / sim.trials - model.withinWindow)).toBeLessThan(0.03);
  });

  it("成立しにくい条件でも未成立を落とさず数える", () => {
    const model = matchModel({ matched: 1, base: 100000, complete: true }, { ...base, years: 2 })!;
    const sim = simulateLives(model, base, { trials: 500, seed: 2 });
    expect(sim.matched).toBeLessThan(sim.trials);
    expect(sim.years.filter((year) => year === null)).toHaveLength(sim.trials - sim.matched);
  });
});

describe("runOneLife", () => {
  it("1回の人生も同じシードで再現でき、成立後は打ち切る", () => {
    const model = matchModel(simple, { ...base, years: 10 })!;
    const life = runOneLife(model, { ...base, years: 10 }, 42);
    const again = runOneLife(model, { ...base, years: 10 }, 42);
    expect(life.matchedYear).toBe(again.matchedYear);
    expect(life.timeline).toEqual(again.timeline);
    if (life.matchedYear !== null) {
      expect(life.timeline[life.timeline.length - 1].hits).toBeGreaterThan(0);
      expect(life.timeline.length).toBeLessThanOrEqual(10);
    } else {
      expect(life.timeline).toHaveLength(10);
    }
  });

  it("未成立のときは全期間を出し、成立0で終わる", () => {
    const model = matchModel(simple, { ...base, years: 5, acceptRate: 0 })!;
    const life = runOneLife(model, base, 9);
    expect(life.matchedYear).toBeNull();
    expect(life.timeline).toHaveLength(5);
    expect(life.timeline.every((row) => row.hits === 0)).toBe(true);
  });
});

describe("histogram", () => {
  it("最後のビンは未成立で、合計は試行回数", () => {
    const model = matchModel(simple, base)!;
    const sim = simulateLives(model, base, { trials: 1000, seed: 5 });
    const bins = histogram(sim, base.years);
    expect(bins[bins.length - 1].label).toBe("未成立");
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(1000);
    expect(bins[bins.length - 1].count).toBe(1000 - sim.matched);
  });

  it("成立ビンの区切りは年で示す", () => {
    const bins = histogram({ years: [0.3, 1.2, null] }, 5);
    expect(bins[0].label).toBe("1年目");
    expect(bins[1].label).toBe("2年目");
    expect(bins.map((bin) => bin.count)).toEqual([1, 1, 0, 0, 0, 1]);
  });
});

describe("format", () => {
  it("1%未満は小数1桁で残す", () => {
    expect(formatProbability(0.004)).toBe("0.4%");
    expect(formatProbability(0.11)).toBe("11%");
  });

  it("上位%は1%未満だけ小数を残す", () => {
    expect(formatPercentile(0.004)).toBe("上位0.4%");
    expect(formatPercentile(0.38)).toBe("上位38%");
    expect(formatPercentile(null)).toBe("—");
  });

  it("年数は1年未満を月で表す", () => {
    expect(formatYears(0.5)).toBe("6か月");
    expect(formatYears(1)).toBe("1年");
    expect(formatYears(2.34)).toBe("2.3年");
    expect(formatYears(null)).toBe("—");
  });

  it("極端に小さい割合は下限つきで表す", () => {
    expect(formatProbability(0.0002)).toBe("<0.1%");
    expect(formatPercentile(0.0002)).toBe("上位0.1%未満");
  });
});

describe("specPosition", () => {
  it("年収が高いほど上位の割合は小さくなる", () => {
    const low = specPosition(dataset, "male", "25_29", 300, 170);
    const high = specPosition(dataset, "male", "25_29", 1000, 170);
    expect(low.incomeShare).not.toBeNull();
    expect(high.incomeShare).not.toBeNull();
    expect(high.incomeShare!).toBeLessThan(low.incomeShare!);
  });

  it("身長が高いほど上位の割合は小さくなる", () => {
    const short = specPosition(dataset, "male", "25_29", 500, 165);
    const tall = specPosition(dataset, "male", "25_29", 500, 185);
    expect(tall.heightShare!).toBeLessThan(short.heightShare!);
  });

  it("両方は年収と身長の積（独立の仮定）", () => {
    const position = specPosition(dataset, "female", "25_29", 500, 160);
    expect(position.bothShare).toBeCloseTo(position.incomeShare! * position.heightShare!, 10);
  });

  it("年収を指定しなければ年収の割合はnull", () => {
    expect(specPosition(dataset, "male", "25_29", 0, 170).incomeShare).toBeNull();
  });
});


