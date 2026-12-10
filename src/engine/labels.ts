/**
 * エンジンが日本語で組み立てる動的な文言（緩和候補のラベル、計画の手順など）を
 * 英語モード用に置き換える。原文は日本語キーなので、辞書に無いものはそのまま返す。
 */
import { PREFECTURES_EN } from "../i18n";

const PREFECTURE_NAMES = Object.entries(PREFECTURES_EN)
  .filter(([code]) => code !== "00000")
  .sort((a, b) => b[1].length - a[1].length);

const NOTE_EN: Record<string, string> = {
  "動かしてよい条件を1つ以上選んでください。": "Choose at least one filter to change.",
  "目標の人数を1人以上で指定してください。": "Enter a target of at least 1 person.",
  "いまの条件で目標に届いています。": "Your current filters already reach the target.",
  "いまの条件では推計できません。条件を変えてください。":
    "The current filters cannot be estimated. Change a filter and try again.",
  "これ以上ゆるめても目標に届きませんでした。":
    "Relaxing further does not reach the target.",
  "これ以上ゆるめても人数は増えませんでした。":
    "Relaxing further does not increase the count.",
  "変更する条件が少ない順に並べています。条件どうしは独立ではなく、変更の大きさも軸ごとに違うため、候補どうしの優劣を示すものではありません。":
    "Sorted by the number of changed filters. Filters are not independent and each change differs in size, so this is not a ranking of the options.",
  "探索した範囲に、欠損なく推計できる条件がありませんでした。":
    "No filter set in the searched range could be estimated without missing data.",
  "この範囲の緩和では目標人数に届きませんでした。到達できた最大の条件を表示しています。":
    "Relaxing within this range did not reach the target. Showing the largest reachable set.",
};

const PHRASES: Array<[RegExp, string]> = [
  [/^年収の下限を下げる$/, "Lower the income floor"],
  [/^年収の上限を上げる$/, "Raise the income ceiling"],
  [/^身長の下限を下げる$/, "Lower the height floor"],
  [/^身長の上限を上げる$/, "Raise the height ceiling"],
  [/^年齢の下限を下げる$/, "Lower the age floor"],
  [/^年齢の上限を上げる$/, "Raise the age cap"],
  [/^婚姻歴を広げる$/, "Broaden marital status"],
  [/^地域を全国に広げる$/, "Widen to all Japan"],
  [/^年齢の上限を(.+?)から(.+?)へ$/, "Raise the age cap: $1 → $2"],
  [/^年齢の下限を(.+?)から(.+?)へ$/, "Lower the age floor: $1 → $2"],
  [/^身長の下限を外す$/, "Remove the height floor"],
  [/^身長の上限を外す$/, "Remove the height ceiling"],
  [/^身長の下限を(\d+)cmから(\d+)cmへ$/, "Height floor: $1cm → $2cm"],
  [/^身長の上限を(\d+)cmから(\d+)cmへ$/, "Height ceiling: $1cm → $2cm"],
  [/^婚姻歴に(.+)を加える$/, "Also include $1"],
  [/^(.+)を条件から外す$/, "Remove $1"],
  [/^都道府県を全国に広げる$/, "Widen to all Japan"],
  [/^年収(\d+)万円以上 → 指定なし$/, "Income ¥$1M+ → any"],
  [/^年収(\d+)万円以下 → (\d+)万円以下$/, "Income up to ¥$1M → up to ¥$2M"],
  [/^年収(\d+)万円以上 → (\d+)万円以上$/, "Income ¥$1M+ → ¥$2M+"],
  [/^身長(\d+)cm以上 → 指定なし$/, "Height $1cm+ → any"],
  [/^身長(\d+)cm以下 → (\d+)cm以下$/, "Height up to $1cm → up to $2cm"],
  [/^身長(\d+)cm以上 → (\d+)cm以上$/, "Height $1cm+ → $2cm+"],
  [/^こだわらない（総数）にする$/, "Set to any (total)"],
  [/^(.+) → 全国$/, "$1 → All Japan"],
  [/^(.+)ほか → 全国$/, "$1 and others → All Japan"],
];

const SEX_EN: Record<string, string> = {
  男性: "men",
  女性: "women",
  総数: "any",
};
const MARITAL_EN: Record<string, string> = {
  未婚: "never married",
  既婚: "married",
  有配偶: "married",
  死別: "widowed",
  離別: "divorced",
  "こだわらない（総数）": "any marital status",
};

export function translateEngineLabel(text: string): string {
  const note = NOTE_EN[text];
  if (note) return note;

  let out = text;
  for (const [ja, en] of PREFECTURE_NAMES) {
    out = out.split(ja).join(en);
  }
  out = out.replace(/全国/g, "All Japan");

  for (const [pattern, replacement] of PHRASES) {
    if (pattern.test(out)) {
      out = out.replace(pattern, replacement);
    }
  }

  out = out
    .replace(/（総数）/g, " (total)")
    .replace(/指定なし/g, "any")
    .replace(/万円以上/g, "M+")
    .replace(/万円以下/g, "M or less")
    .replace(/万円/g, "M")
    .replace(/cm以上/g, "cm+")
    .replace(/cm以下/g, "cm or less")
    .replace(/歳/g, " yrs")
    .replace(/〜/g, "–")
    .replace(/にする$/g, "")
    .replace(/^年収/g, "Income ¥")
    .replace(/^身長/g, "Height ")
    .replace(/^年齢/g, "Age");

  for (const [ja, en] of Object.entries(MARITAL_EN)) {
    out = out.split(ja).join(en);
  }
  for (const [ja, en] of Object.entries(SEX_EN)) {
    out = out.split(ja).join(en);
  }

  return out;
}
