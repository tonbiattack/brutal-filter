import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { computeEstimate } from "./estimate";
import { formatJapaneseCount } from "./format";
import { estimateConditionText, estimateSubject, shareSentence } from "./summary";
import type { Conditions, Dataset } from "./types";

const raw = rawJson as unknown as Dataset;

const withIncome: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 3,
  prefectures: ["00000"],
  maritals: ["never"],
  incomeMin: 500,
  incomeMax: 0,
  heightMin: 0,
};

const noExtras: Conditions = { ...withIncome, incomeMin: 0, incomeMax: 0, heightMin: 0 };

describe("summary", () => {
  it("主語と条件の文言を画面と同じ形で作る", () => {
    const estimate = computeEstimate(raw, withIncome);
    expect(estimateSubject(estimate)).toBe("全国の25～34歳・未婚の男性");
    expect(estimateConditionText(estimate)).toBe("年収500万円以上");
  });

  it("共有文は画面と同じ丸め・割合を使う", () => {
    const estimate = computeEstimate(raw, withIncome);
    const rounded = Math.round(estimate.matched / 100) * 100;
    const sentence = shareSentence(estimate);
    expect(sentence).not.toBeNull();
    expect(sentence).toContain("全国の25～34歳・未婚の男性で、年収500万円以上に当てはまる人は");
    expect(sentence).toContain("25～34歳の男性の");
    expect(sentence).toContain("人（");
    expect(sentence?.endsWith("）。")).toBe(true);
    expect(sentence).toContain(`${formatJapaneseCount(rounded)}人`);
  });

  it("条件が年収・身長だけのときは主語に「は」でつなぐ", () => {
    const estimate = computeEstimate(raw, noExtras);
    expect(estimateConditionText(estimate)).toBe("");
    expect(shareSentence(estimate)).toMatch(/全国の25～34歳・未婚の男性は [\d,万]+人（/);
  });

  it("算出できない条件では null を返す（誤った数字を配らない）", () => {
    const estimate = computeEstimate(raw, withIncome);
    expect(shareSentence({ ...estimate, complete: false })).toBeNull();
  });
});
