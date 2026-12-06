/** 婚活シミュレーターで参考情報として示す公的統計。値そのものはアプリ内で再計算しない。 */
export interface ReferenceItem {
  id: string;
  title: string;
  status: "unavailable";
  detail: string;
  source: string;
  url: string;
}

export const REFERENCE_ITEMS: ReferenceItem[] = [
  {
    id: "first-marriage-rate",
    title: "年齢別初婚率",
    status: "unavailable",
    detail:
      "本アプリでは未取得です。初婚率は「初婚件数 ÷ 未婚人口」で計算される率で、個人が結婚する確率ではありません。母集団の定義（未婚人口の出典・年次）が異なるため、本アプリの推計値と直接掛け合わせることはしていません。",
    source: "厚生労働省 人口動態統計（婚姻）",
    url: "https://www.e-stat.go.jp/stat-search/files?page=1&toukei=00450011&tstat=000001028897",
  },
  {
    id: "age-difference",
    title: "夫婦の年齢差",
    status: "unavailable",
    detail:
      "本アプリでは未取得です。「初婚夫妻の年齢差別にみた婚姻件数」は公表されていますが、年齢差の分布を希望条件の該当人口に掛けると、条件間の相関を仮定することになります。参考として原表を確認してください。",
    source: "厚生労働省 人口動態統計 婚姻上巻",
    url: "https://www.e-stat.go.jp/stat-search/files?page=1&toukei=00450011&tstat=000001028897",
  },
  {
    id: "dating-status",
    title: "独身者の交際状況・結婚意思",
    status: "unavailable",
    detail:
      "本アプリでは未取得です。出生動向基本調査は18〜34歳の未婚者を対象とした全国調査で、所得や都道府県とのクロス集計が公表されていません。「未婚＝交際相手なし」とみなすことはできないため、条件としては使いません。",
    source: "国立社会保障・人口問題研究所 出生動向基本調査",
    url: "https://www.ipss.go.jp/syoushika/basic/index.asp",
  },
  {
    id: "partner-preferences",
    title: "結婚相手に求める条件",
    status: "unavailable",
    detail:
      "本アプリでは未取得です。出生動向基本調査には独身者の配偶者選択に関する希望が集計されていますが、本アプリの条件別人口と対応する形では公表されていません。",
    source: "国立社会保障・人口問題研究所 出生動向基本調査",
    url: "https://www.ipss.go.jp/syoushika/basic/index.asp",
  },
];
