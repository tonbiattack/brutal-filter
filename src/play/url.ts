import { DEFAULT_CONDITIONS } from "../engine/url";
import type { Conditions } from "../engine/types";
import type { Assumptions } from "./model";

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  meetPerYear: 30,
  acceptRate: 0.2,
  years: 5,
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Play 画面の条件をURLに載せる（自分の年収・身長は載せない）。 */
export function playUrl(partner: Conditions, assumptions: Assumptions): string {
  const params = new URLSearchParams();
  params.set("s", partner.sex);
  params.set("a", `${partner.ageFrom}-${partner.ageTo}`);
  const region = partner.prefectures[0];
  if (region && region !== "00000") {
    params.set("p", partner.prefectures.join(","));
  }
  if (partner.incomeMin > 0) {
    params.set("i", String(partner.incomeMin));
  }
  if (assumptions.meetPerYear !== DEFAULT_ASSUMPTIONS.meetPerYear) {
    params.set("n", String(assumptions.meetPerYear));
  }
  if (Math.abs(assumptions.acceptRate - DEFAULT_ASSUMPTIONS.acceptRate) > 1e-9) {
    params.set("r", String(Math.round(assumptions.acceptRate * 100)));
  }
  if (assumptions.years !== DEFAULT_ASSUMPTIONS.years) {
    params.set("y", String(assumptions.years));
  }
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

/** URLから Play の条件を復元する。壊れていても例外にせず既定値を使う。 */
export function parsePlay(
  search: string,
): { partner: Conditions; assumptions: Assumptions } | null {
  const params = new URLSearchParams(search);
  if (!params.has("s") && !params.has("a")) return null;

  const partner: Conditions = { ...DEFAULT_CONDITIONS, maritals: ["never"] };
  const sex = params.get("s");
  if (sex === "male" || sex === "female") partner.sex = sex;

  const ages = (params.get("a") ?? "").split("-").map(Number);
  if (ages.length === 2 && ages.every(Number.isFinite)) {
    const from = clamp(Math.trunc(ages[0]), 0, 12);
    partner.ageFrom = from;
    partner.ageTo = clamp(Math.trunc(ages[1]), from, 12);
  }

  const region = (params.get("p") ?? "").split(",").filter(Boolean);
  if (region.length > 0) partner.prefectures = region;

  const income = Number(params.get("i") ?? 0);
  if (Number.isFinite(income) && income >= 0) partner.incomeMin = income;

  const assumptions: Assumptions = {
    meetPerYear: clamp(Number(params.get("n") ?? DEFAULT_ASSUMPTIONS.meetPerYear), 1, 200),
    acceptRate:
      clamp(Number(params.get("r") ?? 20), 1, 50) / 100,
    years: clamp(Number(params.get("y") ?? DEFAULT_ASSUMPTIONS.years), 1, 10),
  };
  if (![assumptions.meetPerYear, assumptions.years].every(Number.isFinite)) return null;

  return { partner, assumptions };
}
