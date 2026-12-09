import raw from "../data/dataset.json";
import type { Dataset } from "./types";

export const dataset = raw as unknown as Dataset;

export const ageClasses = dataset.meta.ageClasses;
export const incomeClasses = dataset.meta.incomeClasses;
export const prefectures = dataset.meta.prefectures;
export const maritalStatuses = dataset.meta.maritalStatuses;

/** 年収の下限候補（万円）。UI のセレクトと感度分析で共通に使う。 */
export const INCOME_OPTIONS = [0, 200, 300, 400, 500, 600, 700, 800, 1000] as const;
/** 年収の上限候補（万円）。0 は上限なし。 */
export const INCOME_MAX_OPTIONS = [0, 300, 400, 500, 600, 700, 800, 1000, 1500] as const;
/** 身長の下限候補（cm）。0 は指定なし。仮定シナリオとしてのみ使う。 */
export const HEIGHT_OPTIONS = [0, 150, 155, 160, 165, 170, 175, 180, 185] as const;
export const HEIGHT_MAX_OPTIONS = HEIGHT_OPTIONS;

export function heightOptionLabel(min: number): string {
  return min === 0 ? "指定なし" : `${min}cm以上`;
}

/** 「170cm以上180cm未満」のような範囲表記。 */
export function heightRangeLabel(min: number, max: number): string {
  const low = min > 0 ? `${min}cm以上` : "";
  const high = max > 0 ? `${max}cm未満` : "";
  if (low && high) return `${low}${high}`;
  return low || high || "身長の指定なし";
}

/** 身長の上限の選択肢。0 は上限なし。 */
export function heightMaxOptionLabel(max: number): string {
  return max === 0 ? "上限なし" : `${max}cm未満`;
}

export function ageLabel(index: number): string {
  return ageClasses[index]?.label ?? "";
}

export function incomeOptionLabel(min: number): string {
  return min === 0 ? "下限なし" : `${min}万円以上`;
}

export function incomeMaxLabel(max: number): string {
  return max === 0 ? "上限なし" : `${max}万円未満`;
}

export function prefectureLabel(code: string): string {
  return prefectures.find((p) => p.code === code)?.label ?? code;
}

export const NATIONAL_CODE = "00000";

/** 地方ブロック。都道府県の一括選択に使う。 */
export const REGIONS: { label: string; codes: string[] }[] = [
  { label: "北海道・東北", codes: ["01000", "02000", "03000", "04000", "05000", "06000", "07000"] },
  { label: "関東", codes: ["08000", "09000", "10000", "11000", "12000", "13000", "14000"] },
  { label: "中部", codes: ["15000", "16000", "17000", "18000", "19000", "20000", "21000", "22000", "23000"] },
  { label: "近畿", codes: ["24000", "25000", "26000", "27000", "28000", "29000", "30000"] },
  { label: "中国", codes: ["31000", "32000", "33000", "34000", "35000"] },
  { label: "四国", codes: ["36000", "37000", "38000", "39000"] },
  { label: "九州・沖縄", codes: ["40000", "41000", "42000", "43000", "44000", "45000", "46000", "47000"] },
];

export function isNational(codes: string[]): boolean {
  return codes.length === 1 && codes[0] === NATIONAL_CODE;
}

/** 画面の一文に使う都道府県の呼び方。比較の前提を確認できるよう、少人数なら全件列挙する。 */
export function prefectureListLabel(codes: string[]): string {
  if (isNational(codes)) return "全国";
  if (codes.length === 0) return "都道府県を選択";
  if (codes.length === 1) return prefectureLabel(codes[0]);
  if (codes.length <= 3) return codes.map(prefectureLabel).join("・");
  const region = REGIONS.find(
    (r) => r.codes.length === codes.length && r.codes.every((c) => codes.includes(c)),
  );
  if (region) return `${region.label}（${codes.length}都道府県）`;
  if (codes.length <= 8) return codes.map(prefectureLabel).join("・");
  return `${prefectureLabel(codes[0])}ほか${codes.length - 1}都道府県`;
}

export function incomeRangeLabel(min: number, max: number): string {
  if (min > 0 && max > 0) return `${min}万円以上${max}万円未満`;
  if (min > 0) return `${min}万円以上`;
  if (max > 0) return `${max}万円未満`;
  return "所得の指定なし";
}
