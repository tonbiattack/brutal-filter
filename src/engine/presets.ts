import type { Conditions } from "./types";
import { DEFAULT_CONDITIONS } from "./url";

export interface Preset {
  id: string;
  label: string;
  /** 英語UI用のラベル。条件の中身は同じ。 */
  labelEn: string;
  /** ツールチップに出す補足。条件の中身を言葉で説明する。 */
  description: string;
  conditions: Conditions;
}

/**
 * 最初に触る人のための条件例。既定条件（25〜39歳・未婚の男性・年収500万円以上）を
 * 1項目だけ動かし、何が結果を変えるかを体感できるようにする。
 */
export const PRESETS: Preset[] = [
  {
    id: "plain",
    label: "条件なし",
    labelEn: "No extra filters",
    description: "25〜39歳・未婚の男性、年収と身長の条件を外す",
    conditions: { ...DEFAULT_CONDITIONS, incomeMin: 0 },
  },
  {
    id: "income700",
    label: "年収700万円以上",
    labelEn: "Income ¥7M+",
    description: "25〜39歳・未婚の男性、年収700万円以上",
    conditions: { ...DEFAULT_CONDITIONS, incomeMin: 700 },
  },
  {
    id: "height170",
    label: "身長170cm以上",
    labelEn: "Height 170cm+",
    description: "25〜39歳・未婚の男性、年収500万円以上・身長170cm以上",
    conditions: { ...DEFAULT_CONDITIONS, heightMin: 170 },
  },
  {
    id: "capital600",
    label: "首都圏・年収600万円以上",
    labelEn: "Greater Tokyo, income ¥6M+",
    description: "東京都・埼玉県・千葉県・神奈川県の25〜39歳・未婚の男性、年収600万円以上",
    conditions: {
      ...DEFAULT_CONDITIONS,
      prefectures: ["13000", "11000", "12000", "14000"],
      incomeMin: 600,
    },
  },
  {
    id: "female",
    label: "女性・25〜34歳",
    labelEn: "Women aged 25–34",
    description: "25〜34歳・未婚の女性、年収の条件なし",
    conditions: {
      ...DEFAULT_CONDITIONS,
      sex: "female",
      ageFrom: 2,
      ageTo: 3,
      incomeMin: 0,
    },
  },
];
