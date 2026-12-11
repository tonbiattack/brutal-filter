import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type Language = "ja" | "en";
export const LANGUAGES: Language[] = ["ja", "en"];
const STORAGE_KEY = "brutal-filter-lang";

/** 日本語の原文をキーにした英語辞書。訳語は統計用語を統一している。 */
export const EN: Record<string, string> = {
  // 共通
  "人口推計": "Population estimate",
  "婚活シミュレーター": "Marriage simulator",
  "表示モード": "View",
  "ライト": "Light",
  "ダーク": "Dark",
  "ライトテーマに切り替える": "Switch to light theme",
  "ダークテーマに切り替える": "Switch to dark theme",
  "言語を切り替える": "Change language",
  "日本語": "Japanese",
  "英語": "English",
  "条件をリセット": "Reset filters",
  "すぐ試す": "Try one",
  "条件の例": "Example filters",
  "ページ内の目次": "On this page",
  "推計結果": "Estimate",
  "条件をゆるめる": "Relax filters",
  "組み合わせ": "Combinations",
  "この条件を適用する": "Apply this filter",
  "都道府県": "Prefectures",
  "比較": "Compare",
  "書き出し": "Export",
  "推計の方法": "Method",
  "詳しい分析を閉じる": "Close detailed analysis",
  "詳しい分析を表示する": "Show detailed analysis",
  "出典": "Sources",
  "推計の方法と限界": "Method and limitations",

  "実測": "Measured",
  "割合を適用": "Rate applied",
  "仮定（正規分布）": "Assumption (normal)",
  "母数に占める割合": "Share of base",
  "人数の目安": "Roughly",
  "この条件では推計できません。": "No estimate is possible for these filters.",
  "この一文をコピーしてください": "Copy this sentence",
  "一部の条件が算出できないため操作できません": "Unavailable because some filters cannot be estimated",
  "画像を保存": "Save image",
  "一文をコピー": "Copy sentence",
  "有配偶（既婚）": "Married",
  "死別": "Widowed",
  "割合": "Share",
  "母数": "Base",
  "年齢": "Age",
  "都道府県を選ぶ": "Choose prefectures",
  "選択中": "Selected",
  "地方": "Region",
  "すべて選択": "Select all",
  "すべて解除": "Clear all",
  "都道府県を検索": "Search prefectures",
  "該当なし": "No match",
  "全国": "All Japan",  // ヒーロー
  "希望条件に合う人は、日本に何人いるか": "How many people in Japan match your filters?",
  "国勢調査と就業構造基本調査から、条件に当てはまる人の数を推計します。": "We estimate how many people match your filters, using the national census and the employment status survey.",
  "数値は人口の推計であって、出会える人数や結婚できる確率ではありません。": "The figures are population estimates, not the number of people you can meet or your chance of marrying.",

  // フィルタ
  "条件": "Filters",
  "性別": "Sex",
  "相手の性別": "Partner's sex",
  "リセット": "Reset",
  "男性": "Men",
  "女性": "Women",
  
  "年齢（下限）": "Age (from)",
  "年齢（上限）": "Age (to)",
  "婚姻歴": "Marital status",
  "未婚": "Never married",
  "有配偶": "Married",

  "離別": "Divorced",
  "こだわらない": "Any",
  "こだわらない（総数）": "Any (total)",
  "年収": "Income",
  "年収の下限": "Income (min)",
  "年収の上限": "Income (max)",
  "指定なし": "No limit",
  "万円以上": "M yen or more",
  "万円以下": "M yen or less",
  "身長": "Height",
  "身長（下限）": "Height (min)",
  "身長（上限）": "Height (max)",
  "cm以上": "cm or taller",
  "cm未満": "cm or shorter",

  
  
  
  
  
  "件": "items",
  
  "検索": "Search",
  

  // 結果
  "推計": "Estimate",
  "条件に当てはまる人": "People matching the filters",
  "何人に1人": "1 in",
  "人": "people",
  "算出不可": "Not available",
  "該当者なし": "No one matches",
  "補正推計": "Adjusted estimate",
  "理論上限": "Theoretical upper bound",
  "内訳": "Breakdown",
  "条件を1つ外すと": "If you drop one filter",
  "最も効いている条件": "Most influential filter",
  "共有": "Share",
  "URLをコピー": "Copy URL",
  "コピーしました": "Copied",

  "ポスター画像を保存": "Save poster image",
  "詳しく見る": "See details",
  "出会える確率を遊ぶ": "Try the dating-probability game",
  "注意": "Note",

  // ライブバー・履歴
  "いまの条件": "Current filters",
  "前回調査（2015年）との比較": "Compared with the 2015 census",
  "2015年": "2015",
  "2020年": "2020",
  "増減": "Change",
  "年収・身長の条件を外して比較する": "Drop income and height filters to compare",
  "この条件で比較する": "Compare with these filters",

  // 分析
  "条件をゆるめる・逆算する": "Relax filters and work backwards",
  "1段階だけゆるめる": "Relax one filter",
  "変更": "Change",
  "人数": "People",
  "増加": "Increase",
  "倍率": "Ratio",
  "操作": "Action",
  "適用": "Apply",
  "＋保存": "＋Save",
  "目標の人数から逆算する": "Work backwards from a target",
  "目標の人数": "Target number",
  "動かしてよい条件": "Filters you allow to change",
  "条件を探す": "Find filters",
  "変更コストの小さい順に組み合わせる": "Combine with the lowest change cost",
  "コストと人数の両方で見る（Pareto）": "View cost versus people (Pareto)",
  "変更の組み合わせ": "Combination of changes",
  "コスト": "Cost",
  "母数が変わるか": "Base changes",
  "変わる": "Yes",
  "変わらない": "No",
  "この計画を適用する": "Apply this plan",
  "組み合わせで見る": "View as a grid",
  "年収 × 身長": "Income × height",
  "年収 × 年齢": "Income × age",
  "身長 × 年齢": "Height × age",
  "都道府県で見る": "View by prefecture",
  "人数順": "By people",
  "割合順": "By share",
  "地図": "Map",
  "件を表示": "shown",
  "保存した条件と比べる": "Compare with saved filters",
  "比較に追加": "Add to comparison",
  "比較から削除": "Remove from comparison",
  "AI 分析用データ": "Data for AI analysis",
  "Markdown をコピー": "Copy Markdown",
  "JSON をコピー": "Copy JSON",
  "Markdown をダウンロード": "Download Markdown",
  "JSON をダウンロード": "Download JSON",
  "感度分析": "Sensitivity",
  "書き出しの内容": "What is exported",
  "説明": "Description",

  // フッター
  "本アプリは公的統計を基にした推計ツールです。特定の個人・属性を評価するものではなく、結婚や交際を保証するものでもありません。": "This app is an estimation tool based on official statistics. It does not evaluate individuals or groups, and it does not guarantee marriage or dating.",
  "特集: 条件別の推計を読む": "Guides: estimates by filter",
  "娯楽版: 出会える確率を試算する": "For fun: estimate your dating probability",
  "他のアプリを見る": "See other apps",
  "他のアプリを見る（新しいタブで開きます）": "See other apps (opens in a new tab)",
  "データ生成": "Data generated",
  "出会いの確率": "Dating probability",
  "この条件で、出会える確率を遊ぶ（Play版）": "Play the dating-probability game with these filters (Play version)",
  "分母は同じ推計、確率は仮定からの計算です。": "The base is the same estimate; the probability comes from assumptions.",
  "身長条件はPlay版では扱いません。": "The Play version ignores the height filter.",
  "このURLには比較条件が": "This URL contains ",
  "件含まれています。": " saved scenarios.",
  "比較表を見る": "Open the comparison table",
  "組み合わせ・都道府県ランキング・条件セットの比較・書き出しは、必要なときに開けます。": "Combination grids, prefecture rankings, saved-filter comparison and export are available when you need them.",
  "まずは条件と推計結果、条件をゆるめたときの変化から見てください。": "Start with the filters, the estimate, and how it changes when you relax a filter.",

  // Play
  "このページは日本語のみです。": "This page is available in Japanese only.",
};

export const PREFECTURES_EN: Record<string, string> = {
  "00000": "All Japan",
  "01000": "Hokkaido",
  "02000": "Aomori",
  "03000": "Iwate",
  "04000": "Miyagi",
  "05000": "Akita",
  "06000": "Yamagata",
  "07000": "Fukushima",
  "08000": "Ibaraki",
  "09000": "Tochigi",
  "10000": "Gunma",
  "11000": "Saitama",
  "12000": "Chiba",
  "13000": "Tokyo",
  "14000": "Kanagawa",
  "15000": "Niigata",
  "16000": "Toyama",
  "17000": "Ishikawa",
  "18000": "Fukui",
  "19000": "Yamanashi",
  "20000": "Nagano",
  "21000": "Gifu",
  "22000": "Shizuoka",
  "23000": "Aichi",
  "24000": "Mie",
  "25000": "Shiga",
  "26000": "Kyoto",
  "27000": "Osaka",
  "28000": "Hyogo",
  "29000": "Nara",
  "30000": "Wakayama",
  "31000": "Tottori",
  "32000": "Shimane",
  "33000": "Okayama",
  "34000": "Hiroshima",
  "35000": "Yamaguchi",
  "36000": "Tokushima",
  "37000": "Kagawa",
  "38000": "Ehime",
  "39000": "Kochi",
  "40000": "Fukuoka",
  "41000": "Saga",
  "42000": "Nagasaki",
  "43000": "Kumamoto",
  "44000": "Oita",
  "45000": "Miyazaki",
  "46000": "Kagoshima",
  "47000": "Okinawa",
};

export interface I18n {
  lang: Language;
  setLang: (lang: Language) => void;
  tr: (ja: string) => string;
  fmtInt: (value: number) => string;
  fmtCount: (value: number) => string;
  age: (index: number) => string;
  incomeRange: (min: number, max: number) => string;
  heightRange: (min: number, max: number) => string;
  pref: (code: string) => string;
  marital: (value: string) => string;
}

const fallback: I18n = {
  lang: "ja",
  setLang: () => undefined,
  tr: (ja) => ja,
  fmtInt: (value) => Math.round(value).toLocaleString("ja-JP"),
  fmtCount: (value) => `${Math.round(value).toLocaleString("ja-JP")}人`,
  age: (index) => String(index),
  incomeRange: (min) => String(min),
  heightRange: (min) => String(min),
  pref: (code) => code,
  marital: (value) => value,
};

const I18nContext = createContext<I18n>(fallback);

export function LanguageProvider({ children, initial }: { children: ReactNode; initial: Language }) {
  const [lang, setLangState] = useState<Language>(initial);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 保存できない環境では URL だけに残す
    }
  }, []);

  const value = useMemo<I18n>(() => {
    const tr = (ja: string) => (lang === "en" ? (EN[ja] ?? ja) : ja);
    const fmtInt = (value: number) =>
      lang === "en" ? Math.round(value).toLocaleString("en-US") : Math.round(value).toLocaleString("ja-JP");
    return {
      lang,
      setLang,
      tr,
      fmtInt,
      fmtCount: (value: number) => (lang === "en" ? `${fmtInt(value)} people` : `${fmtInt(value)}人`),
      age: (index: number) => {
        if (lang !== "en") return String(index);
        const label = ["15–19", "20–24", "25–29", "30–34", "35–39", "40–44", "45–49", "50–54", "55–59", "60–64", "65–69", "70–74", "75–79", "80–84", "85+"][index];
        return label ?? String(index);
      },
      incomeRange: (min: number, max: number) => {
        if (lang !== "en") return String(min);
        const part = (value: number) => `${value / 100}M`;
        if (min > 0 && max > 0) return `¥${part(min)}–${part(max)}`;
        if (min > 0) return `¥${part(min)}+`;
        if (max > 0) return `up to ¥${part(max)}`;
        return "Any";
      },
      heightRange: (min: number, max: number) => {
        if (lang !== "en") return String(min);
        if (min > 0 && max > 0) return `${min}–${max}cm`;
        if (min > 0) return `${min}cm+`;
        if (max > 0) return `under ${max}cm`;
        return "Any";
      },
      pref: (code: string) => (lang === "en" ? (PREFECTURES_EN[code] ?? code) : code),
      marital: (value: string) =>
        lang === "en"
          ? ({ any: "Any", never: "Never married", married: "Married", widowed: "Widowed", divorced: "Divorced" }[value] ?? value)
          : value,
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}

export function readLanguage(search: string): Language {
  const fromUrl = new URLSearchParams(search).get("lang");
  if (fromUrl === "en" || fromUrl === "ja") return fromUrl;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "ja") return stored;
  } catch {
    // 使えない環境では日本語
  }
  return "ja";
}
