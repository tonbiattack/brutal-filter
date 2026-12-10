import { describe, expect, it } from "vitest";
import { SURVEY_YEARS, timeSeriesAvailability } from "./comparability";

describe("時系列比較の可否", () => {
  it("現行データでは時系列比較を算出不可とする", () => {
    const availability = timeSeriesAvailability();
    expect(availability.supported).toBe(false);
    expect(availability.reason).toContain("時系列比較");
    expect(availability.reason).toContain("古い推計");
  });

  it("調査年をデータと一緒に示す", () => {
    expect(SURVEY_YEARS.census).toBe(2020);
    expect(SURVEY_YEARS.income).toBe(2022);
    expect(SURVEY_YEARS.height).toBe(2024);
  });
});
