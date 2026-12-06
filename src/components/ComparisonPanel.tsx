import { ageRangeLabel, computeEstimate } from "../engine/estimate";
import { heightRangeLabel, incomeRangeLabel, prefectureListLabel } from "../engine/dataset";
import { formatJapaneseCount, formatPercentage } from "../engine/format";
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

  const atLimit = scenarios.length >= maxScenarios;

  return (
    <section className="compare" aria-labelledby="compare-heading">
      <div className="compare-head">
        <h2 id="compare-heading">条件セットを比べる</h2>
        <button type="button" className="ghost-button" onClick={onAdd} disabled={atLimit}>
          {atLimit ? `比較は${maxScenarios}つまで` : "いまの条件を比較に追加"}
        </button>
      </div>
      <p className="compare-hint">
        条件を変えて保存すると、人数・母数・割合を並べて比べられます。保存先はこのブラウザだけで、URLにも含まれます（個人情報は含みません）。
      </p>

      {results.length <= 1 ? (
        <p className="note">まだ比較する条件がありません。条件を変えて「比較に追加」を押してください。</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table compare-table text-first">
            <caption className="visually-hidden">保存した条件セットの比較</caption>
            <thead>
              <tr>
                <th scope="col">条件</th>
                <th scope="col">該当人数</th>
                <th scope="col">母数</th>
                <th scope="col">割合</th>
                <th scope="col">前の条件との差</th>
                <th scope="col"><span className="visually-hidden">操作</span></th>
              </tr>
            </thead>
            <tbody>
              {results.map((entry, index) => {
                const previous = results[index - 1];
                const complete = entry.estimate.complete;
                const prevComplete = previous?.estimate.complete ?? false;
                const delta =
                  complete && prevComplete ? entry.estimate.matched - previous.estimate.matched : null;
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
                      ) : (
                        <span className={delta >= 0 ? "delta-up" : "delta-down"}>
                          {delta === 0 ? "±" : delta > 0 ? "+" : "−"}
                          {formatJapaneseCount(Math.abs(Math.round(delta / 100) * 100))}
                          <span className="unit">人</span>
                        </span>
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
      )}
      <p className="compare-note">
        人数は推計値で、100人単位に丸めています。母数が異なる条件どうしの差は、条件の効果そのものではありません。
      </p>
    </section>
  );
}
