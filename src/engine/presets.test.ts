import { describe, expect, it } from "vitest";
import rawJson from "../data/dataset.json";
import { computeEstimate } from "./estimate";
import { PRESETS } from "./presets";
import type { Dataset } from "./types";

const raw = rawJson as unknown as Dataset;

describe("presets", () => {
  it("id が重複せず、ラベルが短い", () => {
    const ids = PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const preset of PRESETS) {
      expect(preset.label.length).toBeLessThanOrEqual(16);
      expect(preset.description.length).toBeGreaterThan(0);
    }
  });

  it("どのプリセットも推計できる（母数 > 0・算出不可なし）", () => {
    for (const preset of PRESETS) {
      const estimate = computeEstimate(raw, preset.conditions);
      expect(estimate.base, preset.id).toBeGreaterThan(0);
      expect(estimate.complete, preset.id).toBe(true);
      expect(estimate.matched, preset.id).toBeGreaterThan(0);
    }
  });

  it("条件例の意図が条件に反映されている", () => {
    const byId = Object.fromEntries(PRESETS.map((preset) => [preset.id, preset.conditions]));
    expect(byId.plain.incomeMin).toBe(0);
    expect(byId.income700.incomeMin).toBe(700);
    expect(byId.height170.heightMin).toBe(170);
    expect(byId.capital600.prefectures).toHaveLength(4);
    expect(byId.female.sex).toBe("female");
    expect(byId.female.ageFrom).toBe(2);
    expect(byId.female.ageTo).toBe(3);
  });
});
