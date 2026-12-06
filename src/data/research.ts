import type { Sex } from "../engine/types";

/**
 * 研究に基づく参考値。
 *
 * ここに置くのは、公表資料からそのまま転記でき、出典・対象・年次を特定できる値だけです。
 * 係数だけが公表されていて基準ハザードや共分散が無い研究は、絶対確率の計算に使わず
 * docs/research.md に「不採用」として理由を残しています。
 */

export interface FirstMarriageRate {
  /** 年齢階級の下限（歳）。 */
  from: number;
  /** 年齢階級の上限（歳）。70 は「70歳以上」を表す。 */
  to: number;
  /** 未婚者に対する年間初婚率（人口千対）。 */
  perThousand: number;
}

export interface FirstMarriageTable {
  sex: Sex;
  year: number;
  unit: string;
  rates: FirstMarriageRate[];
}

/**
 * 国立社会保障・人口問題研究所「人口統計資料集（2025年版）」表6-9
 * 「性，年齢（5歳階級）別未婚者に対する初婚率：1930～2020年」の2020年値。
 * 分母は未婚人口、分子は初婚数。人口千対。
 */
export const FIRST_MARRIAGE_2020: Record<Sex, FirstMarriageTable> = {
  male: {
    sex: "male",
    year: 2020,
    unit: "未婚人口千対",
    rates: [
      { from: 15, to: 19, perThousand: 1.01 },
      { from: 20, to: 24, perThousand: 13.94 },
      { from: 25, to: 29, perThousand: 49.3 },
      { from: 30, to: 34, perThousand: 43.95 },
      { from: 35, to: 39, perThousand: 27.19 },
      { from: 40, to: 44, perThousand: 13.29 },
      { from: 45, to: 49, perThousand: 5.68 },
      { from: 50, to: 54, perThousand: 2.43 },
      { from: 55, to: 59, perThousand: 1.3 },
      { from: 60, to: 64, perThousand: 0.87 },
      { from: 65, to: 69, perThousand: 0.45 },
      { from: 70, to: 120, perThousand: 0.27 },
    ],
  },
  female: {
    sex: "female",
    year: 2020,
    unit: "未婚人口千対",
    rates: [
      { from: 15, to: 19, perThousand: 1.9 },
      { from: 20, to: 24, perThousand: 20.67 },
      { from: 25, to: 29, perThousand: 69.34 },
      { from: 30, to: 34, perThousand: 56.78 },
      { from: 35, to: 39, perThousand: 33.45 },
      { from: 40, to: 44, perThousand: 13.3 },
      { from: 45, to: 49, perThousand: 4.55 },
      { from: 50, to: 54, perThousand: 1.95 },
      { from: 55, to: 59, perThousand: 1.04 },
      { from: 60, to: 64, perThousand: 0.66 },
      { from: 65, to: 69, perThousand: 0.34 },
      { from: 70, to: 120, perThousand: 0.14 },
    ],
  },
};

export interface MutualMatchingStudy {
  title: string;
  authors: string[];
  outlet: string;
  year: number;
  doi: string;
  url: string;
  surveyYear: number;
  population: string;
  sample: string;
  conditions: string[];
  /** 結婚市場全体の成立率（公表値）。 */
  establishmentRate: number;
  /** どちらかに希望があるのに成立していない割合（公表値）。 */
  mismatchRate: number;
  /** 希望率（公表値）。 */
  hopeRate: { male: number; female: number };
  note: string;
}

export const MUTUAL_MATCHING_STUDY: MutualMatchingStudy = {
  title: "現実的な配偶者の決定要因～結婚候補者の存在確率に関する定量的評価～",
  authors: ["鈴木 亘", "八代 尚宏"],
  outlet: "内閣府経済社会総合研究所『経済分析』第211号",
  year: 2025,
  doi: "10.60294/keizaibunseki.211_03",
  url: "https://www.esri.cao.go.jp/jp/esri/archive/bun/bun211/bun211c.pdf",
  surveyYear: 2024,
  population: "25～49歳の独身者（2024年3月実施の内閣府アンケート）",
  sample: "男性 5,103人 / 女性 4,897人",
  conditions: ["年齢", "年収", "雇用形態", "学歴", "身長", "体型"],
  establishmentRate: 0.038,
  mismatchRate: 0.42,
  hopeRate: { male: 0.325, female: 0.133 },
  note: "調査データ自体を疑似的な結婚市場とみなした集計で、実際の結婚の成立数を数えたものではありません。独身者全員が婚活しているわけでもありません。個人の結婚確率や、特定の相手との成立確率ではありません。",
};

export interface ResearchSource {
  id: string;
  title: string;
  authors: string;
  outlet: string;
  year: number;
  url: string;
  doi?: string;
  design: string;
  usedFor: string;
  status: "採用" | "参考" | "不採用";
  reason: string;
}

export const RESEARCH_SOURCES: ResearchSource[] = [
  {
    id: "ipss-table6-9",
    title: "人口統計資料集（2025年版）表6-9 性，年齢（5歳階級）別未婚者に対する初婚率",
    authors: "国立社会保障・人口問題研究所",
    outlet: "人口統計資料集",
    year: 2025,
    url: "https://www.ipss.go.jp/syoushika/tohkei/Popular/P_Detail2025.asp?fname=T06-09.htm",
    design: "人口動態統計と国勢調査による期間指標（2020年）",
    usedFor: "初婚への移行の参考値（1・3・5年）",
    status: "採用",
    reason: "分母（未婚人口）と分子（初婚数）が明確で、年齢階級別の率がそのまま公表されている。期間指標であり個人の確率ではない点を明記して使う。",
  },
  {
    id: "esri-211-03",
    title: "現実的な配偶者の決定要因～結婚候補者の存在確率に関する定量的評価～",
    authors: "鈴木 亘、八代 尚宏",
    outlet: "経済分析 第211号",
    year: 2025,
    url: "https://www.esri.cao.go.jp/jp/esri/archive/bun/bun211/bun211c.pdf",
    doi: "10.60294/keizaibunseki.211_03",
    design: "2024年アンケート（独身者1万人）を疑似的な結婚市場とみなしたマッチング集計",
    usedFor: "相互マッチングの公表値（成立率・ミスマッチ率・希望率）",
    status: "参考",
    reason: "集計値は引用できるが、個人別の希望率・人気率・成立率を再計算するための同時分布は公開されていない。本アプリでは公表値の引用と、自分の希望条件に対する希望率の推計にとどめる。",
  },
  {
    id: "esri-211-04",
    title: "独身者への結婚支援策に関するコンジョイント分析",
    authors: "畑中 宏仁、本橋 直樹、中澤 信吾、鈴木 亘",
    outlet: "経済分析 第211号",
    year: 2025,
    url: "https://www.esri.cao.go.jp/jp/esri/archive/bun/bun211/bun211d.pdf",
    doi: "10.60294/keizaibunseki.211_04",
    design: "コンジョイント分析（仮想シナリオへの選好）",
    usedFor: "—",
    status: "不採用",
    reason: "選好の平均的な効果を推定したもので、個人の初婚ハザードや基準ハザードは公表されていない。絶対確率には使わない。",
  },
  {
    id: "esri-211-09",
    title: "将来の所得や雇用の不確実性が結婚の意思決定に与える影響",
    authors: "本橋 直樹、鈴木 亘",
    outlet: "経済分析 第211号",
    year: 2025,
    url: "https://www.esri.cao.go.jp/jp/esri/archive/bun/bun211/bun211i.pdf",
    doi: "10.60294/keizaibunseki.211_09",
    design: "アンケート個票による回帰（結婚意欲・消極的未婚）",
    usedFor: "—",
    status: "不採用",
    reason: "係数は報告されているが、基準ハザード・共分散・再現用データが公開されておらず、絶対確率を再現できない。相関の方向の参考にとどめる。",
  },
  {
    id: "mhlw-21c",
    title: "21世紀成年者縦断調査",
    authors: "厚生労働省",
    outlet: "厚生労働省 縦断調査",
    year: 2024,
    url: "https://www.mhlw.go.jp/toukei/list/21-01.html",
    design: "同一対象を追跡するパネル調査（公表は集計表）",
    usedFor: "—",
    status: "不採用",
    reason: "個票は利用申請が必要で、公表資料には再現可能なハザード係数・基準ハザードが無い。無断取得はせず、公開資料の範囲では絶対確率を出せないと判断した。",
  },
  {
    id: "ipss-fertility-2021",
    title: "第16回出生動向基本調査（2021年）",
    authors: "国立社会保障・人口問題研究所",
    outlet: "出生動向基本調査",
    year: 2022,
    url: "https://www.ipss.go.jp/ps-doukou/j/doukou16/doukou16_J.asp",
    design: "全国の18～34歳独身者を対象とした横断調査",
    usedFor: "独身者の交際状況・結婚意思の参考",
    status: "参考",
    reason: "対象が18～34歳・全国に限られ、年収や都道府県との同時分布が公表されていない。条件別の推計には使わず、参考情報としてのみ扱う。",
  },
];
