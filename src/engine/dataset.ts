import raw from "../data/dataset.json";
import type { Dataset } from "./types";

export const dataset = raw as unknown as Dataset;

export const ageClasses = dataset.meta.ageClasses;
export const incomeClasses = dataset.meta.incomeClasses;
export const prefectures = dataset.meta.prefectures;
export const maritalStatuses = dataset.meta.maritalStatuses;

/** 年収の下限候補（万円）。UI のセレクトと感度分析で共通に使う。 */
export const INCOME_OPTIONS = [0, 200, 300, 400, 500, 600, 700, 800, 1000] as const;

export function ageLabel(index: number): string {
  return ageClasses[index]?.label ?? "";
}

export function incomeOptionLabel(min: number): string {
  return min === 0 ? "指定しない" : `${min}万円以上`;
}

export function prefectureLabel(code: string): string {
  return prefectures.find((p) => p.code === code)?.label ?? code;
}
