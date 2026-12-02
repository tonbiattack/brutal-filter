export type Sex = "male" | "female";
export type Marital = "any" | "never" | "married" | "widowed" | "divorced";

export interface AgeClass {
  code: string;
  label: string;
}

export interface IncomeClass {
  code: string;
  label: string;
  min: number;
  max: number | null;
}

export interface Option {
  code: string;
  label: string;
}

export interface Source {
  id: string;
  name: string;
  publisher: string;
  url: string;
  page: string;
  surveyYear: number;
  items: string;
}

export interface CensusCell {
  any: number;
  never: number;
  married: number;
  widowed: number;
  divorced: number;
}

export interface EmployedCell {
  total: number;
  byClass: number[];
  unknown: number;
}

export interface Dataset {
  meta: {
    generatedAt: string;
    ageClasses: AgeClass[];
    incomeClasses: IncomeClass[];
    sexes: Option[];
    maritalStatuses: Option[];
    prefectures: Option[];
  };
  sources: Source[];
  census: Record<string, Record<Sex, Record<string, CensusCell>>>;
  employed: Record<Sex, Record<string, Record<"any" | "never", EmployedCell>>>;
  nonEmployed: Record<Sex, Record<string, Record<"any" | "never", number>>>;
}

export interface Conditions {
  sex: Sex;
  /** 年齢階級のインデックス（meta.ageClasses に対する開始・終了、両端含む） */
  ageFrom: number;
  ageTo: number;
  prefecture: string;
  marital: Marital;
  /** 年収の下限（万円）。0 は条件なし。 */
  incomeMin: number;
}

export interface MethodLabel {
  kind: "measured" | "sharing" | "assumed" | "unavailable";
  text: string;
}

export interface AgeStep {
  ageCode: string;
  ageLabel: string;
  base: number;
  maritalCount: number;
  matched: number;
  matchedUpper: number;
  incomeRate: number;
  incomeRateUpper: number;
}

export interface Estimate {
  conditions: Conditions;
  ageRangeLabel: string;
  prefectureLabel: string;
  base: number;
  maritalCount: number;
  matched: number;
  matchedUpper: number;
  percentage: number;
  percentageUpper: number;
  oneInN: number | null;
  steps: AgeStep[];
  incomeLabel: string;
  maritalApproximated: boolean;
  unavailableReason: string | null;
  methods: MethodLabel[];
}
