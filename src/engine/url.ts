import { ageClasses, HEIGHT_OPTIONS, INCOME_MAX_OPTIONS, INCOME_OPTIONS, prefectures } from "./dataset";
import { DEFAULT_CREDIBILITY, type CredibilityInputs } from "./credibility";
import {
  DEFAULT_MEETUP,
  MAX_SELF_AGE,
  MIN_SELF_AGE,
  type MeetupInputs,
  type SelfMarital,
  type SelfProfile,
} from "./simulator";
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

/**
 * シミュレーターのURLから相手条件を復元する。
 * URLに相手の性別（s）が無い場合は、自分の性別の逆を既定にする。
 * 婚活の相手として有配偶者は選べないため、常に取り除く。
 */
export function partnerConditionsFromSearch(
  conditions: Conditions,
  hasPartnerSex: boolean,
  selfSex: Sex,
): Conditions {
  const maritals = conditions.maritals.filter((marital) => marital !== "married");
  const sex = hasPartnerSex ? conditions.sex : selfSex === "male" ? "female" : "male";
  return { ...conditions, sex, maritals: maritals.length > 0 ? maritals : ["any"] };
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

export type UrlMode = "estimate" | "simulator";

/** 婚活シミュレーターの状態。モードと、任意で含める自分の入力をまとめる。 */
export interface ShareOptions {
  mode?: UrlMode;
  self?: SelfProfile;
  meetup?: MeetupInputs;
  credibility?: CredibilityInputs;
  /** 自分の入力をURLに含めるか。シミュレーターでは既定 true、推計タブでは既定 false。 */
  includeSelf?: boolean;
  /** 詳細分析（組み合わせ・都道府県・比較・書き出し）を開いた状態か。 */
  detail?: boolean;
}

const SELF_MARITALS: SelfMarital[] = ["never", "widowed", "divorced"];
const SELF_INCOME_OPTIONS = [...INCOME_OPTIONS, 1200, 1500];
const SELF_MONTHS = [0, 3, 6, 12, 24, 36, 60];

function optionalNumber(raw: string | null): number | null {
  if (raw === null || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** 自分の入力をURLパラメーターにする。未指定は「パラメーターを置かない」で表す。 */
export function serializeSelf(self: SelfProfile): URLSearchParams {
  const params = new URLSearchParams();
  params.set("usx", self.sex);
  params.set("usa", String(self.age));
  if (self.prefecture) params.set("usp", self.prefecture);
  if (self.income !== null) params.set("usi", String(self.income));
  if (self.height !== null) params.set("ush", String(self.height));
  if (self.marital) params.set("usm", self.marital);
  if (self.months !== null) params.set("usd", String(self.months));
  return params;
}

/**
 * 自分の入力を復元する。`us=1` か、シミュレーターで `us` 未指定（既定で含める）のときに読む。
 * `us=0` のときは読まない。未指定・0・欠損を区別する。
 */
export function parseSelf(params: URLSearchParams, enabled: boolean): SelfProfile | null {
  if (!enabled) return null;
  const sex = params.get("usx");
  const ageRaw = params.get("usa");
  if (sex !== "male" && sex !== "female") return null;
  const age = Number(ageRaw);
  if (!Number.isFinite(age) || age < MIN_SELF_AGE || age > MAX_SELF_AGE) return null;

  const prefecture = params.get("usp");
  const income = optionalNumber(params.get("usi"));
  const height = optionalNumber(params.get("ush"));
  const marital = params.get("usm");
  const months = optionalNumber(params.get("usd"));

  return {
    sex,
    age,
    prefecture: prefecture && prefectures.some((p) => p.code === prefecture && p.code !== "00000") ? prefecture : null,
    income:
      income !== null && SELF_INCOME_OPTIONS.includes(income) && income >= 0 && income <= 2000
        ? income
        : null,
    height: height !== null && height >= 150 && height <= 190 ? height : null,
    marital: marital && SELF_MARITALS.includes(marital as SelfMarital) ? (marital as SelfMarital) : null,
    months: months !== null && SELF_MONTHS.includes(months) ? months : null,
  };
}

function serializeAnalysis(meetup: MeetupInputs, credibility: CredibilityInputs): URLSearchParams {
  const params = new URLSearchParams();
  params.set("ue", String(meetup.meetingsPerMonth));
  if (meetup.probabilityPerCandidate !== null) {
    params.set("upr", String(Math.round(meetup.probabilityPerCandidate * 1000) / 10));
  }
  if (credibility.enabled) {
    params.set("uc", "1");
    if (credibility.q !== null) params.set("uq", String(Math.round(credibility.q * 10000) / 100));
    if (credibility.falsePositive !== null) {
      params.set("uf", String(Math.round(credibility.falsePositive * 10000) / 100));
    }
    if (credibility.sensitivity !== null) {
      params.set("usen", String(Math.round(credibility.sensitivity * 10000) / 100));
    }
  }
  return params;
}

function parseAnalysis(params: URLSearchParams): { meetup: MeetupInputs; credibility: CredibilityInputs } {
  const meetings = optionalNumber(params.get("ue"));
  const pRaw = optionalNumber(params.get("upr"));
  const meetup: MeetupInputs = {
    meetingsPerMonth: meetings !== null && meetings >= 0 && meetings <= 100 ? meetings : DEFAULT_MEETUP.meetingsPerMonth,
    months: null,
    probabilityPerCandidate:
      pRaw !== null && pRaw >= 0 && pRaw <= 100 ? pRaw / 100 : null,
  };

  const percent = (raw: string | null): number | null => {
    const value = optionalNumber(raw);
    return value !== null && value >= 0 && value <= 100 ? value / 100 : null;
  };

  const credibility: CredibilityInputs = {
    enabled: params.get("uc") === "1",
    q: percent(params.get("uq")),
    falsePositive: percent(params.get("uf")),
    sensitivity: percent(params.get("usen")) ?? DEFAULT_CREDIBILITY.sensitivity,
  };

  return { meetup, credibility };
}

export interface ShareState {
  mode: UrlMode;
  conditions: Conditions;
  scenarios: Scenario[];
  self: SelfProfile | null;
  /** シミュレーターで自分の条件をURLに含めるか。既定は true。 */
  includeSelf: boolean;
  meetup: MeetupInputs;
  credibility: CredibilityInputs;
}

/** モード・相手条件・保存条件・（明示時のみ）自分の入力をまとめて復元する。 */
export function parseShareState(search: string): ShareState {
  const params = new URLSearchParams(search);
  const analysis = parseAnalysis(params);
  const mode = params.get("mode") === "marriage" ? "simulator" : "estimate";
  const us = params.get("us");
  const includeSelf = us === "1" ? true : us === "0" ? false : mode === "simulator";
  const self = parseSelf(params, includeSelf);
  return {
    mode,
    conditions: parseConditions(search),
    scenarios: parseScenarioList(params),
    self,
    includeSelf,
    meetup: { ...analysis.meetup, months: self?.months ?? null },
    credibility: analysis.credibility,
  };
}

export function currentUrl(
  conditions: Conditions,
  scenarios: Scenario[] = [],
  options: ShareOptions = {},
): string {
  const { origin, pathname } = window.location;
  const params = new URLSearchParams(serializeConditions(conditions));
  if (options.mode === "simulator") params.set("mode", "marriage");
  if (options.detail) params.set("detail", "1");
  for (const scenario of scenarios.slice(0, MAX_SCENARIOS)) {
    params.append("sc", serializeConditions(scenario.conditions));
  }
  if (options.mode === "simulator") {
    if (options.includeSelf && options.self) {
      params.set("us", "1");
      const selfParams = serializeSelf(options.self);
      selfParams.forEach((value, key) => params.set(key, value));
      if (options.meetup && options.credibility) {
        serializeAnalysis(options.meetup, options.credibility).forEach((value, key) => params.set(key, value));
      }
    } else {
      // 既定は含める。明示的に外したときだけ us=0 を残し、再読込でも外れたままにする。
      params.set("us", "0");
    }
  }
  return `${origin}${pathname}?${params.toString()}`;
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

