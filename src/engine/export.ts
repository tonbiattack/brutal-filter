import { breakdownOf, type BreakdownRow } from "./breakdown";
import {
  INCOME_OPTIONS,
  heightRangeLabel,
  incomeRangeLabel,
  prefectureListLabel,
} from "./dataset";
import { computeEstimate, sensitivityByAge, sensitivityByIncome } from "./estimate";
import { formatEstimatedCount, formatJapaneseCount, formatOneInN, formatPercentage } from "./format";
import { impactOfConditions } from "./impact";
import type { Dataset, Estimate } from "./types";
import type { Scenario } from "./url";

export const APP_URL = "https://tonbiattack.github.io/brutal-filter/";

export const ANALYSIS_PROMPT =
  "次の推計結果を読み、どの条件が最も強く効いているか、条件を緩めると何人が増えるかを、統計上の限界（実測・割合の適用・仮定・算出不可）に注意しながら日本語で説明してください。";

export interface ExportPayload {
  schemaVersion: 1;
  generatedAt: string;
  app: { name: string; url: string; note: string };
  prompt: string;
  shareUrl: string | null;
  conditions: {
    sex: string;
    sexLabel: string;
    ages: string;
    prefectures: string[];
    prefectureLabel: string;
    maritals: string[];
    maritalLabel: string;
    incomeMin: number;
    incomeMax: number;
    incomeLabel: string;
    heightMin: number;
    heightMax: number;
    heightLabel: string;
  };
  result: {
    matched: number;
    matchedCorrected: number;
    matchedTheoreticalMax: number;
    base: number;
    maritalCount: number;
    percentage: number;
    percentageCorrected: number;
    percentageTheoreticalMax: number;
    oneInN: number | null;
    complete: boolean;
    unavailable: { base: string | null; income: string | null; height: string | null; total: string | null };
  };
  breakdown: {
    label: string;
    detail: string;
    method: string;
    value: number;
    ratioToPreviousPercent: number;
    available: boolean;
    reason: string | null;
  }[];
  impact: {
    condition: string;
    relaxedTo: string;
    matched: number;
    delta: number;
    multiplier: number | null;
    available: boolean;
    reason: string | null;
  }[];
  comparison: {
    name: string;
    isCurrent: boolean;
    matched: number | null;
    base: number;
    percentage: number | null;
    complete: boolean;
    reason: string | null;
  }[];
  sensitivity: {
    income: { label: string; matched: number; percentage: number; available: boolean }[];
    age: { label: string; matched: number; percentage: number; available: boolean }[];
  };
  rounding: string;
  sources: { name: string; publisher: string; surveyYear: number; page: string; url: string; items: string }[];
  methodNotes: string[];
  caveats: string[];
}

const SEX_LABEL: Record<string, string> = { male: "男性", female: "女性" };
const MARITAL_LABEL: Record<string, string> = {
  any: "こだわらない（総数）",
  never: "未婚",
  married: "有配偶",
  widowed: "死別",
  divorced: "離別",
};

function maritalLabel(maritals: string[]): string {
  if (maritals.includes("any")) return MARITAL_LABEL.any;
  return maritals.map((value) => MARITAL_LABEL[value] ?? value).join("・");
}

export const CAVEATS = [
  "表示する人数は人口の推計であって、出会える人数や結婚できる確率ではありません。",
  "母数・婚姻歴は2020年国勢調査の実測値、所得の割合は2022年就業構造基本調査、身長は2024年国民健康・栄養調査に基づきます。",
  "所得の割合は都道府県・性別・年齢階級・婚姻区分別の実測分布です。婚姻区分は「未婚」と「総数 − うち未婚」のみが公表されています。",
  "身長は平均値と標準偏差から正規分布を仮定した参考値で、年収・婚姻歴との相関は考慮していません。",
  "推計値は100人単位に丸めて表示しています。JSON は丸める前の計算値です。",
  "補正推計・理論上限はモデル内部の仮定に基づく値で、信頼区間ではありません。",
  "条件どうしは独立ではないため、条件を外したときの増加は単純に足せません。",
];

function completeReason(estimate: Estimate): string | null {
  return (
    estimate.unavailableReason ??
    estimate.baseUnavailableReason ??
    estimate.incomeUnavailableReason ??
    estimate.heightUnavailableReason
  );
}

export interface ExportArgs {
  dataset: Dataset;
  estimate: Estimate;
  scenarios: Scenario[];
  shareUrl?: string | null;
  generatedAt?: string;
}

export function buildExportPayload({
  dataset,
  estimate,
  scenarios,
  shareUrl = null,
  generatedAt = new Date().toISOString(),
}: ExportArgs): ExportPayload {
  const { conditions } = estimate;
  const heightMin = conditions.heightMin ?? 0;
  const heightMax = conditions.heightMax ?? 0;
  const breakdown = breakdownOf(estimate);
  const impact = estimate.complete ? impactOfConditions(dataset, conditions) : [];
  const income = sensitivityByIncome(dataset, conditions, INCOME_OPTIONS);
  const age = sensitivityByAge(dataset, conditions);

  return {
    schemaVersion: 1,
    generatedAt,
    app: {
      name: "Brutal Filter",
      url: APP_URL,
      note: "公的統計に基づく人口推計ツールです。このデータは外部AIへ自動送信されません。利用者が内容を確認してコピー・ダウンロードします。",
    },
    prompt: ANALYSIS_PROMPT,
    shareUrl,
    conditions: {
      sex: conditions.sex,
      sexLabel: SEX_LABEL[conditions.sex] ?? conditions.sex,
      ages: estimate.ageRangeLabel,
      prefectures: conditions.prefectures,
      prefectureLabel: prefectureListLabel(conditions.prefectures),
      maritals: conditions.maritals,
      maritalLabel: maritalLabel(conditions.maritals),
      incomeMin: conditions.incomeMin,
      incomeMax: conditions.incomeMax,
      incomeLabel: estimate.incomeLabel,
      heightMin,
      heightMax,
      heightLabel: heightRangeLabel(heightMin, heightMax),
    },
    result: {
      matched: estimate.matched,
      matchedCorrected: estimate.matchedCorrected,
      matchedTheoreticalMax: estimate.matchedTheoreticalMax,
      base: estimate.base,
      maritalCount: estimate.maritalCount,
      percentage: estimate.percentage,
      percentageCorrected: estimate.percentageCorrected,
      percentageTheoreticalMax: estimate.percentageTheoreticalMax,
      oneInN: estimate.oneInN,
      complete: estimate.complete,
      unavailable: {
        base: estimate.baseUnavailableReason,
        income: estimate.incomeUnavailableReason,
        height: estimate.heightUnavailableReason,
        total: completeReason(estimate),
      },
    },
    breakdown: breakdown.map((row: BreakdownRow) => ({
      label: row.label,
      detail: row.detail,
      method: row.method,
      value: row.value,
      ratioToPreviousPercent: row.ratio,
      available: row.available,
      reason: row.reason,
    })),
    impact: impact.map((row) => ({
      condition: row.label,
      relaxedTo: row.relaxedLabel,
      matched: row.available ? row.matched : 0,
      delta: row.available ? row.delta : 0,
      multiplier: row.multiplier,
      available: row.available,
      reason: row.reason,
    })),
    comparison: [
      {
        name: "いまの条件",
        isCurrent: true,
        matched: estimate.complete ? estimate.matched : null,
        base: estimate.base,
        percentage: estimate.complete ? estimate.percentage : null,
        complete: estimate.complete,
        reason: completeReason(estimate),
      },
      ...scenarios.map((scenario) => {
        const result = computeEstimate(dataset, scenario.conditions);
        const reason = completeReason(result);
        return {
          name: scenario.name,
          isCurrent: false,
          matched: result.complete ? result.matched : null,
          base: result.base,
          percentage: result.complete ? result.percentage : null,
          complete: result.complete,
          reason,
        };
      }),
    ],
    sensitivity: {
      income: income.map((row) => ({
        label: incomeRangeLabel(row.min, conditions.incomeMax),
        matched: row.matched,
        percentage: row.percentage,
        available: row.available,
      })),
      age: age.map((row) => ({
        label: row.label,
        matched: row.matched,
        percentage: row.percentage,
        available: row.available,
      })),
    },
    rounding: "推計人数は100人単位に丸めて表示しています。JSON の数値は丸める前の計算値です。",
    sources: dataset.sources.map((source) => ({
      name: source.name,
      publisher: source.publisher,
      surveyYear: source.surveyYear,
      page: source.page,
      url: source.url,
      items: source.items,
    })),
    methodNotes: estimate.methods.map((method) => `[${method.kind}] ${method.text}`),
    caveats: CAVEATS,
  };
}

export function toJson(payload: ExportPayload): string {
  return JSON.stringify(payload, null, 2);
}

function table(headers: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line)].join("\n");
}

function countLabel(value: number, payload: ExportPayload): string {
  if (!payload.result.complete) return "算出不可";
  return payload.conditions.incomeMin > 0 || payload.conditions.heightMin > 0 || payload.conditions.heightMax > 0
    ? `${formatEstimatedCount(value)}人`
    : `${formatJapaneseCount(value)}人`;
}

export function toMarkdown(payload: ExportPayload): string {
  const c = payload.conditions;
  const r = payload.result;
  const lines: string[] = [];

  lines.push("# Brutal Filter — 条件に合う人口の推計");
  lines.push("");
  lines.push(`> ${payload.prompt}`);
  lines.push("");
  lines.push(`- 出力日時: ${payload.generatedAt}`);
  lines.push(`- 共有URL: ${payload.shareUrl ?? "（未取得）"}`);
  lines.push(`- アプリ: ${payload.app.url}`);
  lines.push("");

  lines.push("## 条件");
  lines.push("");
  lines.push(`- 性別: ${c.sexLabel}`);
  lines.push(`- 年齢: ${c.ages}`);
  lines.push(`- 都道府県: ${c.prefectureLabel}`);
  lines.push(`- 婚姻歴: ${c.maritalLabel}`);
  lines.push(`- 年収: ${c.incomeLabel}`);
  lines.push(`- 身長: ${c.heightLabel}`);
  lines.push("");

  lines.push("## 推計結果");
  lines.push("");
  if (r.complete) {
    lines.push(`- 該当人数: ${countLabel(r.matched, payload)}`);
    lines.push(`- 母数: ${formatJapaneseCount(r.base)}人`);
    lines.push(
      `- 母数に占める割合: ${formatPercentage(r.percentage)}（約${formatOneInN(r.oneInN)}）`,
    );
    if (r.matchedCorrected > r.matched) {
      lines.push(`- 補正推計（所得不詳を按分）: ${formatEstimatedCount(r.matchedCorrected)}人`);
    }
    if (r.matchedTheoreticalMax > r.matchedCorrected) {
      lines.push(
        `- 理論上限（所得・婚姻の不詳がすべて条件を満たすと仮定）: ${formatEstimatedCount(r.matchedTheoreticalMax)}人`,
      );
    }
  } else {
    lines.push(`- 算出不可: ${r.unavailable.total ?? "条件の組み合わせを推計できません。"}`);
    if (r.base > 0) lines.push(`- 母数: ${formatJapaneseCount(r.base)}人`);
    if (r.maritalCount > 0) lines.push(`- 婚姻歴の条件後: ${formatJapaneseCount(r.maritalCount)}人`);
  }
  lines.push("");

  lines.push("## 条件ごとの内訳");
  lines.push("");
  lines.push(
    table(
      ["段階", "内容", "人数", "前段階に対する割合", "扱い"],
      payload.breakdown.map((row) => [
        row.label,
        row.detail,
        row.available ? `${formatJapaneseCount(row.value)}人` : "算出不可",
        `${row.ratioToPreviousPercent.toFixed(1)}%`,
        row.method,
      ]),
    ),
  );
  lines.push("");

  if (payload.impact.length > 0) {
    lines.push("## 条件を1つ外すと");
    lines.push("");
    lines.push(
      table(
        ["条件", "外したとき", "人数", "増加", "倍率"],
        payload.impact.map((row) => [
          row.condition,
          row.relaxedTo,
          row.available ? `${formatEstimatedCount(row.matched)}人` : "算出不可",
          row.available ? `+${formatEstimatedCount(row.delta)}人` : "—",
          row.multiplier === null ? "—" : `${row.multiplier.toFixed(1)}倍`,
        ]),
      ),
    );
    lines.push("");
  }

  if (payload.comparison.length > 1) {
    lines.push("## 保存した条件セット");
    lines.push("");
    lines.push(
      table(
        ["条件セット", "人数", "母数", "割合"],
        payload.comparison.map((row) => [
          row.name,
          row.matched === null ? "算出不可" : `${formatEstimatedCount(row.matched)}人`,
          `${formatJapaneseCount(row.base)}人`,
          row.percentage === null ? "—" : formatPercentage(row.percentage),
        ]),
      ),
    );
    lines.push("");
  }

  lines.push("## 感度分析（年収）");
  lines.push("");
  lines.push(
    table(
      ["年収", "人数", "割合"],
      payload.sensitivity.income.map((row) => [
        row.label,
        row.available ? `${formatEstimatedCount(row.matched)}人` : "算出不可",
        row.available ? formatPercentage(row.percentage) : "—",
      ]),
    ),
  );
  lines.push("");
  lines.push("## 感度分析（年齢）");
  lines.push("");
  lines.push(
    table(
      ["年齢範囲", "人数", "割合"],
      payload.sensitivity.age.map((row) => [
        row.label,
        row.available ? `${formatEstimatedCount(row.matched)}人` : "算出不可",
        row.available ? formatPercentage(row.percentage) : "—",
      ]),
    ),
  );
  lines.push("");

  lines.push("## 出典");
  lines.push("");
  for (const source of payload.sources) {
    lines.push(`- ${source.name}（${source.publisher}、${source.surveyYear}年）${source.page}`);
    lines.push(`  ${source.url}`);
  }
  lines.push("");

  lines.push("## 推計方法と注意");
  lines.push("");
  for (const caveat of payload.caveats) lines.push(`- ${caveat}`);
  for (const note of payload.methodNotes) lines.push(`- ${note}`);
  lines.push("");
  lines.push(`丸め: ${payload.rounding}`);
  lines.push("");

  return lines.join("\n");
}

export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
