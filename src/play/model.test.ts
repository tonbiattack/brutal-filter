import { describe, expect, it } from "vitest";
import { dataset } from "../engine/dataset";
import {
  formatPercentile,
  formatProbability,
  playProbability,
  specPosition,
  type Assumptions,
} from "./model";

const base: Assumptions = { meetPerYear: 30, contactRate: 0.3, dateRate: 0.1, years: 3 };

describe("playProbability", () => {
  it("条件に合う割合と接触・交際の仮定を掛けて確率を出す", () => {
    const result = playProbability({ matched: 50, base: 1000, complete: true }, base);
    if (!result) throw new Error("結果がnull");
    expect(result.share).toBeCloseTo(0.05, 6);
    // λ = 30 × 0.3 × 0.1 × 0.05 = 0.045
    expect(result.lambda).toBeCloseTo(0.045, 6);
    expect(result.probability).toBeCloseTo(1 - Math.exp(-0.045 * 3), 6);
  });

  it("期間が長いほど確率は上がる", () => {
    const short = playProbability({ matched: 50, base: 1000, complete: true }, base);
    const long = playProbability({ matched: 50, base: 1000, complete: true }, { ...base, years: 5 });
    expect(long!.probability).toBeGreaterThan(short!.probability);
  });

  it("知り合う人数が増えるほど確率は上がる", () => {
    const few = playProbability({ matched: 50, base: 1000, complete: true }, base);
    const many = playProbability(
      { matched: 50, base: 1000, complete: true },
      { ...base, meetPerYear: 120 },
    );
    expect(many!.probability).toBeGreaterThan(few!.probability);
  });

  it("弱め・強めの幅は確率を挟む", () => {
    const result = playProbability({ matched: 50, base: 1000, complete: true }, base)!;
    expect(result.low).toBeLessThanOrEqual(result.probability);
    expect(result.high).toBeGreaterThanOrEqual(result.probability);
  });

  it("推計が不完全ならnull", () => {
    expect(playProbability({ matched: 50, base: 1000, complete: false }, base)).toBeNull();
    expect(playProbability({ matched: 0, base: 1000, complete: true }, base)).toBeNull();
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
});

describe("format edge", () => {
  it("極端に小さい割合は下限つきで表す", () => {
    expect(formatProbability(0.0002)).toBe("<0.1%");
    expect(formatPercentile(0.0002)).toBe("上位0.1%未満");
  });
});
