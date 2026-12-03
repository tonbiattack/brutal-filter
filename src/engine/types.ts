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

/** 原表で 0 と「不明」を区別するためのフラグ。 */
export interface CellFlags {
  missing: number;
  suppressed: number;
  unknown: number;
}

export interface EmployedCell {
  total: number;
  byClass: number[];
  unknown: number;
  flags: CellFlags;
}

export interface NonEmployedCell {
  count: number;
  flags: CellFlags;
}

export interface Dataset {
  meta: {
    generatedAt: string;
    ageClasses: AgeClass[];
    estatAgeClasses: Option[];
    incomeClasses: IncomeClass[];
    sexes: Option[];
    maritalStatuses: Option[];
    prefectures: Option[];
    /** 性別 × 年齢階級別の身長の平均・標準偏差（2024年 国民健康・栄養調査） */
    height: Record<Sex, Record<string, HeightStat>>;
  };
  sources: Source[];
  census: Record<string, Record<Sex, Record<string, CensusCell>>>;
  income: Record<string, Record<Sex, Record<string, Record<"any" | "never", EmployedCell>>>>;
  nonEmployed: Record<string, Record<Sex, Record<string, Record<"any" | "never", NonEmployedCell>>>>;
}

export interface Conditions {
  sex: Sex;
  /** 年齢階級のインデックス（meta.ageClasses に対する開始・終了、両端含む） */
  ageFrom: number;
  ageTo: number;
  /** 都道府県コードの配列。["00000"] は全国。 */
  prefectures: string[];
  /** 婚姻歴の配列。["any"] は婚姻歴を問わない。 */
  maritals: Marital[];
  /** 年収の下限（万円）。0 は下限なし。 */
  incomeMin: number;
  /** 年収の上限（万円）。0 は上限なし。上限は未満（その階級を含まない）。 */
  incomeMax: number;
  /** 身長の下限（cm）。0 または未指定は下限なし。仮定シナリオとしてのみ使う。 */
  heightMin?: number;
  /** 身長の上限（cm・未満）。0 または未指定は上限なし。 */
  heightMax?: number;
}

export interface HeightStat {
  mean: number;
  sd: number;
  n: number;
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
  /** 不詳・無業を「条件を満たさない」とした下限 */
  matched: number;
  /** 不詳を既知の分布と同じ割合とみなした補正推計 */
  matchedCorrected: number;
  /** 不詳者全員が条件を満たすとした理論上限 */
  matchedTheoreticalMax: number;
  incomeRate: number;
  incomeRateCorrected: number;
  incomeRateTheoreticalMax: number;
  /** 身長条件を満たす割合（正規分布を仮定した参考値。指定なしなら 1） */
  heightRate: number;
  /** この年齢階級の身長の平均・標準偏差が使えたか */
  heightAvailable: boolean;
  /** 身長推計ができない理由 */
  heightUnavailableReason: string | null;
  /** この年齢階級の所得分布が使えたか（false のとき matched 系は 0） */
  incomeAvailable: boolean;
  /** 所得推計ができない理由 */
  incomeUnavailableReason: string | null;
}

export interface Estimate {
  conditions: Conditions;
  ageRangeLabel: string;
  prefectureLabel: string;
  base: number;
  maritalCount: number;
  /** 不詳・無業を条件未達とした下限 */
  matched: number;
  /** 不詳を同率で按分した補正推計 */
  matchedCorrected: number;
  /** 不詳者全員が条件を満たすとした理論上限 */
  matchedTheoreticalMax: number;
  percentage: number;
  percentageCorrected: number;
  percentageTheoreticalMax: number;
  oneInN: number | null;
  steps: AgeStep[];
  incomeLabel: string;
  maritalApproximated: boolean;
  /** false のとき、所得条件は適用されていない */
  incomeApplied: boolean;
  /** true のとき、身長条件を正規分布の仮定で適用している */
  heightApplied: boolean;
  /** 母数・婚姻歴そのものが取れない場合の理由 */
  unavailableReason: string | null;
  /** 一部の年齢階級で所得分布が使えず、年収の推計を完結できない */
  incomeUnavailable: boolean;
  /** 所得推計が完結できない理由（最初の該当年齢） */
  incomeUnavailableReason: string | null;
  /** 一部の地域・年齢で国勢調査の値が欠け、母数を確定できない */
  baseUnavailable: boolean;
  /** 母数を確定できない理由（最初の該当セル） */
  baseUnavailableReason: string | null;
  /** 一部の年齢階級で身長の平均・標準偏差が使えず、身長の推計を完結できない */
  heightUnavailable: boolean;
  /** 身長推計が完結できない理由（最初の該当年齢） */
  heightUnavailableReason: string | null;
  /** 完結した推計か（画面・共有画像で数字を出してよいか） */
  complete: boolean;
  methods: MethodLabel[];
}
