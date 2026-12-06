import { useMemo, useState } from "react";
import type { Conditions, Dataset } from "../engine/types";
import {
  HEATMAP_PRESETS,
  buildHeatmap,
  conditionsForCell,
  type HeatmapAxis,
} from "../engine/heatmap";
import { formatEstimatedCount, formatPercentage } from "../engine/format";
import { ReportSection } from "./ReportSection";

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onApply: (next: Conditions) => void;
}

type Metric = "count" | "pct";

export function HeatmapPanel({ dataset, conditions, onApply }: Props) {
  const [preset, setPreset] = useState(0);
  const [metric, setMetric] = useState<Metric>("count");
  const { row, col } = HEATMAP_PRESETS[preset];

  const data = useMemo(
    () => buildHeatmap(dataset, conditions, row as HeatmapAxis, col as HeatmapAxis),
    [dataset, conditions, row, col],
  );

  const scaleMax = metric === "count" ? data.maxMatched : data.maxPercentage;

  return (
    <ReportSection headingId="heatmap-heading" title="組み合わせで見る" defaultOpenWide>
        <p className="report-lede">
          2つの条件を同時に動かしたときの人数です。ほかの条件は固定しています。
        </p>

      <div className="heatmap-controls">
        <div className="segmented" role="tablist" aria-label="組み合わせ">
          {HEATMAP_PRESETS.map((item, index) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={preset === index}
              className={preset === index ? "is-active" : undefined}
              onClick={() => setPreset(index)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="表示する値">
          <button
            type="button"
            aria-pressed={metric === "count"}
            className={metric === "count" ? "is-active" : undefined}
            onClick={() => setMetric("count")}
          >
            人数
          </button>
          <button
            type="button"
            aria-pressed={metric === "pct"}
            className={metric === "pct" ? "is-active" : undefined}
            onClick={() => setMetric("pct")}
          >
            割合
          </button>
        </div>
      </div>

      <div className="table-scroll heatmap-scroll">
        <table className="heatmap">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">{row === "income" ? "年収" : row === "height" ? "身長" : "年齢"}＼{col === "income" ? "年収" : col === "height" ? "身長" : "年齢"}</span>
              </th>
              {data.cols.map((bucket) => (
                <th scope="col" key={bucket.id}>
                  {bucket.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((rowBucket, rowIndex) => (
              <tr key={rowBucket.id}>
                <th scope="row">{rowBucket.label}</th>
                {data.cols.map((colBucket, colIndex) => {
                  const cell = data.cells[rowIndex][colIndex];
                  const value = metric === "count" ? cell.matched : cell.percentage;
                  const ratio = scaleMax > 0 ? value / scaleMax : 0;
                  const text = cell.complete
                    ? metric === "count"
                      ? formatEstimatedCount(cell.matched)
                      : formatPercentage(cell.percentage)
                    : "算出不可";
                  return (
                    <td key={colBucket.id} className={cell.complete ? undefined : "is-unavailable"}>
                      <button
                        type="button"
                        className="heat-cell"
                        style={{ "--heat": ratio.toFixed(3) } as React.CSSProperties}
                        onClick={() =>
                          onApply(conditionsForCell(conditions, data.rows, data.cols, rowIndex, colIndex))
                        }
                        aria-label={`${rowBucket.label}・${colBucket.label}：${text}（この条件を適用）`}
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

      <p className="scroll-hint">表は横にスクロールできます。</p>

      <p className="heatmap-legend">
        <span>少ない</span>
        <span className="ramp" aria-hidden="true" />
        <span>多い</span>
        <span>
          最大{" "}
          {metric === "count"
            ? `${formatEstimatedCount(data.maxMatched)}人`
            : formatPercentage(data.maxPercentage)}
        </span>
      </p>

      <p className="note">
        年収・身長は指定した範囲内の推計、年齢は5歳階級です。セルを押すとその条件を適用します。
        {data.anyUnavailable ? "「算出不可」のセルは、欠損や秘匿のため推計できません。" : ""}
        年収と身長は独立と仮定しており、実際の相関は反映していません。
      </p>
    </ReportSection>
  );
}
