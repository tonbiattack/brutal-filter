import { heightRangeLabel, incomeRangeLabel } from "./dataset";
import {
  formatEstimatedCount,
  formatJapaneseCount,
  formatOneInN,
  formatPercentage,
} from "./format";
import type { Estimate, Marital } from "./types";

export type PosterTheme = "dark" | "light";

const PALETTE = {
  dark: {
    bg: "#0b0c0d",
    text: "#f2f0ea",
    sub: "#9aa0a6",
    rule: "#2a2d31",
    accent: "#ee5c4e",
    track: "#22262a",
  },
  light: {
    bg: "#f7f4ec",
    text: "#17140f",
    sub: "#6a6358",
    rule: "#d8cfbd",
    accent: "#a92f26",
    track: "#e6ddcb",
  },
} as const;

const SERIF = "'Noto Serif JP', 'Yu Mincho', 'Hiragino Mincho ProN', serif";
const SANS =
  "system-ui, -apple-system, 'Segoe UI', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif";

const MARITAL_WORD: Record<Marital, string> = {
  any: "",
  never: "未婚",
  married: "既婚",
  widowed: "死別",
  divorced: "離別",
};

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('600 76px "Noto Serif JP"'),
      document.fonts.load('500 34px "Noto Serif JP"'),
      document.fonts.ready,
    ]);
  } catch {
    // フォントが読めない環境では代替フォントで描く
  }
}

/**
 * SNS 共有用の PNG を生成してダウンロードする。
 * 外部ライブラリを使わず Canvas に直接描く（依存を増やさないため）。
 */
export async function downloadPoster(estimate: Estimate, theme: PosterTheme): Promise<void> {
  // 算出不可の推計を「0人」や部分集計として画像化しない。
  if (estimate.unavailableReason || !estimate.complete) return;
  await ensureFonts();

  const palette = PALETTE[theme];
  const width = 1200;
  const height = 630;
  const margin = 64;
  const contentWidth = width - margin * 2;

  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(2, 2);

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // 名乗りと罫線
  ctx.fillStyle = palette.sub;
  ctx.font = `500 12px ${SANS}`;
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "4px";
  }
  ctx.fillText("BRUTAL FILTER", margin, 62);
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
  }
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, 84.5);
  ctx.lineTo(width - margin, 84.5);
  ctx.stroke();

  const { conditions } = estimate;
  const sexWord = conditions.sex === "male" ? "男性" : "女性";
  const maritalWord = conditions.maritals.includes("any")
    ? ""
    : conditions.maritals.map((marital) => MARITAL_WORD[marital]).join("・");
  const subject =
    `${estimate.prefectureLabel}の${estimate.ageRangeLabel}` +
    (maritalWord ? `・${maritalWord}` : "") +
    `の${sexWord}`;
  const claimLineOne = `${subject}で、`;
  const claimParts: string[] = [];
  if (conditions.incomeMin > 0 || conditions.incomeMax > 0) {
    claimParts.push(`年収${incomeRangeLabel(conditions.incomeMin, conditions.incomeMax)}`);
  }
  if (estimate.heightApplied) {
    claimParts.push(
      `身長${heightRangeLabel(conditions.heightMin ?? 0, conditions.heightMax ?? 0)}`,
    );
  }
  const claimLineTwo =
    claimParts.length > 0 ? `${claimParts.join("・")}に当てはまる人は` : "当てはまる人は";

  ctx.fillStyle = palette.text;
  ctx.font = `500 34px ${SERIF}`;
  ctx.fillText(claimLineOne, margin, 150);
  ctx.fillText(claimLineTwo, margin, 200);

  // 数字は一文の続きとして置く（大きな数字＋小さな見出しの型にはしない）
  const figureY = 312;
  const number = estimate.incomeApplied || estimate.heightApplied
    ? formatEstimatedCount(estimate.matched)
    : formatJapaneseCount(estimate.matched);
  ctx.font = `600 76px ${SERIF}`;
  ctx.fillStyle = palette.accent;
  ctx.fillText(number, margin, figureY);
  const numberWidth = ctx.measureText(number).width;
  ctx.font = `500 30px ${SERIF}`;
  ctx.fillStyle = palette.sub;
  ctx.fillText("人。", margin + numberWidth + 4, figureY);

  ctx.font = `400 20px ${SANS}`;
  ctx.fillStyle = palette.sub;
  ctx.fillText(
    `母数 ${formatJapaneseCount(estimate.base)}人の${formatPercentage(estimate.percentage)}` +
      `（${formatOneInN(estimate.oneInN)}）`,
    margin,
    figureY + 44,
  );

  // 内訳の目盛り
  ctx.strokeStyle = palette.rule;
  ctx.beginPath();
  ctx.moveTo(margin, 408.5);
  ctx.lineTo(width - margin, 408.5);
  ctx.stroke();

  const stats = [
    { label: "母数", value: formatJapaneseCount(estimate.base) },
    { label: "婚姻歴の条件後", value: formatJapaneseCount(estimate.maritalCount) },
    {
      label: estimate.heightApplied
        ? estimate.incomeApplied
          ? "年収・身長の条件後"
          : "身長の条件後"
        : estimate.incomeApplied
          ? `年収${estimate.incomeLabel}の条件後`
          : "年収の指定なし",
      value: estimate.incomeApplied
        ? formatEstimatedCount(estimate.matched)
        : formatJapaneseCount(estimate.matched),
    },
  ];
  const columnWidth = contentWidth / 3;
  stats.forEach((stat, index) => {
    const x = margin + columnWidth * index;
    ctx.fillStyle = palette.sub;
    ctx.font = `400 12px ${SANS}`;
    ctx.fillText(stat.label, x, 440);
    ctx.fillStyle = palette.text;
    ctx.font = `500 26px ${SERIF}`;
    ctx.fillText(`${stat.value}人`, x, 474);
  });

  // 母数に対する割合の帯
  const trackY = 512;
  ctx.fillStyle = palette.track;
  ctx.fillRect(margin, trackY, contentWidth, 3);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(
    margin,
    trackY,
    Math.max(contentWidth * Math.min(estimate.percentage, 100) * 0.01, 3),
    3,
  );
  ctx.fillStyle = palette.sub;
  ctx.font = `400 12px ${SANS}`;
  ctx.fillText(`母数に占める割合 ${formatPercentage(estimate.percentage)}`, margin, trackY + 24);
  ctx.textAlign = "right";
  ctx.fillText(formatJapaneseCount(estimate.base) + "人", width - margin, trackY + 24);
  ctx.textAlign = "left";

  // 出典
  ctx.strokeStyle = palette.rule;
  ctx.beginPath();
  ctx.moveTo(margin, 566.5);
  ctx.lineTo(width - margin, 566.5);
  ctx.stroke();

  ctx.fillStyle = palette.sub;
  ctx.font = `400 13px ${SANS}`;
  ctx.fillText(
    "出典：令和2年国勢調査 第5表／令和4年就業構造基本調査 第23表・第1-3表（e-Stat）",
    margin,
    592,
  );
  ctx.fillText(
    "推計値（100人単位に丸め）です。実際に出会える人数や、結婚できる確率ではありません。",
    margin,
    612,
  );

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `brutal-filter-${Date.now()}.png`;
    link.click();
    URL.revokeObjectURL(url);
  }, "image/png");
}
