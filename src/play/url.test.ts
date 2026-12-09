import { beforeAll, describe, expect, it } from "vitest";
import type { Conditions } from "../engine/types";
import { DEFAULT_CONDITIONS } from "../engine/url";
import type { Assumptions } from "./model";
import { DEFAULT_ASSUMPTIONS, parsePlay, playUrl } from "./url";

beforeAll(() => {
  (globalThis as unknown as { window: unknown }).window = {
    location: { origin: "http://localhost", pathname: "/play/" },
  };
});

const partner: Conditions = { ...DEFAULT_CONDITIONS, maritals: ["never"] };
const assumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS };

describe("playUrl", () => {
  it("defaults are omitted from the query", () => {
    const url = playUrl(partner, assumptions);
    const params = new URLSearchParams(new URL(url).search);
    expect(params.get("s")).toBe(DEFAULT_CONDITIONS.sex);
    expect(params.get("a")).toBe(`${DEFAULT_CONDITIONS.ageFrom}-${DEFAULT_CONDITIONS.ageTo}`);
    expect(params.get("i")).toBe(String(DEFAULT_CONDITIONS.incomeMin));
    expect(params.has("n")).toBe(false);
  });

  it("keeps conditions and assumptions that differ from defaults", () => {
    const url = playUrl(
      { ...partner, incomeMin: 500, prefectures: ["13000"] },
      { meetPerYear: 60, acceptRate: 0.35, years: 7 },
    );
    const params = new URLSearchParams(new URL(url).search);
    expect(params.get("i")).toBe("500");
    expect(params.get("p")).toBe("13000");
    expect(params.get("n")).toBe("60");
    expect(params.get("r")).toBe("35");
    expect(params.get("y")).toBe("7");
  });

  it("never carries self attributes", () => {
    const params = new URLSearchParams(new URL(playUrl(partner, assumptions)).search);
    for (const key of ["us", "usx", "usa", "usi", "ush", "usm", "meetup", "cred", "mode"]) {
      expect(params.has(key)).toBe(false);
    }
  });
});

describe("parsePlay", () => {
  it("returns null for an empty query", () => {
    expect(parsePlay("")).toBeNull();
  });

  it("restores the condition and assumption fields", () => {
    const parsed = parsePlay("?s=male&a=3-5&p=13000&i=600&n=50&r=25&y=8");
    expect(parsed?.partner.sex).toBe("male");
    expect(parsed?.partner.ageFrom).toBe(3);
    expect(parsed?.partner.ageTo).toBe(5);
    expect(parsed?.partner.prefectures).toEqual(["13000"]);
    expect(parsed?.partner.incomeMin).toBe(600);
    expect(parsed?.assumptions).toEqual({ meetPerYear: 50, acceptRate: 0.25, years: 8 });
  });

  it("clamps out-of-range values instead of throwing", () => {
    const parsed = parsePlay("?s=female&a=9-3&n=999&r=99&y=99");
    expect(parsed?.partner.ageFrom).toBe(9);
    expect(parsed?.partner.ageTo).toBe(9);
    expect(parsed?.assumptions.meetPerYear).toBe(200);
    expect(parsed?.assumptions.acceptRate).toBe(0.5);
    expect(parsed?.assumptions.years).toBe(10);
  });
});


