import { formatApprox, formatCount, formatOneInN, formatPercentage } from "./format";
import type { Estimate } from "./types";

export type PosterTheme = "dark" | "light";

const PALETTE = {
  dark: {
    bg: "#101215",
    panel: "#191d23",
    text: "#f4f5f7",
    sub: "#a6adba",
    accent: "#ff5a5f",
    bar: "#2b313a",
  },
  light: {
    bg: "#fbfbfc",
    panel: "#ffffff",
    text: "#15181d",
    sub: "#5c6572",
    accent: "#e02b35",
    bar: "#e8eaee",
  },
} as const;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * SNS 共有用の PNG を生成してダウンロードする。
 * 外部ライブラリを使わず Canvas に直接描く（依存を増やさないため）。
 */
export function downloadPoster(estimate: Estimate, theme: PosterTheme): void {
  if (estimate.unavailableReason) return;
  const palette = PALETTE[theme];
  const width = 1200;
  const height = 630;
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(2, 2);

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = palette.accent;
  ctx.font = "700 18px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("BRUTAL FILTER", 64, 72);

  ctx.fillStyle = palette.sub;
  ctx.font = "400 16px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("公的統計から、希望条件に当てはまる人の数を推計", 64, 100);

  ctx.fillStyle = palette.text;
  ctx.font = "400 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const conditions = `${estimate.conditions.sex === "male" ? "男性" : "女性"}・${estimate.ageRangeLabel}・${
    estimate.prefectureLabel
  }・${estimate.incomeLabel}`;
  ctx.fillText(conditions, 64, 168);

  ctx.font = "700 96px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillStyle = palette.accent;
  ctx.fillText(formatApprox(estimate.matched), 64, 280);

  ctx.font = "500 30px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillStyle = palette.text;
  ctx.fillText(
    `母数 ${formatCount(estimate.base)} 人のうち ${formatPercentage(estimate.percentage)}`,
    64,
    330,
  );
  ctx.fillStyle = palette.sub;
  ctx.font = "400 24px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(formatOneInN(estimate.oneInN), 64, 366);

  // ファネル（母数 → 婚姻歴 → 年収）を横棒で描く
  const bars: { label: string; value: number }[] = [
    { label: "母数", value: estimate.base },
    { label: "婚姻歴", value: estimate.maritalCount },
    { label: "年収条件", value: estimate.matched },
  ];
  const barX = 64;
  const barW = width - 128;
  bars.forEach((bar, index) => {
    const y = 404 + index * 58;
    ctx.fillStyle = palette.sub;
    ctx.font = "500 17px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(`${bar.label} ${formatCount(bar.value)}人`, barX, y);
    ctx.fillStyle = palette.bar;
    drawRoundedRect(ctx, barX, y + 10, barW, 18, 9);
    ctx.fill();
    const ratio = estimate.base > 0 ? Math.min(1, bar.value / estimate.base) : 0;
    ctx.fillStyle = index === bars.length - 1 ? palette.accent : palette.sub;
    drawRoundedRect(ctx, barX, y + 10, Math.max(6, barW * ratio), 18, 9);
    ctx.fill();
  });

  ctx.fillStyle = palette.sub;
  ctx.font = "400 15px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("出典: 令和2年国勢調査 / 令和4年就業構造基本調査（e-Stat）", 64, 584);
  ctx.fillText("推計値です。実際に出会える人数や結婚できる確率ではありません。", 64, 608);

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
