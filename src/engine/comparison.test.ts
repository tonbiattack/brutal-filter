import { describe, expect, it } from "vitest";
import {
  changedConditionLabels,
  comparisonDelta,
  formatRatio,
} from "./comparison";
import { prefectureListLabel } from "./dataset";
import { DEFAULT_CONDITIONS } from "./url";

describe("changedConditionLabels", () => {
  it("年齢と年収の同時変化を両方返す", () => {
    const other = { ...DEFAULT_CONDITIONS, ageFrom: 25, ageTo: 34, incomeMin: 600 };
    expect(changedConditionLabels({ ...DEFAULT_CONDITIONS, incomeMin: 500 }, other)).toEqual([
      "年齢",
      "年収",
    ]);
  });

  it("都道府県・年収・身長の変化を返す", () => {
    const base = { ...DEFAULT_CONDITIONS, ageFrom: 25, ageTo: 34, prefectures: ["00000"], incomeMin: 600 };
    const other = {
      ...base,
      prefectures: ["13000", "11000", "12000", "14000"],
      incomeMin: 800,
      heightMin: 175,
    };
    expect(changedConditionLabels(base, other)).toEqual(["都道府県", "年収", "身長"]);
  });

  it("並び順が違うだけの都道府県は変化とみなさない", () => {
    const base = { ...DEFAULT_CONDITIONS, prefectures: ["13000", "11000"] };
    const other = { ...base, prefectures: ["11000", "13000"] };
    expect(changedConditionLabels(base, other)).toEqual([]);
  });
});

describe("comparisonDelta / formatRatio", () => {
  it("基準との差と倍率を返す", () => {
    expect(comparisonDelta(200700, 695300)).toEqual({ delta: -494600, ratio: 200700 / 695300 });
  });

  it("算出不可は null", () => {
    expect(comparisonDelta(null, 695300)).toEqual({ delta: null, ratio: null });
  });

  it("倍率の表記を桁で切り替える", () => {
    expect(formatRatio(1)).toBe("1倍");
    expect(formatRatio(0.2887)).toBe("0.29倍");
    expect(formatRatio(0.0121)).toBe("0.012倍");
    expect(formatRatio(12.4)).toBe("12倍");
    expect(formatRatio(null)).toBe("—");
  });
});

describe("prefectureListLabel", () => {
  it("4都県を省略せず列挙する", () => {
    expect(prefectureListLabel(["13000", "11000", "12000", "14000"])).toBe(
      "東京都・埼玉県・千葉県・神奈川県",
    );
  });

  it("単一と全国は従来どおり", () => {
    expect(prefectureListLabel(["13000"])).toBe("東京都");
    expect(prefectureListLabel(["00000"])).toBe("全国");
  });
});
