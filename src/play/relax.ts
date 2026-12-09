import type { Conditions } from "../engine/types";

/** 条件を1段階だけゆるめた候補。仮定はそのまま、条件だけを動かす。 */
export interface RelaxOption {
  id: "income" | "height" | "age" | "prefecture";
  label: string;
  detail: string;
  conditions: Conditions;
}

const LAST_AGE_INDEX = 12; // 75〜79歳

export function relaxOptions(conditions: Conditions): RelaxOption[] {
  const options: RelaxOption[] = [];

  const incomeMin = conditions.incomeMin ?? 0;
  if (incomeMin > 0) {
    const next = Math.max(0, incomeMin - 100);
    options.push({
      id: "income",
      label: `年収を${next === 0 ? "指定なし" : `${next}万円以上`}にする`,
      detail: `年収${incomeMin}万円 → ${next === 0 ? "指定なし" : `${next}万円`}`,
      conditions: { ...conditions, incomeMin: next },
    });
  }

  const heightMin = conditions.heightMin ?? 0;
  if (heightMin > 0) {
    const next = Math.max(0, heightMin - 5);
    options.push({
      id: "height",
      label: `身長を${next === 0 ? "指定なし" : `${next}cm以上`}にする`,
      detail: `${heightMin}cm → ${next === 0 ? "指定なし" : `${next}cm`}`,
      conditions: { ...conditions, heightMin: next },
    });
  }

  if (conditions.ageTo < LAST_AGE_INDEX) {
    options.push({
      id: "age",
      label: "年齢の上限を5歳あげる",
      detail: "5歳ぶん広げる",
      conditions: { ...conditions, ageTo: conditions.ageTo + 1 },
    });
  }

  const hasRegionFilter = conditions.prefectures.some((code) => code !== "00000");
  if (hasRegionFilter) {
    options.push({
      id: "prefecture",
      label: "地域を全国に広げる",
      detail: "都道府県の指定を外す",
      conditions: { ...conditions, prefectures: [] },
    });
  }

  return options;
}

/** 出会い方のシナリオ。数字はすべて仮定で、実測ではない。 */
export interface Scenario {
  id: "natural" | "app" | "agency";
  label: string;
  meetPerYear: number;
  acceptRate: number;
  note: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "natural",
    label: "自然な出会い",
    meetPerYear: 20,
    acceptRate: 0.15,
    note: "学校・仕事・趣味など。紹介の手間はかからないが、数は多くない。",
  },
  {
    id: "app",
    label: "婚活アプリ",
    meetPerYear: 60,
    acceptRate: 0.2,
    note: "出会いの数は増えるが、相互選択の割合は変わらないと仮定。",
  },
  {
    id: "agency",
    label: "結婚相談所",
    meetPerYear: 12,
    acceptRate: 0.5,
    note: "紹介の数は少ないが、成立率は高いと仮定。",
  },
];


