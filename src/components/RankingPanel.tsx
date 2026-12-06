import { useMemo, useState } from "react";
import type { Conditions, Dataset } from "../engine/types";
import {
  countUnavailable,
  prefectureRows,
  sortPrefectureRows,
  type RankMetric,
} from "../engine/ranking";
import { formatEstimatedCount, formatJapaneseCount, formatPercentage } from "../engine/format";
import { prefectureLabel } from "../engine/dataset";
import { ReportSection } from "./ReportSection";

/** タイル表示用の概略位置（列, 行）。地理的な正確さより、地方ごとのまとまりを優先する。 */
export const PREF_TILES: Record<string, [number, number]> = {
  "01000": [9, 0],
  "02000": [9, 1],
  "03000": [10, 1],
  "05000": [8, 1],
  "04000": [9, 2],
  "06000": [8, 2],
  "07000": [9, 3],
  "08000": [10, 3],
  "09000": [9, 4],
  "10000": [8, 4],
  "11000": [9, 5],
  "12000": [10, 4],
  "13000": [9, 6],
  "14000": [9, 7],
  "15000": [7, 3],
  "16000": [6, 4],
  "17000": [6, 3],
  "18000": [6, 5],
  "19000": [8, 5],
  "20000": [7, 4],
  "21000": [7, 5],
  "22000": [8, 7],
  "23000": [7, 6],
  "24000": [6, 6],
  "25000": [5, 6],
  "26000": [5, 7],
  "27000": [5, 8],
  "28000": [4, 8],
  "29000": [6, 8],
  "30000": [5, 9],
  "31000": [4, 6],
  "32000": [3, 6],
  "33000": [4, 7],
  "34000": [3, 7],
  "35000": [2, 8],
  "36000": [4, 10],
  "37000": [4, 9],
  "38000": [3, 9],
  "39000": [3, 10],
  "40000": [2, 9],
  "41000": [1, 9],
  "42000": [1, 10],
  "43000": [2, 10],
  "44000": [3, 8],
  "45000": [2, 11],
  "46000": [1, 11],
  "47000": [0, 11],
};

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onApply: (next: Conditions) => void;
}

export function RankingPanel({ dataset, conditions, onApply }: Props) {
  const [metric, setMetric] = useState<RankMetric>("count");
  const rows = useMemo(() => prefectureRows(dataset, conditions), [dataset, conditions]);
  const sorted = useMemo(() => sortPrefectureRows(rows, metric), [rows, metric]);
  const unavailable = countUnavailable(rows);

  const byCode = useMemo(() => new Map(rows.map((row) => [row.code, row])), [rows]);
  const scaleMax = Math.max(
    ...rows.filter((row) => row.estimate.complete).map((row) =>
      metric === "count" ? row.estimate.matched : row.estimate.percentage,
    ),
    1,
  );

  const metricValue = (code: string) => {
    const row = byCode.get(code);
    if (!row || !row.estimate.complete) return null;
    return metric === "count" ? row.estimate.matched : row.estimate.percentage;
  };

  return (
    <ReportSection headingId="ranking-heading" title="都道府県で見る" defaultOpenWide>
        <p className="report-lede">
          いまの条件のまま、都道府県ごとに数え直しました。人数は各都道府県の所得分布を掛けた推計です。色と一覧は連動しています。
        </p>

      <div className="segmented" role="group" aria-label="並べ替え">
        <button
          type="button"
          aria-pressed={metric === "count"}
          className={metric === "count" ? "is-active" : undefined}
          onClick={() => setMetric("count")}
        >
          人数順
        </button>
        <button
          type="button"
          aria-pressed={metric === "pct"}
          className={metric === "pct" ? "is-active" : undefined}
          onClick={() => setMetric("pct")}
        >
          割合順
        </button>
      </div>

      <div className="pref-map">
        <div className="pref-map-grid" role="group" aria-label="都道府県マップ">
          {Object.entries(PREF_TILES).map(([code, [col, row]]) => {
            const value = metricValue(code);
            const estimate = byCode.get(code)?.estimate;
            const ratio = value === null ? 0 : value / scaleMax;
            return (
              <button
                key={code}
                type="button"
                className={value === null ? "pref-tile is-unavailable" : "pref-tile"}
                style={
                  {
                    gridColumn: col + 1,
                    gridRow: row + 1,
                    "--heat": ratio.toFixed(3),
                  } as React.CSSProperties
                }
                onClick={() => onApply({ ...conditions, prefectures: [code] })}
                aria-label={
                  value === null
                    ? `${prefectureLabel(code)}：算出不可`
                    : `${prefectureLabel(code)}：${metric === "count" ? `${formatEstimatedCount(value)}人` : formatPercentage(value)}`
                }
                title={
                  estimate?.complete
                    ? `${prefectureLabel(code)} ${formatEstimatedCount(estimate.matched)}人 / ${formatPercentage(estimate.percentage)}`
                    : `${prefectureLabel(code)} 算出不可`
                }
              >
                {prefectureLabel(code).replace(/[都府県]$/, "")}
              </button>
            );
          })}
        </div>
        <p className="pref-map-note">
          位置は地方ごとのまとまりを示す概略図で、外部の地図データは使っていません。濃いほど{metric === "count" ? "人数が多い" : "割合が高い"}ことを表します。
          {unavailable > 0 ? `${unavailable}県は算出できませんでした。` : ""}
        </p>
      </div>

      <div className="table-scroll ranking-scroll">
        <table className="data-table text-first ranking-table">
          <thead>
            <tr>
              <th scope="col">順位</th>
              <th scope="col">都道府県</th>
              <th scope="col">該当人数</th>
              <th scope="col">母数</th>
              <th scope="col">割合</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, index) => (
              <tr key={row.code} className={!row.estimate.complete ? "is-unavailable" : undefined}>
                <th scope="row">{row.estimate.complete ? index + 1 : "—"}</th>
                <td>
                  <button
                    type="button"
                    className="scenario-name"
                    onClick={() => onApply({ ...conditions, prefectures: [row.code] })}
                  >
                    {row.label}
                  </button>
                </td>
                <td>
                  {row.estimate.complete ? `${formatEstimatedCount(row.estimate.matched)}人` : "算出不可"}
                </td>
                <td>{formatJapaneseCount(row.estimate.base)}人</td>
                <td>{row.estimate.complete ? formatPercentage(row.estimate.percentage) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="note">
        順位は「人数」と「母数に占める割合」で別々に並べ替えられます。母数の大きい都道府県ほど人数が多く出るため、
        どちらの見方をするかを選んでください。都道府県を押すと、その地域だけの条件になります。
      </p>
    </ReportSection>
  );
}
