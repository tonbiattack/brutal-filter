import { ageClasses, HEIGHT_OPTIONS, INCOME_MAX_OPTIONS, INCOME_OPTIONS, prefectures } from "./dataset";
import type { Conditions, Marital, Sex } from "./types";

const SEXES: Sex[] = ["male", "female"];
const MARITALS: Marital[] = ["any", "never", "married", "widowed", "divorced"];
const INCOME_LIMIT = 2000;

export interface Scenario {
  id: string;
  name: string;
  conditions: Conditions;
}

/** 比較に保存できる条件セットの上限。 */
export const MAX_SCENARIOS = 3;

export const DEFAULT_CONDITIONS: Conditions = {
  sex: "male",
  ageFrom: 2,
  ageTo: 4,
  prefectures: ["00000"],
  maritals: ["never"],
  incomeMin: 500,
  incomeMax: 0,
  heightMin: 0,
  heightMax: 0,
};

/** 全国と個別都道府県が混在したら全国に畳む（全国は47都道府県の合計のため）。 */
export function normalizePrefSelections(codes: string[]): string[] {
  if (codes.includes("00000")) return ["00000"];
  const unique = [...new Set(codes)];
  return unique.length > 0 ? unique : ["00000"];
}

/** 空の選択は既定値に戻す（空を「すべて」と解釈しない）。 */
export function normalizeMaritals(maritals: Marital[]): Marital[] {
  if (maritals.includes("any")) return ["any"];
  const unique = [...new Set(maritals)];
  return unique.length > 0 ? unique : ["never"];
}

/** ?s=male&a=2-4&p=13000,14000&m=never,divorced&i=500-800 との相互変換。 */
export function serializeConditions(conditions: Conditions): string {
  const params = new URLSearchParams();
  params.set("s", conditions.sex);
  params.set("a", `${conditions.ageFrom}-${conditions.ageTo}`);
  params.set("p", conditions.prefectures.join(","));
  params.set("m", conditions.maritals.join(","));
  params.set(
    "i",
    conditions.incomeMax > 0 ? `${conditions.incomeMin}-${conditions.incomeMax}` : String(conditions.incomeMin),
  );
  const heightMin = conditions.heightMin ?? 0;
  const heightMax = conditions.heightMax ?? 0;
  if (heightMin > 0 && heightMax > 0) params.set("h", `${heightMin}-${heightMax}`);
  else if (heightMin > 0) params.set("h", String(heightMin));
  else if (heightMax > 0) params.set("h", `-${heightMax}`);
  return params.toString();
}

function parseIncome(raw: string | null): { min: number; max: number } {
  if (raw === null) return { min: Number.NaN, max: 0 };
  const [minRaw, maxRaw] = raw.split("-");
  const min = Number(minRaw);
  const max = maxRaw === undefined ? 0 : Number(maxRaw);
  if (!Number.isFinite(min) || (maxRaw !== undefined && !Number.isFinite(max))) {
    return { min: Number.NaN, max: 0 };
  }
  if (max > 0 && min >= max) {
    // 逆転・同値の指定は寛容に解釈する（同値は下限のみ）。
    return min > max ? { min: max, max: min } : { min, max: 0 };
  }
  return { min, max };
}

/** h=170 / h=160-180 / h=-180 を解釈する。旧形式（下限のみ）も受け付ける。 */
function parseHeight(raw: string | null): { min: number; max: number } {
  if (raw === null) return { min: Number.NaN, max: 0 };
  const allowed = HEIGHT_OPTIONS as readonly number[];
  const valid = (value: number) => Number.isFinite(value) && value >= 0 && value <= 200 && allowed.includes(value);
  const [minRaw, maxRaw] = raw.split("-");
  const min = minRaw === "" ? 0 : Number(minRaw);
  const max = maxRaw === undefined || maxRaw === "" ? 0 : Number(maxRaw);
  if (!valid(min) || (max > 0 && !valid(max))) return { min: Number.NaN, max: 0 };
  if (max > 0 && min > max) return { min: max, max: min };
  if (max > 0 && min === max) return { min, max: 0 };
  return { min, max };
}

export function parseConditions(search: string): Conditions {
  const params = new URLSearchParams(search);
  const sex = params.get("s");
  const age = params.get("a");
  const prefectureRaw = params.get("p");
  const maritalRaw = params.get("m");
  const { min, max } = parseIncome(params.get("i"));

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

  if (prefectureRaw) {
    const codes = prefectureRaw
      .split(",")
      .map((code) => code.trim())
      .filter((code) => prefectures.some((p) => p.code === code));
    if (codes.length > 0) conditions.prefectures = normalizePrefSelections(codes);
  }

  if (maritalRaw) {
    const maritals = maritalRaw
      .split(",")
      .map((value) => value.trim())
      .filter((value): value is Marital => MARITALS.includes(value as Marital));
    if (maritals.length > 0) conditions.maritals = normalizeMaritals(maritals);
  }

  if (Number.isFinite(min) && min >= 0 && min <= INCOME_LIMIT) {
    const allowed = INCOME_OPTIONS as readonly number[];
    const allowedMax = INCOME_MAX_OPTIONS as readonly number[];
    if (allowed.includes(min)) {
      conditions.incomeMin = min;
      if (max > 0 && max <= INCOME_LIMIT && allowedMax.includes(max)) {
        conditions.incomeMax = max;
      }
    }
  }

  const { min: heightMin, max: heightMax } = parseHeight(params.get("h"));
  if (Number.isFinite(heightMin)) {
    conditions.heightMin = heightMin;
    conditions.heightMax = heightMax;
  }

  return conditions;
}

export function currentUrl(conditions: Conditions, scenarios: Scenario[] = []): string {
  const { origin, pathname } = window.location;
  const query = serializeConditions(conditions);
  const extra = scenarios
    .slice(0, MAX_SCENARIOS)
    .map((scenario) => `sc=${encodeURIComponent(serializeConditions(scenario.conditions))}`)
    .join("&");
  return `${origin}${pathname}?${query}${extra ? `&${extra}` : ""}`;
}

/** 比較用の条件セットをURLから復元する。壊れた値は既定条件に丸める。 */
export function parseScenarioList(params: URLSearchParams): Scenario[] {
  return params
    .getAll("sc")
    .slice(0, MAX_SCENARIOS)
    .map((raw, index) => ({
      id: `url-${index}`,
      name: `条件${index + 1}`,
      conditions: parseConditions(raw),
    }));
}
