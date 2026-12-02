import { ageClasses, INCOME_OPTIONS, prefectures } from "./dataset";
import type { Conditions, Marital, Sex } from "./types";

const SEXES: Sex[] = ["male", "female"];
const MARITALS: Marital[] = ["any", "never", "married", "widowed", "divorced"];

export const DEFAULT_CONDITIONS: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 4,
  prefecture: "00000",
  marital: "never",
  incomeMin: 500,
};

/** URL クエリ（?s=male&a=2-4&p=13000&m=never&i=500）との相互変換。 */
export function serializeConditions(conditions: Conditions): string {
  const params = new URLSearchParams();
  params.set("s", conditions.sex);
  params.set("a", `${conditions.ageFrom}-${conditions.ageTo}`);
  params.set("p", conditions.prefecture);
  params.set("m", conditions.marital);
  params.set("i", String(conditions.incomeMin));
  return params.toString();
}

export function parseConditions(search: string): Conditions {
  const params = new URLSearchParams(search);
  const sex = params.get("s");
  const age = params.get("a");
  const prefecture = params.get("p");
  const marital = params.get("m");
  const incomeRaw = params.get("i");
  const income = incomeRaw === null ? Number.NaN : Number(incomeRaw);

  const conditions: Conditions = { ...DEFAULT_CONDITIONS };

  if (sex && SEXES.includes(sex as Sex)) conditions.sex = sex as Sex;

  if (age && /^\d+-\d+$/.test(age)) {
    const [from, to] = age.split("-").map(Number);
    const maxIndex = ageClasses.length - 1;
    if (from >= 0 && to <= maxIndex && from <= to) {
      conditions.ageFrom = from;
      conditions.ageTo = to;
    }
  }

  if (prefecture && prefectures.some((p) => p.code === prefecture)) {
    conditions.prefecture = prefecture;
  }

  if (marital && MARITALS.includes(marital as Marital)) {
    conditions.marital = marital as Marital;
  }

  if (Number.isFinite(income) && (INCOME_OPTIONS as readonly number[]).includes(income)) {
    conditions.incomeMin = income;
  }

  return conditions;
}

export function currentUrl(conditions: Conditions): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?${serializeConditions(conditions)}`;
}
