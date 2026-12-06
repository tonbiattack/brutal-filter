import { describe, expect, it } from "vitest";
import {
  constantHazardProjection,
  firstMarriageProjection,
  firstMarriageRate,
} from "./firstMarriage";

describe("firstMarriageRate", () => {
  it("returns the published band for a given age", () => {
    expect(firstMarriageRate("male", 25)?.perThousand).toBeCloseTo(49.3, 5);
    expect(firstMarriageRate("female", 30)?.perThousand).toBeCloseTo(56.78, 5);
  });

  it("returns null outside 15–120", () => {
    expect(firstMarriageRate("male", 14)).toBeNull();
    expect(firstMarriageRate("male", 121)).toBeNull();
  });
});

describe("firstMarriageProjection", () => {
  it("is available for 15–79 and unavailable outside", () => {
    expect(firstMarriageProjection("male", 15).available).toBe(true);
    expect(firstMarriageProjection("male", 79).available).toBe(true);
    expect(firstMarriageProjection("male", 80).available).toBe(false);
    expect(firstMarriageProjection("female", 14).available).toBe(false);
    expect(firstMarriageProjection("female", 14).reason).toContain("15～79歳");
  });

  it("returns 1, 3 and 5 year horizons that increase", () => {
    const projection = firstMarriageProjection("male", 30);
    const values = projection.horizons.map((horizon) => horizon.probability);
    expect(projection.horizons.map((horizon) => horizon.years)).toEqual([1, 3, 5]);
    expect(values[0]).toBeGreaterThan(0);
    expect(values[1]).toBeGreaterThan(values[0]);
    expect(values[2]).toBeGreaterThan(values[1]);
    expect(values[2]).toBeLessThan(1);
  });

  it("matches the 1 − ∏(1 − h_t) calculation", () => {
    const projection = firstMarriageProjection("male", 30);
    const expected = 1 - (1 - 43.95 / 1000) ** 3;
    expect(projection.horizons[1].probability).toBeCloseTo(expected, 10);
  });

  it("is monotonic across the curve and stays within [0, 1]", () => {
    const projection = firstMarriageProjection("female", 28);
    let previous = 0;
    for (const point of projection.curve) {
      expect(point.cumulative).toBeGreaterThanOrEqual(previous);
      expect(point.cumulative).toBeLessThanOrEqual(1);
      previous = point.cumulative;
    }
  });

  it("uses the oldest available band when the horizon crosses 70", () => {
    const projection = firstMarriageProjection("female", 69);
    expect(projection.available).toBe(true);
    expect(projection.curve.at(-1)?.age).toBe(73);
    expect(projection.curve.at(-1)?.ratePerThousand).toBeCloseTo(0.14, 5);
  });

  it("keeps the source year and basis", () => {
    const projection = firstMarriageProjection("male", 40);
    expect(projection.sourceYear).toBe(2020);
    expect(projection.basis).toBe("period");
  });
});

describe("constantHazardProjection", () => {
  it("computes 1 − (1 − p)^years", () => {
    expect(constantHazardProjection(0.01, 12)).toBeCloseTo(1 - 0.99 ** 12, 10);
    expect(constantHazardProjection(0, 12)).toBe(0);
    expect(constantHazardProjection(1, 3)).toBe(1);
  });

  it("returns 0 for invalid input", () => {
    expect(constantHazardProjection(Number.NaN, 3)).toBe(0);
    expect(constantHazardProjection(0.1, 0)).toBe(0);
    expect(constantHazardProjection(0.1, -1)).toBe(0);
  });
});
