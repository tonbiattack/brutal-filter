import { describe, expect, it } from "vitest";
import {
  formatApprox,
  formatCount,
  formatEstimatedCount,
  formatJapaneseCount,
  formatOneInN,
  formatPercentage,
} from "./format";

describe("format", () => {
  it("3桁区切りで人数を出す", () => {
    expect(formatCount(1234567)).toBe("1,234,567");
    expect(formatCount(0)).toBe("0");
  });

  it("1万人以上は万単位の概数にする", () => {
    expect(formatApprox(123456)).toBe("約12.3万人");
    expect(formatApprox(9999)).toBe("約9,999人");
  });

  it("割合は桁数を使い分ける", () => {
    expect(formatPercentage(12.345)).toBe("12.3%");
    expect(formatPercentage(3.21)).toBe("3.21%");
    expect(formatPercentage(0.001)).toBe("0.05%未満");
    expect(formatPercentage(0)).toBe("0.00%");
  });

  it("万・億区切りで読める人数にする", () => {
    expect(formatJapaneseCount(9999)).toBe("9,999");
    expect(formatJapaneseCount(10000)).toBe("1万");
    expect(formatJapaneseCount(59361)).toBe("5万9,361");
    expect(formatJapaneseCount(2019442)).toBe("201万9,442");
    expect(formatJapaneseCount(123456789)).toBe("1億2,345万6,789");
    expect(formatJapaneseCount(0)).toBe("0");
  });

  it("何人に1人かを出す", () => {
    expect(formatOneInN(9.7)).toBe("約9.7人に1人");
    expect(formatOneInN(150)).toBe("約150人に1人");
    expect(formatOneInN(1)).toBe("ほぼ全員");
    expect(formatOneInN(null)).toBe("—");
  });

  it("推計値は100人単位に丸める", () => {
    expect(formatEstimatedCount(123078)).toBe("12万3,100");
    expect(formatEstimatedCount(59361)).toBe("5万9,400");
    expect(formatEstimatedCount(9999)).toBe("1万");
    expect(formatEstimatedCount(0)).toBe("0");
  });
});
