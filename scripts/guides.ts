import { dataset, ageClasses, prefectureLabel } from "../src/engine/dataset";
import { computeEstimate } from "../src/engine/estimate";
import {
  formatEstimatedCount,
  formatOneInN,
  formatPercentage,
} from "../src/engine/format";
import type { Conditions, Marital, Sex } from "../src/engine/types";

export const SITE = "https://tonbiattack.github.io/brutal-filter";
export const UPDATED = "2026-12-10";

const SEX_LABEL: Record<Sex, string> = { male: "男性", female: "女性" };
const MARITAL_LABEL: Record<Marital, string> = {
  any: "婚姻歴を問わない",
  never: "未婚",
  married: "有配偶",
  widowed: "死別",
  divorced: "離別",
};

interface Guide {
  slug: string;
  /** <title> に使う。地名・年齢・条件が先頭に来るようにする。 */
  title: string;
  description: string;
  h1: string;
  lead: string[];
  sections: Section[];
  cta: { label: string; conditions: Conditions };
  related: string[];
  sources: string[];
}

interface Section {
  heading: string;
  body?: string[];
  table?: { caption?: string; head: string[]; rows: string[][] };
  note?: string;
}

function conditions(partial: Partial<Conditions>): Conditions {
  return {
    sex: "male",
    ageFrom: 0,
    ageTo: 0,
    prefectures: ["00000"],
    maritals: ["never"],
    incomeMin: 0,
    incomeMax: 0,
    heightMin: 0,
    heightMax: 0,
    ...partial,
  };
}

function indexOf(code: string): number {
  const index = ageClasses.findIndex((age) => age.code === code);
  if (index < 0) throw new Error(`unknown age class: ${code}`);
  return index;
}

function count(value: number): string {
  return `${formatEstimatedCount(value)}人`;
}

function queryOf(c: Conditions): string {
  const params = new URLSearchParams();
  params.set("s", c.sex);
  params.set("a", `${c.ageFrom}-${c.ageTo}`);
  params.set("p", c.prefectures.join("."));
  params.set("m", c.maritals.join("."));
  params.set("i", String(c.incomeMin));
  if (c.heightMin && c.heightMin > 0) params.set("h", String(c.heightMin));
  return params.toString();
}

function estimateOf(c: Conditions) {
  return computeEstimate(dataset, c);
}

/** 年収の下限を変えたときの人数（推計）。 */
function incomeRow(c: Conditions, min: number): string[] {
  const estimate = estimateOf({ ...c, incomeMin: min });
  return [
    min === 0 ? "下限なし" : `年収${min}万円以上`,
    count(estimate.matchedCorrected),
    formatPercentage(estimate.percentageCorrected),
    formatOneInN(estimate.oneInN),
  ];
}

function buildGuides(): Guide[] {
  const tokyo = prefectureLabel("13000");
  const age30s = conditions({ ageFrom: indexOf("30_34"), ageTo: indexOf("35_39"), prefectures: ["13000"] });
  const male30s = estimateOf({ ...age30s, sex: "male" });
  const female30s = estimateOf({ ...age30s, sex: "female" });

  const female500 = conditions({
    sex: "female",
    ageFrom: indexOf("25_29"),
    ageTo: indexOf("30_34"),
    incomeMin: 500,
  });
  const female500Estimate = estimateOf(female500);

  const tokyoMale600 = conditions({
    sex: "male",
    ageFrom: indexOf("30_34"),
    ageTo: indexOf("35_39"),
    prefectures: ["13000"],
    incomeMin: 600,
  });
  const tokyoMale600Estimate = estimateOf(tokyoMale600);

  const male20s = conditions({
    sex: "male",
    ageFrom: indexOf("20_24"),
    ageTo: indexOf("25_29"),
    heightMin: 170,
  });
  const male20sEstimate = estimateOf(male20s);
  const height20 = dataset.meta.height.male["20_24"];

  const female40s = conditions({
    sex: "female",
    ageFrom: indexOf("40_44"),
    ageTo: indexOf("45_49"),
  });

  const maritalRows = (["never", "divorced", "widowed"] as Marital[]).map((marital) => {
    const estimate = estimateOf({ ...female40s, maritals: [marital] });
    return [
      MARITAL_LABEL[marital],
      count(estimate.matchedCorrected),
      formatPercentage(estimate.percentageCorrected),
      formatOneInN(estimate.oneInN),
    ];
  });

  return [
    {
      slug: "tokyo-30s-single",
      title: `${tokyo}の30代・未婚は何人か｜男女別・年収別の推計`,
      description: `${tokyo}の30代（30〜39歳）で未婚の人は、男性${count(male30s.matchedCorrected)}・女性${count(female30s.matchedCorrected)}（推計）。年収で絞った人数と、推計の限界を公的統計から示します。`,
      h1: `${tokyo}の30代・未婚は、男性${count(male30s.matchedCorrected)}・女性${count(female30s.matchedCorrected)}`,
      lead: [
        `${tokyo}の30代（30〜39歳）で、これまで一度も結婚したことがない人（未婚）の数を、公的統計から推計しました。年齢と配偶関係の人口は国勢調査2020、年収の分布は就業構造基本調査2022によります。`,
        "人口そのものは国勢調査の実測値です。年収で絞り込む部分だけが、年収の分布を当てはめた推計になります。",
      ],
      sections: [
        {
          heading: "30代・未婚の人口",
          table: {
            caption: `${tokyo}・30〜39歳・未婚`,
            head: ["性別", "推計", "30代人口に占める割合", "人数の目安"],
            rows: [
              ["男性", count(male30s.matchedCorrected), formatPercentage(male30s.percentageCorrected), formatOneInN(male30s.oneInN)],
              ["女性", count(female30s.matchedCorrected), formatPercentage(female30s.percentageCorrected), formatOneInN(female30s.oneInN)],
            ],
          },
          note: "「30代人口に占める割合」の分母は、同じ性別・年齢の人口（未婚・有配偶・死別・離別・不詳の合計）です。",
        },
        {
          heading: "年収で絞ると",
          body: [
            "年収の条件を足すと、人数はさらに減ります。年収は「有業者＋無業者」を分母にした割合で、無業者と所得不詳は条件を満たさないものとして下限側に数えています。",
          ],
          table: {
            caption: `${tokyo}・30〜39歳・未婚・男性`,
            head: ["年収の下限", "推計", "同年代の男性人口に占める割合", "人数の目安"],
            rows: [0, 300, 500, 600, 700, 1000].map((min) => incomeRow({ ...age30s, sex: "male" }, min)),
          },
          note: "年収の階級は「500〜600万円」のように幅があるため、「500万円以上」は500万円台を含みます。割合の分母は、年収を問わない同年代の男性人口です。",
        },
        {
          heading: "この数字の読み方",
          body: [
            "未婚は「これまで一度も結婚していない」人の定義で、離別・死別は含みません。",
            "都道府県は現在の居住地です。進学・就職で移動した人は、移動先の都道府県に数えられます。",
            "年収の推計は、年齢階級ごとの分布を当てはめたものです。同じ年齢でも学歴や雇用形態で分布は異なるため、実際の人数はずれることがあります。",
          ],
        },
      ],
      cta: { label: `${tokyo}の30代・未婚の条件で本編を開く`, conditions: { ...age30s, sex: "male" } },
      related: ["female-500man", "male-600man-tokyo", "height-170"],
      sources: [
        "国勢調査2020（総務省統計局）第5表 男女・配偶関係別人口",
        "就業構造基本調査2022（総務省統計局）第118表 年収階級別有業者数",
      ],
    },
    {
      slug: "female-500man",
      title: "25〜34歳・未婚女性で年収500万円以上は何人か｜全国推計",
      description: `全国の25〜34歳・未婚女性で年収500万円以上は約${count(female500Estimate.matchedCorrected)}（推計）。年齢別の内訳と、有業者・無業者を分母にした割合の読み方を示します。`,
      h1: `全国の25〜34歳・未婚女性で年収500万円以上は、約${count(female500Estimate.matchedCorrected)}`,
      lead: [
        "全国の25〜34歳で未婚の女性のうち、年収が500万円以上の人を推計しました。年収の分布は就業構造基本調査2022の年齢階級別・年収階級別の有業者数によります。",
        "年収条件は「有業者＋無業者」を分母にした割合で計算しています。働いていない人と所得不詳の人を除いた割合ではないため、有業者だけを見た数字より低くなります。",
      ],
      sections: [
        {
          heading: "年齢別の内訳",
          table: {
            caption: "全国・未婚女性・年収500万円以上",
            head: ["年齢", "推計", "同年代の女性人口に占める割合", "人数の目安"],
            rows: [["25〜29歳", "25_29"], ["30〜34歳", "30_34"]].map(([, code]) => {
              const c = conditions({ sex: "female", ageFrom: indexOf(code), ageTo: indexOf(code), incomeMin: 500 });
              const estimate = estimateOf(c);
              return [
                ageClasses[indexOf(code)].label,
                count(estimate.matchedCorrected),
                formatPercentage(estimate.percentageCorrected),
                formatOneInN(estimate.oneInN),
              ];
            }),
          },
        },
        {
          heading: "年収の下限を変えると",
          table: {
            caption: "全国・25〜34歳・未婚女性",
            head: ["年収の下限", "推計", "同年代の女性人口に占める割合", "人数の目安"],
            rows: [0, 300, 400, 500, 600, 700, 1000].map((min) => incomeRow(female500, min)),
          },
        },
        {
          heading: "この数字の読み方",
          body: [
            "「年収500万円以上」は、就業構造基本調査の階級では500〜600万円から上を指します。",
            "表の「同年代の女性人口に占める割合」は、年収を問わない同年代の女性人口を分母にしています。未婚女性だけを分母にした割合ではありません。",
            "所得不詳は、既知の分布と同じ割合で按分した補正推計です。下限（不詳を未達とする）と上限（不詳者全員が該当）は本編で確認できます。",
            "年収は本人の所得で、世帯収入ではありません。",
          ],
        },
      ],
      cta: { label: "この条件で本編を開く", conditions: female500 },
      related: ["tokyo-30s-single", "male-600man-tokyo", "marital-status"],
      sources: [
        "国勢調査2020（総務省統計局）第5表 男女・配偶関係別人口",
        "就業構造基本調査2022（総務省統計局）第118表 年収階級別有業者数",
      ],
    },
    {
      slug: "male-600man-tokyo",
      title: `${tokyo}の30代・未婚男性で年収600万円以上は何人か`,
      description: `${tokyo}の30代・未婚男性で年収600万円以上は約${count(tokyoMale600Estimate.matchedCorrected)}（推計）。年収階級ごとの人数と、他都道府県と比べるときの注意点を示します。`,
      h1: `${tokyo}の30代・未婚男性で年収600万円以上は、約${count(tokyoMale600Estimate.matchedCorrected)}`,
      lead: [
        `${tokyo}の30〜39歳で未婚の男性のうち、年収600万円以上の人を推計しました。年収の分布は就業構造基本調査2022の都道府県別・年齢階級別の有業者数によります。`,
        "同じ「年収600万円以上」でも、東京都の所得分布は全国と異なります。都道府県を変えたときに人数がどう変わるかは、本編で同じ条件のまま比較できます。",
      ],
      sections: [
        {
          heading: "30代の内訳",
          table: {
            caption: `${tokyo}・未婚男性・年収600万円以上`,
            head: ["年齢", "推計", "同年代の男性人口に占める割合", "人数の目安"],
            rows: [["30〜34歳", "30_34"], ["35〜39歳", "35_39"]].map(([, code]) => {
              const c = conditions({
                sex: "male",
                ageFrom: indexOf(code),
                ageTo: indexOf(code),
                prefectures: ["13000"],
                incomeMin: 600,
              });
              const estimate = estimateOf(c);
              return [
                ageClasses[indexOf(code)].label,
                count(estimate.matchedCorrected),
                formatPercentage(estimate.percentageCorrected),
                formatOneInN(estimate.oneInN),
              ];
            }),
          },
        },
        {
          heading: "年収の下限を変えると",
          table: {
            caption: `${tokyo}・30〜39歳・未婚男性`,
            head: ["年収の下限", "推計", "同年代の男性人口に占める割合", "人数の目安"],
            rows: [0, 300, 500, 600, 700, 800, 1000].map((min) => incomeRow({ ...tokyoMale600, incomeMin: min }, min)),
          },
        },
        {
          heading: "この数字の読み方",
          body: [
            "東京都の推計は、東京都の年齢別人口に東京都の年収分布を当てはめたものです。全国の分布を当てはめた数字ではありません。",
            "表の「同年代の男性人口に占める割合」は、年収を問わない同年代の男性人口を分母にしています。未婚男性だけを分母にした割合ではありません。",
            "未婚男性の人口は国勢調査2020、年収の分布は就業構造基本調査2022で、調査年が異なります。",
            "所得不詳は補正して按分しています。下限・上限は本編の結果に表示されます。",
          ],
        },
      ],
      cta: { label: "この条件で本編を開く", conditions: tokyoMale600 },
      related: ["tokyo-30s-single", "female-500man", "height-170"],
      sources: [
        "国勢調査2020（総務省統計局）第5表 男女・配偶関係別人口",
        "就業構造基本調査2022（総務省統計局）第118表 年収階級別有業者数",
      ],
    },
    {
      slug: "height-170",
      title: "20代・未婚男性で身長170cm以上は何人か｜正規分布による参考推計",
      description: `全国の20〜29歳・未婚男性で身長170cm以上は約${count(male20sEstimate.matchedCorrected)}（推計）。身長の分布を正規分布と仮定した参考値で、実測の分布ではありません。`,
      h1: `20代・未婚男性で身長170cm以上は、約${count(male20sEstimate.matchedCorrected)}`,
      lead: [
        "全国の20〜29歳で未婚の男性のうち、身長が170cm以上の人を推計しました。身長の平均と標準偏差は、国民健康・栄養調査2024の性別・年齢階級別の値を使っています。",
        `20〜24歳男性の平均は${height20.mean.toFixed(1)}cm、標準偏差は${height20.sd.toFixed(1)}cmです。身長の分布を正規分布と仮定して、条件に入る割合を計算しています。`,
        "身長は統計の実測値ではなく、平均と標準偏差からの近似です。本編でも「仮定シナリオ」として扱っています。",
      ],
      sections: [
        {
          heading: "年齢・身長の下限別",
          table: {
            caption: "全国・未婚男性",
            head: ["年齢", "身長の下限", "推計", "同年代の男性人口に占める割合"],
            rows: [
              ["20〜24歳", "170cm", "20_24", 170],
              ["20〜24歳", "175cm", "20_24", 175],
              ["25〜29歳", "170cm", "25_29", 170],
              ["25〜29歳", "175cm", "25_29", 175],
            ].map(([label, height, code, min]) => {
              const c = conditions({
                sex: "male",
                ageFrom: indexOf(String(code)),
                ageTo: indexOf(String(code)),
                heightMin: Number(min),
              });
              const estimate = estimateOf(c);
              return [
                String(label),
                String(height),
                count(estimate.matchedCorrected),
                formatPercentage(estimate.percentageCorrected),
              ];
            }),
          },
        },
        {
          heading: "この数字の読み方",
          body: [
            "身長の平均・標準偏差は、20〜24歳と25〜29歳でほとんど変わりません。それでも年齢が上がると人数が減るのは、未婚の割合が下がるためです。",
            "正規分布は裾を過大評価することがあります。極端に高い身長の条件では、実際の人数が推計より少ない可能性があります。",
            "身長と年収を同時に指定すると、本編は両者が独立と仮定して掛け合わせます。実際には相関があるため、この仮定は結果に影響します。",
          ],
        },
      ],
      cta: { label: "この条件で本編を開く", conditions: male20s },
      related: ["tokyo-30s-single", "male-600man-tokyo", "female-500man"],
      sources: [
        "国勢調査2020（総務省統計局）第5表 男女・配偶関係別人口",
        "国民健康・栄養調査2024（厚生労働省）性別・年齢階級別の身長",
      ],
    },
    {
      slug: "marital-status",
      title: "40代女性の未婚・離別・死別はそれぞれ何人か｜全国推計",
      description: `全国の40〜49歳女性の未婚・離別・死別の人数を推計。婚姻歴で人数は大きく変わり、離別・死別の年収分布は公表されていないため近似している点も示します。`,
      h1: `40代女性の未婚・離別・死別は、それぞれ何人か`,
      lead: [
        "全国の40〜49歳女性について、婚姻歴ごとの人数を推計しました。人口は国勢調査2020の配偶関係別人口です。",
        "婚姻歴を「未婚」から「離別」「死別」に変えると、人数は大きく変わります。年収条件を付ける場合は、婚姻歴ごとの年収分布が必要になりますが、公表されているのは「未婚」と「未婚以外」の2区分だけです。",
      ],
      sections: [
        {
          heading: "婚姻歴別の人数",
          table: {
            caption: "全国・40〜49歳女性",
            head: ["婚姻歴", "推計", "同年代女性に占める割合", "人数の目安"],
            rows: maritalRows,
          },
          note: "「未婚」は一度も結婚していない人。「離別」「死別」は、それぞれ離婚・死別を経験した人です。",
        },
        {
          heading: "この数字の読み方",
          body: [
            "年収条件を付けない場合、人数は国勢調査の配偶関係別人口にほぼ対応します。",
            "年収条件を付けると、離別・死別は「未婚」の年収分布で近似されます。これは本編でも同じで、結果に「近似」と表示されます。",
            "婚姻歴を問わない場合（総数）は、未婚・有配偶・死別・離別・不詳の合計です。",
          ],
        },
      ],
      cta: { label: "この条件で本編を開く", conditions: { ...female40s, maritals: ["never"] } },
      related: ["female-500man", "tokyo-30s-single", "male-600man-tokyo"],
      sources: [
        "国勢調査2020（総務省統計局）第5表 男女・配偶関係別人口",
        "就業構造基本調査2022（総務省統計局）第118表 年収階級別有業者数",
      ],
    },
  ];
}

const STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: #f7f4ec; color: #1d1c1a; font-family: "Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif; line-height: 1.85; }
a { color: #a33a2c; text-underline-offset: .18em; }
.wrap { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem; }
header.site { border-bottom: 2px solid #1d1c1a; }
header.site .wrap { display: flex; align-items: baseline; justify-content: space-between; padding-top: 1rem; padding-bottom: .75rem; }
.wordmark { font-weight: 600; letter-spacing: .08em; font-size: .95rem; }
.wordmark a { color: inherit; text-decoration: none; }
nav.crumbs { font-size: .8rem; color: #6b665c; }
nav.crumbs a { color: inherit; }
main { padding: 2.5rem 0 3rem; }
h1 { font-size: clamp(1.6rem, 4.2vw, 2.1rem); line-height: 1.45; font-weight: 600; margin: 0 0 1rem; }
.kicker { font-size: .72rem; letter-spacing: .22em; color: #a33a2c; margin: 0 0 .6rem; }
.lead { font-size: 1.02rem; color: #3a372f; }
.lead p { margin: 0 0 .9rem; }
h2 { font-size: 1.15rem; margin: 2.2rem 0 .8rem; padding-top: 1.2rem; border-top: 1px solid #d9d2c3; }
table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: .92rem; }
caption { text-align: left; font-size: .8rem; color: #6b665c; padding-bottom: .4rem; }
th, td { text-align: left; padding: .5rem .4rem; border-bottom: 1px solid #e2dbcd; vertical-align: top; }
.table-scroll { overflow-x: auto; }
td.num, th.num { white-space: nowrap; }
@media (max-width: 560px) {
  thead { display: none; }
  caption { display: block; width: 100%; }
  table, tbody, tr, td { display: block; width: 100%; }
  tr { border-bottom: 1px solid #d9d2c3; padding: .7rem 0; }
  td { border: 0; padding: .1rem 0; display: flex; justify-content: space-between; gap: 1rem; white-space: normal; }
  td.num::before { content: attr(data-label); color: #6b665c; font-size: .78rem; }
  td.rowhead { font-weight: 600; font-size: 1rem; padding-bottom: .3rem; }
  td.rowhead::before { content: none; }
}

th { font-weight: 600; font-size: .82rem; color: #5c574d; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
p.note, p.small { font-size: .82rem; color: #6b665c; }
.cta { margin: 2.4rem 0 1rem; padding: 1.1rem 1.2rem; border: 1px solid #1d1c1a; background: #fffdf7; }
.cta a.button { display: inline-block; background: #1d1c1a; color: #f7f4ec; text-decoration: none; padding: .55rem 1rem; font-size: .9rem; }
.cta p { margin: .5rem 0 0; font-size: .8rem; color: #6b665c; }
ul.related { padding-left: 1.1rem; font-size: .92rem; }
footer.site { border-top: 1px solid #d9d2c3; padding: 1.5rem 0 2.5rem; font-size: .78rem; color: #6b665c; }
footer.site p { margin: .3rem 0; }
`;

function tighten(text: string): string {
  // 数字と「万」の間で改行されないようにする（見出しの不自然な折り返しを防ぐ）
  return text.replace(/万/g, "\u2060万\u2060").replace(/\u2060\u2060/g, "\u2060");
}

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTable(table: Section["table"]): string {
  if (!table) return "";
  const head = table.head
    .map((cell, index) => `<th${index === 0 ? "" : ' class="num"'}>${esc(cell)}</th>`)
    .join("");
  const rows = table.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, index) =>
            index === 0
              ? `<td class="rowhead">${esc(cell)}</td>`
              : `<td class="num" data-label="${esc(table.head[index] ?? "")}">${esc(cell)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  return `<div class="table-scroll"><table>${table.caption ? `<caption>${esc(table.caption)}</caption>` : ""}<thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderSection(section: Section): string {
  const body = (section.body ?? []).map((p) => `<p>${esc(p)}</p>`).join("");
  const note = section.note ? `<p class="note">${esc(section.note)}</p>` : "";
  return `<section><h2>${esc(section.heading)}</h2>${body}${renderTable(section.table)}${note}</section>`;
}

export interface GuidePage {
  slug: string;
  title: string;
  description: string;
  html: string;
}

function renderGuide(guide: Guide, all: Guide[]): GuidePage {
  const canonical = `${SITE}/guides/${guide.slug}/`;
  const related = guide.related
    .map((slug) => all.find((candidate) => candidate.slug === slug))
    .filter((candidate): candidate is Guide => Boolean(candidate))
    .map((candidate) => `<li><a href="../${candidate.slug}/">${esc(candidate.title)}</a></li>`)
    .join("");
  const sources = guide.sources.map((source) => `<li>${esc(source)}</li>`).join("");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.h1,
    description: guide.description,
    dateModified: UPDATED,
    inLanguage: "ja",
    mainEntityOfPage: canonical,
    author: { "@type": "Organization", name: "Brutal Filter" },
    publisher: { "@type": "Organization", name: "Brutal Filter" },
  };

  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(guide.title)}</title>
<meta name="description" content="${esc(guide.description)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Brutal Filter">
<meta property="og:title" content="${esc(guide.title)}">
<meta property="og:description" content="${esc(guide.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230b0c0d'/%3E%3Crect x='5' y='6' width='22' height='3' fill='%23ee5c4e'/%3E%3Ctext x='16' y='25' font-family='Georgia,serif' font-size='16' fill='%23f2f0ea' text-anchor='middle'%3EB%3C/text%3E%3C/svg%3E">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;500;600&display=swap">
<style>${STYLE}</style>
</head>
<body>
<header class="site"><div class="wrap">
<span class="wordmark"><a href="../../">BRUTAL FILTER</a></span>
<nav class="crumbs"><a href="../">特集一覧</a>　<a href="../../">本編</a></nav>
</div></header>
<main class="wrap">
<p class="kicker">統計特集</p>
<h1>${esc(tighten(guide.h1))}</h1>
<div class="lead">${guide.lead.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
${guide.sections.map(renderSection).join("\n")}
<div class="cta">
<a class="button" href="../../?${queryOf(guide.cta.conditions).replace(/&/g, "&amp;")}">${esc(guide.cta.label)} →</a>
<p>本編では、都道府県・年齢・年収・身長・婚姻歴を自由に変えて推計できます。数字の下限・上限・不確実性も表示されます。</p>
</div>
<section><h2>関連する特集</h2><ul class="related">${related}<li><a href="../../">本編（条件を自由に変える）</a></li></ul></section>
<section><h2>出典</h2><ul class="related">${sources}</ul>
<p class="small">本ページの推計は、公的統計の公表値に分布の仮定を当てはめたものです。実測の人数ではありません。調査年は出典ごとに異なります。詳しい計算方法と限界は<a href="../../">本編</a>の「推計の方法と限界」を参照してください。</p>
</section>
</main>
<footer class="site"><div class="wrap">
<p>Brutal Filter — 公的統計から、条件に合う人の数を推計するツール。</p>
<p>最終更新: ${UPDATED} ・ MIT License</p>
</div></footer>
</body>
</html>`;

  return { slug: guide.slug, title: guide.title, description: guide.description, html };
}

function renderIndex(pages: GuidePage[]): string {
  const items = pages
    .map(
      (page) =>
        `<li><a href="./${page.slug}/"><strong>${esc(page.title)}</strong></a><p>${esc(page.description)}</p></li>`,
    )
    .join("");
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>特集｜Brutal Filter</title>
<meta name="description" content="年収・年齢・地域・身長などの条件別に、当てはまる人の数を公的統計から推計した特集一覧です。">
<link rel="canonical" href="${SITE}/guides/">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;500;600&display=swap">
<style>${STYLE}
ul.guides { list-style: none; padding: 0; }
ul.guides li { border-bottom: 1px solid #e2dbcd; padding: 1rem 0; }
ul.guides p { margin: .3rem 0 0; font-size: .88rem; color: #4a463c; }
</style>
</head>
<body>
<header class="site"><div class="wrap"><span class="wordmark"><a href="../">BRUTAL FILTER</a></span><nav class="crumbs"><a href="../">本編</a></nav></div></header>
<main class="wrap">
<h1>特集</h1>
<div class="lead"><p>条件を絞ったときに、当てはまる人が日本に何人いるかを推計したページです。人口は国勢調査2020、年収は就業構造基本調査2022、身長は国民健康・栄養調査2024によります。</p><p>どのページも、数字の出し方と限界を本文に書いています。条件を自由に変えたいときは<a href="../">本編</a>を使ってください。</p></div>
<ul class="guides">${items}</ul>
</main>
<footer class="site"><div class="wrap"><p>最終更新: ${UPDATED}</p></div></footer>
</body>
</html>`;
}

function sitemap(pages: GuidePage[]): string {
  const urls = [`${SITE}/`, `${SITE}/guides/`, ...pages.map((page) => `${SITE}/guides/${page.slug}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc><lastmod>${UPDATED}</lastmod></url>`).join("\n")}
</urlset>
`;
}

export interface GuideBundle {
  pages: GuidePage[];
  index: { path: string; html: string };
  sitemap: string;
}

export function renderGuides(): GuideBundle {
  const guides = buildGuides();
  const pages = guides.map((guide) => renderGuide(guide, guides));
  return {
    pages,
    index: { path: "guides/index.html", html: renderIndex(pages) },
    sitemap: sitemap(pages),
  };
}
