import { ageRangeLabel, computeEstimate } from "../engine/estimate";
import { heightRangeLabel, incomeRangeLabel, prefectureListLabel } from "../engine/dataset";
import { formatJapaneseCount, formatPercentage } from "../engine/format";
import {
  changedConditionLabels,
  comparisonDelta,
  formatRatio,
} from "../engine/comparison";
import type { Scenario } from "../engine/url";
import type { Conditions, Dataset } from "../engine/types";

interface Props {
  dataset: Dataset;
  current: Conditions;
  scenarios: Scenario[];
  maxScenarios: number;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onApply: (id: string) => void;
}

const SEX_WORD: Record<string, string> = { male: "男性", female: "女性" };
const MARITAL_WORD: Record<string, string> = {
  any: "婚姻歴こだわらない",
  never: "未婚",
  married: "既婚",
  widowed: "死別",
  divorced: "離別",
};

function conditionLabel(conditions: Conditions): string {
  const age = ageRangeLabel(conditions.ageFrom, conditions.ageTo);
  const marital = conditions.maritals.includes("any")
    ? MARITAL_WORD.any
    : conditions.maritals.map((value) => MARITAL_WORD[value]).join("・");
  const income =
    conditions.incomeMin > 0 || conditions.incomeMax > 0
      ? incomeRangeLabel(conditions.incomeMin, conditions.incomeMax)
      : "所得指定なし";
  const height =
    (conditions.heightMin ?? 0) > 0 || (conditions.heightMax ?? 0) > 0
      ? heightRangeLabel(conditions.heightMin ?? 0, conditions.heightMax ?? 0)
      : "";
  return [
    SEX_WORD[conditions.sex],
    age,
    prefectureListLabel(conditions.prefectures),
    marital,
    income,
    height,
  ]
    .filter(Boolean)
    .join("・");
}

/** 対数スケールの棒の幅（%）。8,400 と 69万 のような桁差を同じ画面に収める。 */
function logBarWidth(value: number, values: number[]): number {
  const known = values.filter((v) => v > 0);
  if (known.length === 0 || value <= 0) return 0;
  const logs = known.map((v) => Math.log10(v + 1));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  const cur = Math.log10(value + 1);
  if (max === min) return 100;
  return 8 + (92 * (cur - min)) / (max - min);
}

export function ComparisonPanel({
  dataset,
  current,
  scenarios,
  maxScenarios,
  onAdd,
  onRemove,
  onApply,
}: Props) {
  const entries = [
    { id: "current", name: "いまの条件", conditions: current, removable: false },
    ...scenarios.map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      conditions: scenario.conditions,
      removable: true,
    })),
  ];

  const results = entries.map((entry) => ({
    ...entry,
    estimate: computeEstimate(dataset, entry.conditions),
  }));

  const baseline = results[0];
  const baselineMatched = baseline.estimate.complete ? baseline.estimate.matched : null;
  const knownValues = results
    .filter((entry) => entry.estimate.complete)
    .map((entry) => entry.estimate.matched);
  const atLimit = scenarios.length >= maxScenarios;

  return (
    <section className="compare" id="compare" aria-labelledby="compare-heading">
      <div className="compare-head">
        <h2 id="compare-heading">条件セットを比べる</h2>
        <button type="button" className="ghost-button" onClick={onAdd} disabled={atLimit}>
          {atLimit ? `比較は${maxScenarios}つまで` : "いまの条件を比較に追加"}
        </button>
      </div>
      <p className="compare-hint">
        条件を変えて保存すると、人数・母数・割合を並べて比べられます。差と倍率は、いちばん上の「いまの条件」を基準にしています。
        保存先はこのブラウザだけで、URLにも含まれます（個人情報は含みません）。
      </p>

      {results.length <= 1 ? (
        <p className="note">まだ比較する条件がありません。条件を変えて「比較に追加」を押してください。</p>
      ) : (
        <>
          <div className="table-scroll">
            <table className="data-table compare-table text-first">
              <caption className="visually-hidden">保存した条件セットの比較</caption>
              <thead>
                <tr>
                  <th scope="col">条件</th>
                  <th scope="col">該当人数</th>
                  <th scope="col">母数</th>
                  <th scope="col">割合</th>
                  <th scope="col">基準との差</th>
                  <th scope="col">倍率</th>
                  <th scope="col">変化した項目</th>
                  <th scope="col"><span className="visually-hidden">操作</span></th>
                </tr>
              </thead>
              <tbody>
                {results.map((entry) => {
                  const complete = entry.estimate.complete;
                  const { delta, ratio } = comparisonDelta(
                    complete ? entry.estimate.matched : null,
                    baselineMatched,
                  );
                  const changed =
                    entry.id === "current"
                      ? []
                      : changedConditionLabels(baseline.conditions, entry.conditions);
                  return (
                    <tr key={entry.id}>
                      <th scope="row">
                        <button
                          type="button"
                          className="scenario-name"
                          onClick={() => onApply(entry.id)}
                          title="この条件を編集する"
                        >
                          {entry.name}
                        </button>
                        <span className="scenario-conditions">
                          {conditionLabel(entry.conditions)}
                        </span>
                      </th>
                      <td className="num">
                        {complete ? (
                          <>
                            {formatJapaneseCount(
                              Math.round(entry.estimate.matched / 100) * 100,
                            )}
                            <span className="unit">人</span>
                          </>
                        ) : (
                          <span className="unavailable">算出不可</span>
                        )}
                      </td>
                      <td className="num">
                        {formatJapaneseCount(entry.estimate.base)}
                        <span className="unit">人</span>
                      </td>
                      <td className="num">
                        {complete ? formatPercentage(entry.estimate.percentage) : "—"}
                      </td>
                      <td className="num">
                        {delta === null ? (
                          "—"
                        ) : entry.id === "current" ? (
                          <span className="muted">基準</span>
                        ) : (
                          <span className={delta >= 0 ? "delta-up" : "delta-down"}>
                            {delta === 0 ? "±" : delta > 0 ? "+" : "−"}
                            {formatJapaneseCount(Math.abs(Math.round(delta / 100) * 100))}
                            <span className="unit">人</span>
                          </span>
                        )}
                      </td>
                      <td className="num">
                        {entry.id === "current" ? "1倍" : formatRatio(ratio)}
                      </td>
                      <td className="changed">
                        {entry.id === "current" ? (
                          <span className="muted">—</span>
                        ) : changed.length === 0 ? (
                          <span className="muted">同じ</span>
                        ) : (
                          changed.join("・")
                        )}
                      </td>
                      <td className="num">
                        {entry.removable ? (
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => onRemove(entry.id)}
                            aria-label={`${entry.name}を比較から外す`}
                          >
                            外す
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <figure className="compare-chart">
            <figcaption>
              人数の比較（対数スケール）。棒の長さは桁の違いを見るためのもので、長さの比は人数の比ではありません。
            </figcaption>
            <ul>
              {results.map((entry) => {
                const value = entry.estimate.complete ? entry.estimate.matched : null;
                const { ratio } = comparisonDelta(value, baselineMatched);
                return (
                  <li key={entry.id}>
                    <span className="compare-bar-label">{entry.name}</span>
                    <span className="compare-bar-track">
                      <span
                        className="compare-bar"
                        style={{ width: `${value === null ? 0 : logBarWidth(value, knownValues)}%` }}
                      />
                    </span>
                    <span className="compare-bar-value">
                      {value === null ? "算出不可" : `${formatJapaneseCount(Math.round(value / 100) * 100)}人`}
                      {value !== null && entry.id !== "current" ? `（${formatRatio(ratio)}）` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </figure>
        </>
      )}
      <p className="compare-note">
        人数は推計値で、100人単位に丸めています。差と倍率は「いまの条件」との比較で、複数の項目が同時に変わっている場合は、その合計の変化です（個々の条件の効果ではありません）。
      </p>
    </section>
  );
}
