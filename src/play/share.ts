import type { Assumptions, MatchModel } from "./model";

export interface PlayCardInput {
  sexLabel: string;
  ageLabel: string;
  incomeLabel: string;
  heightLabel: string;
  assumptions: Assumptions;
  model: Pick<MatchModel, "withinWindow">;
  url: string;
}

const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const SANS = '"Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif';

/** 1200×630 の結果カードを描く。自分の年収・身長は渡さない（載せない）。 */
export function renderPlayCard(canvas: HTMLCanvasElement, card: PlayCardInput): void {
  const width = 1200;
  const height = 630;
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

  ctx.fillStyle = "#0b0c0d";
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.5, -80, 40, width * 0.5, -80, 620);
  glow.addColorStop(0, "rgba(192, 57, 43, 0.28)");
  glow.addColorStop(1, "rgba(192, 57, 43, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#ece7db";
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText("BRUTAL FILTER", 72, 76);

  ctx.fillStyle = "#c0392b";
  ctx.fillRect(262, 56, 64, 28);
  ctx.fillStyle = "#0b0c0d";
  ctx.font = `700 15px ${SANS}`;
  ctx.fillText("PLAY", 276, 76);

  ctx.fillStyle = "rgba(236, 231, 219, 0.62)";
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(`${card.assumptions.years}年以内に、交際が成立する確率`, 72, 200);

  ctx.fillStyle = "#ece7db";
  ctx.font = `500 168px ${SERIF}`;
  const percent = `${Math.round(card.model.withinWindow * 100)}%`;
  ctx.fillText(percent, 66, 372);

  ctx.fillStyle = "rgba(236, 231, 219, 0.82)";
  ctx.font = `400 24px ${SANS}`;
  const conditions = [
    card.sexLabel,
    card.ageLabel,
    card.incomeLabel,
    card.heightLabel,
  ]
    .filter((part) => part.length > 0)
    .join("・");
  ctx.fillText(conditions, 72, 430);

  ctx.fillStyle = "rgba(236, 231, 219, 0.55)";
  ctx.font = `400 20px ${SANS}`;
  ctx.fillText(
    `仮定: 年に${card.assumptions.meetPerYear}人と知り合い、${Math.round(
      card.assumptions.acceptRate * 100,
    )}%と相互に交際に至る`,
    72,
    466,
  );

  ctx.strokeStyle = "rgba(236, 231, 219, 0.18)";
  ctx.beginPath();
  ctx.moveTo(72, 512);
  ctx.lineTo(width - 72, 512);
  ctx.stroke();

  ctx.fillStyle = "rgba(236, 231, 219, 0.6)";
  ctx.font = `400 19px ${SANS}`;
  ctx.fillText("仮定に基づく遊びの試算。実測の確率ではありません。", 72, 550);
  ctx.fillStyle = "rgba(236, 231, 219, 0.4)";
  ctx.font = `400 16px ${SANS}`;
  ctx.fillText(card.url.replace(/^https?:\/\//, ""), 72, 584);
}

/** カードをPNGとして保存する。 */
export function downloadPlayCard(canvas: HTMLCanvasElement): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "brutal-filter-play.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, "image/png");
}
