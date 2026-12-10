import { useMemo, useState } from "react";
import type { Conditions, Dataset } from "../engine/types";
import {
  HEATMAP_PRESETS,
  buildHeatmap,
  conditionsForCell,
  type HeatmapAxis,
} from "../engine/heatmap";
import { formatEstimatedCount, formatPercentage } from "../engine/format";
import { useI18n } from "../i18n";
import { ReportSection } from "./ReportSection";

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onApply: (next: Conditions) => void;
}

type Metric = "count" | "pct";

/** 表の軸ラベル（例: 500万円以上 / 170〜174cm / 25〜29歳）を英語表記に直す。 */
export function englishBucketLabel(label: string): string {
  if (!label || label === "総数") return "Any";
  const man = label.match(/^(\d+)万円以上$/);
  if (man) return `¥${Number(man[1]) / 100}M+`;
  const manRange = label.match(/^(\d+)〜(\d+)万円$/);
  if (manRange) return `¥${Number(manRange[1]) / 100}–${Number(manRange[2]) / 100}M`;
  const cm = label.match(/^(\d+)cm以上$/);
  if (cm) return `${cm[1]}cm+`;
  const cmRange = label.match(/^(\d+)〜(\d+)cm$/);
  if (cmRange) return `${cmRange[1]}–${cmRange[2]}cm`;
  const age = label.match(/^(\d+)〜(\d+)歳$/);
  if (age) return `${age[1]}–${age[2]}`;
  const agePlus = label.match(/^(\d+)歳以上$/);
  if (agePlus) return `${agePlus[1]}+`;
  return label;
}

export function HeatmapPanel({ dataset, conditions, onApply }: Props) {
  const { lang, tr } = useI18n();
  const [preset, setPreset] = useState(0);
  const [metric, setMetric] = useState<Metric>("count");
  const { row, col } = HEATMAP_PRESETS[preset];

  const data = useMemo(
    () => buildHeatmap(dataset, conditions, row as HeatmapAxis, col as HeatmapAxis),
    [dataset, conditions, row, col],
  );

  const scaleMax = metric === "count" ? data.maxMatched : data.maxPercentage;
  const axisName = (axis: HeatmapAxis) =>
    axis === "income" ? tr("年収") : axis === "height" ? tr("身長") : tr("年齢");
  const bucketLabel = (label: string) => (lang === "en" ? englishBucketLabel(label) : label);

  return (
    <ReportSection headingId="heatmap-heading" title={tr("組み合わせで見る")} defaultOpenWide>
        <p className="report-lede">
          {lang === "en"
            ? "People matching two filters at once, with every other filter fixed."
            : "2つの条件を同時に動かしたときの人数です。ほかの条件は固定しています。"}
        </p>

      <div className="heatmap-controls">
        <div className="segmented" role="tablist" aria-label={tr("組み合わせ")}>
          {HEATMAP_PRESETS.map((item, index) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={preset === index}
              className={preset === index ? "is-active" : undefined}
              onClick={() => setPreset(index)}
            >
              {tr(item.label)}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label={lang === "en" ? "Value to show" : "表示する値"}>
          <button
            type="button"
            aria-pressed={metric === "count"}
            className={metric === "count" ? "is-active" : undefined}
            onClick={() => setMetric("count")}
          >
            {tr("人数")}
          </button>
          <button
            type="button"
            aria-pressed={metric === "pct"}
            className={metric === "pct" ? "is-active" : undefined}
            onClick={() => setMetric("pct")}
          >
            {tr("割合")}
          </button>
        </div>
      </div>

      <div className="table-scroll heatmap-scroll">
        <table className="heatmap">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">{axisName(row as HeatmapAxis)}＼{axisName(col as HeatmapAxis)}</span>
              </th>
              {data.cols.map((bucket) => (
                <th scope="col" key={bucket.id}>
                  {bucketLabel(bucket.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((rowBucket, rowIndex) => (
              <tr key={rowBucket.id}>
                <th scope="row">{bucketLabel(rowBucket.label)}</th>
                {data.cols.map((colBucket, colIndex) => {
                  const cell = data.cells[rowIndex][colIndex];
                  const value = metric === "count" ? cell.matched : cell.percentage;
                  const ratio = scaleMax > 0 ? value / scaleMax : 0;
                  const text = cell.complete
                    ? metric === "count"
                      ? lang === "en"
                        ? `${Math.round(cell.matched).toLocaleString("en-US")} people`
                        : formatEstimatedCount(cell.matched)
                      : formatPercentage(cell.percentage)
                    : tr("算出不可");
                  return (
                    <td key={colBucket.id} className={cell.complete ? undefined : "is-unavailable"}>
                      <button
                        type="button"
                        className="heat-cell"
                        style={{ "--heat": ratio.toFixed(3) } as React.CSSProperties}
                        onClick={() =>
                          onApply(conditionsForCell(conditions, data.rows, data.cols, rowIndex, colIndex))
                        }
                        aria-label={`${bucketLabel(rowBucket.label)}・${bucketLabel(colBucket.label)}：${text}（${tr("この条件を適用する")}）`}
                      >
                        {text}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="scroll-hint">{lang === "en" ? "The table scrolls horizontally." : "表は横にスクロールできます。"}</p>

      <p className="heatmap-legend">
        <span>{lang === "en" ? "Fewer" : "少ない"}</span>
        <span className="ramp" aria-hidden="true" />
        <span>{lang === "en" ? "More" : "多い"}</span>
        <span>
          {lang === "en" ? "max " : "最大 "}
          {metric === "count"
            ? lang === "en"
              ? `${Math.round(data.maxMatched).toLocaleString("en-US")} people`
              : `${formatEstimatedCount(data.maxMatched)}人`
            : formatPercentage(data.maxPercentage)}
        </span>
      </p>

      <p className="note">
        {lang === "en"
          ? "Income and height are estimated inside the chosen range; age uses five-year classes. Press a cell to apply it. Income and height are assumed independent, so correlation is ignored."
          : "年収・身長は指定した範囲内の推計、年齢は5歳階級です。セルを押すとその条件を適用します。年収と身長は独立と仮定しており、実際の相関は反映していません。"}
        {data.anyUnavailable
          ? lang === "en"
            ? " Cells marked “not available” cannot be estimated because of missing or suppressed values."
            : "「算出不可」のセルは、欠損や秘匿のため推計できません。"
          : ""}
      </p>
    </ReportSection>
  );
}
