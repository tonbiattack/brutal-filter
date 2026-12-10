import { describe, expect, it } from "vitest";
import { PREVIOUS_CENSUS_REASON, SURVEY_YEARS, timeSeriesAvailability } from "./comparability";

describe("時系列比較の可否", () => {
  it("国勢調査の母数・婚姻歴の範囲で比較できると示す", () => {
    const availability = timeSeriesAvailability();
    expect(availability.supported).toBe(true);
    expect(availability.scope).toBe("census-base-and-marital");
    expect(availability.reason).toBe(PREVIOUS_CENSUS_REASON);
    expect(availability.reason).toContain("年収・身長");
  });

  it("調査年をデータと一緒に示す", () => {
    expect(SURVEY_YEARS.census).toBe(2020);
    expect(SURVEY_YEARS.income).toBe(2022);
    expect(SURVEY_YEARS.height).toBe(2024);
  });
});
