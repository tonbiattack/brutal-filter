import { useMemo, useState } from "react";
import type { Conditions, Dataset } from "../engine/types";
import { computeEstimate } from "../engine/estimate";
import { ALL_AXES, AXIS_LABEL, relaxCandidates, solveTarget, type AxisKey } from "../engine/candidates";
import { paretoRelaxations, planRelaxations } from "../engine/relax";
import { formatEstimatedCount } from "../engine/format";
import { translateEngineLabel } from "../engine/labels";
import { ReportSection } from "./ReportSection";
import { useI18n } from "../i18n";

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onApply: (next: Conditions) => void;
  onSave: (next: Conditions) => void;
}

const AXIS_EN: Record<AxisKey, string> = {
  age: "Age",
  income: "Income",
  height: "Height",
  marital: "Marital status",
  prefecture: "Location",
};

export function AnalysisPanel({ dataset, conditions, onApply, onSave }: Props) {
  const { lang, tr } = useI18n();
  const [target, setTarget] = useState("500000");
  const [axes, setAxes] = useState<AxisKey[]>(ALL_AXES);
  const [solved, setSolved] = useState<ReturnType<typeof solveTarget> | null>(null);
  const [plan, setPlan] = useState<ReturnType<typeof planRelaxations> | null>(null);
  const [pareto, setPareto] = useState<ReturnType<typeof paretoRelaxations> | null>(null);

  const label = (text: string) => (lang === "en" ? translateEngineLabel(text) : text);
  const axisLabel = (axis: AxisKey) => (lang === "en" ? AXIS_EN[axis] : tr(AXIS_LABEL[axis]));
  const people = (count: number) =>
    lang === "en" ? `${Math.round(count).toLocaleString("en-US")} people` : `${formatEstimatedCount(count)}人`;
  const targetNumber = () =>
    lang === "en" ? Number(target).toLocaleString("en-US") : Number(target).toLocaleString("ja-JP");
  const costNote =
    lang === "en"
      ? "Cost: 1 year of age = 1, ¥1M of income = 1, 5cm of height = 1, broadening marital status = 2, widening to all Japan = 3."
      : "コストは年齢1歳=1、年収100万円=1、身長5cm=1、婚姻歴の拡大=2、全国化=3。";

  const relaxed = useMemo(() => {
    return relaxCandidates(conditions, axes).map((candidate) => {
      const estimate = computeEstimate(dataset, candidate.conditions);
      return { candidate, estimate };
    });
  }, [dataset, conditions, axes]);

  const current = useMemo(() => computeEstimate(dataset, conditions), [dataset, conditions]);

  const toggleAxis = (axis: AxisKey) => {
    setAxes((prev) => (prev.includes(axis) ? prev.filter((value) => value !== axis) : [...prev, axis]));
    setSolved(null);
  };

  const runSolver = () => {
    const value = Number(target);
    if (!Number.isFinite(value) || value <= 0) return;
    setSolved(solveTarget(dataset, conditions, value, axes));
    setPlan(null);
    setPareto(null);
  };

  const runPlan = () => {
    const value = Number(target);
    if (!Number.isFinite(value) || value <= 0) return;
    setPlan(planRelaxations(dataset, conditions, value, axes));
    setPareto(null);
  };

  const runPareto = () => {
    const value = Number(target);
    if (!Number.isFinite(value) || value <= 0) return;
    setPareto(paretoRelaxations(dataset, conditions, value, { axes, maxSteps: 3 }));
    setPlan(null);
  };

  return (
    <ReportSection
      headingId="analysis-heading"
      title={lang === "en" ? "Relax or reverse-engineer filters" : "条件をゆるめる・逆算する"}
      defaultOpenWide
    >
      <p className="report-lede">
        {lang === "en"
          ? "See which filter matters, and search filters backwards from a target count."
          : "どの条件が効いているかを確かめ、目標の人数から条件を探せます。"}
      </p>

      <h3 className="report-subhead">{lang === "en" ? "Relax one filter" : "1段階だけゆるめる"}</h3>
      <div className="table-scroll">
        <table className="data-table text-first relax-table">
          <thead>
            <tr>
              <th scope="col">{lang === "en" ? "Change" : "変更"}</th>
              <th scope="col">{lang === "en" ? "People" : "人数"}</th>
              <th scope="col">{lang === "en" ? "Increase" : "増加"}</th>
              <th scope="col">{tr("倍率")}</th>
              <th scope="col">{tr("操作")}</th>
            </tr>
          </thead>
          <tbody>
            {relaxed.map(({ candidate, estimate }) => {
              const change = candidate.changes[0];
              const delta = estimate.complete ? estimate.matched - current.matched : 0;
              return (
                <tr key={candidate.id}>
                  <td data-label={lang === "en" ? "Change" : "変更"}>{label(change.label)}</td>
                  <td data-label={lang === "en" ? "People" : "人数"}>
                    {estimate.complete ? people(estimate.matched) : tr("算出不可")}
                  </td>
                  <td
                    data-label={lang === "en" ? "Increase" : "増加"}
                    className={delta > 0 ? "delta-up" : undefined}
                  >
                    {estimate.complete
                      ? `+${lang === "en" ? Math.round(delta).toLocaleString("en-US") : formatEstimatedCount(delta)}${lang === "en" ? " people" : "人"}`
                      : "—"}
                  </td>
                  <td data-label={tr("倍率")}>
                    {estimate.complete && current.matched > 0
                      ? `${(estimate.matched / current.matched).toFixed(1)}${lang === "en" ? "×" : "倍"}`
                      : "—"}
                  </td>
                  <td data-label={tr("操作")}>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => onApply(candidate.conditions)}
                      aria-label={
                        lang === "en"
                          ? `Apply ${label(change.label)}`
                          : `${change.label}を適用`
                      }
                    >
                      {lang === "en" ? "Apply" : "適用"}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => onSave(candidate.conditions)}
                      aria-label={
                        lang === "en"
                          ? `Save ${label(change.label)} for comparison`
                          : `${change.label}を比較に保存`
                      }
                    >
                      {lang === "en" ? "+ Save" : "＋保存"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        {lang === "en"
          ? "Each row changes one filter. Filters are not independent, so the combined effect of several changes is not the sum of this table."
          : "1回につき1つの条件だけを動かしています。条件どうしは独立ではないため、複数動かしたときの増加はこの表の合計にはなりません。"}
      </p>

      <h3 className="report-subhead">{lang === "en" ? "Search backwards from a target" : "目標の人数から逆算する"}</h3>
      <div className="solver-controls">
        <label className="field">
          <span className="field-label">{lang === "en" ? "Target people" : "目標の人数"}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            value={target}
            onChange={(event) => {
              setTarget(event.target.value);
              setSolved(null);
            }}
          />
        </label>
        <fieldset className="field">
          <legend className="field-label">
            {lang === "en" ? "Filters you allow to change" : "動かしてよい条件"}
          </legend>
          <div className="check-grid">
            {ALL_AXES.map((axis) => (
              <label key={axis}>
                <input
                  type="checkbox"
                  checked={axes.includes(axis)}
                  onChange={() => toggleAxis(axis)}
                />
                {axisLabel(axis)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="export-actions">
          <button type="button" className="button primary" onClick={runSolver} disabled={axes.length === 0}>
            {lang === "en" ? "Find filters" : "条件を探す"}
          </button>
          <button type="button" className="ghost-button" onClick={runPlan}>
            {lang === "en" ? "Combine changes by lowest cost" : "変更コストの小さい順に組み合わせる"}
          </button>
          <button type="button" className="ghost-button" onClick={runPareto} disabled={axes.length === 0}>
            {lang === "en" ? "Cost vs people (Pareto)" : "コストと人数の両方で見る（Pareto）"}
          </button>
        </div>
      </div>

      {plan ? (
        <div className="solver-result" role="status">
          <p className="solver-status">
            {plan.reached
              ? lang === "en"
                ? `Reaches the target with a total change cost of ${plan.totalCost}.`
                : `目標に届くまで、変更コストの合計 ${plan.totalCost} で届きます。`
              : label(plan.reason ?? (lang === "en" ? "The target was not reached." : "目標に届きませんでした。"))}
          </p>
          <p className="note">
            {lang === "en"
              ? `Target: ${targetNumber()} people / reached: ${people(plan.finalMatched)}. ${costNote}`
              : `目標: ${targetNumber()}人 / 到達: ${formatEstimatedCount(plan.finalMatched)}人（${costNote}`}
            {lang === "en" ? "" : "）"}
          </p>
          {plan.steps.length > 0 ? (
            <ol className="plan-steps">
              {plan.steps.map((step, index) => (
                <li key={`${step.label}-${index}`}>
                  {label(step.detail)}（+
                  {lang === "en"
                    ? Math.round(step.matched - step.matchedBefore).toLocaleString("en-US")
                    : formatEstimatedCount(step.matched - step.matchedBefore)}
                  {lang === "en" ? " people → " : "人 → "}
                  {people(step.matched)}）
                </li>
              ))}
            </ol>
          ) : null}
          {plan.steps.length > 0 ? (
            <button
              type="button"
              className="ghost-button"
              onClick={() => onApply(plan.steps[plan.steps.length - 1].conditions)}
            >
              {lang === "en" ? "Apply this plan" : "この計画を適用する"}
            </button>
          ) : null}
        </div>
      ) : null}

      {pareto ? (
        <div className="solver-result" role="status">
          <p className="solver-status">
            {!pareto.available
              ? label(pareto.reason ?? (lang === "en" ? "No plan found." : "案を出せませんでした。"))
              : pareto.points.length === 0
                ? label(pareto.reason ?? (lang === "en" ? "Relaxing does not increase the count." : "条件をゆるめても人数は増えませんでした。"))
                : pareto.reached
                  ? lang === "en"
                    ? `${pareto.points.filter((point) => point.matched >= pareto.target).length} plans reach the target.`
                    : `目標に届く案が ${pareto.points.filter((point) => point.matched >= pareto.target).length} 件あります。`
                  : lang === "en"
                    ? "The searched range does not reach the target."
                    : "探索した範囲では目標に届きませんでした。"}
          </p>
          <p className="note">
            {lang === "en"
              ? `Searched: ${pareto.evaluated} combinations${pareto.truncated ? " (stopped at the limit)" : ""}. ${costNote}`
              : `探索: ${pareto.evaluated}通り${pareto.truncated ? "（上限に達したため打ち切り）" : ""}。${costNote}`}
          </p>
          {pareto.points.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table text-first relax-table">
                <thead>
                  <tr>
                    <th scope="col">{lang === "en" ? "Combined changes" : "変更の組み合わせ"}</th>
                    <th scope="col">{lang === "en" ? "Cost" : "コスト"}</th>
                    <th scope="col">{lang === "en" ? "People" : "人数"}</th>
                    <th scope="col">{tr("母数")}</th>
                    <th scope="col">{tr("操作")}</th>
                  </tr>
                </thead>
                <tbody>
                  {pareto.points.map((point, index) => (
                    <tr key={`pareto-${index}`}>
                      <td data-label={lang === "en" ? "Combined changes" : "変更の組み合わせ"}>
                        <span className="scenario-conditions">
                          {point.changes.map((change) => label(change)).join(" / ")}
                        </span>
                      </td>
                      <td data-label={lang === "en" ? "Cost" : "コスト"}>{point.cost}</td>
                      <td data-label={lang === "en" ? "People" : "人数"}>{people(point.matched)}</td>
                      <td data-label={tr("母数")}>
                        {point.changesBase
                          ? lang === "en"
                            ? "changes"
                            : "変わる"
                          : lang === "en"
                            ? "unchanged"
                            : "変わらない"}
                      </td>
                      <td data-label={tr("操作")}>
                        <button type="button" className="ghost-button" onClick={() => onApply(point.conditions)}>
                          {lang === "en" ? "Apply" : "適用"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {solved ? (
        <div className="solver-result" role="status">
          <p className="solver-status">{label(solved.note)}</p>
          <p className="note">
            {lang === "en" ? "Current filters: " : "いまの条件: "}
            {current.complete ? people(current.matched) : tr("算出不可")}
            {lang === "en" ? ` / target: ${targetNumber()} people` : ` / 目標: ${targetNumber()}人`}
            {solved.maxReachable !== null
              ? lang === "en"
                ? ` / max reached: ${people(solved.maxReachable)}`
                : ` / 到達できた最大: ${formatEstimatedCount(solved.maxReachable)}人`
              : ""}
          </p>
          {solved.candidates.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table text-first relax-table">
                <thead>
                  <tr>
                    <th scope="col">{lang === "en" ? "Filters to change" : "変更する条件"}</th>
                    <th scope="col">{lang === "en" ? "Change" : "変更内容"}</th>
                    <th scope="col">{lang === "en" ? "People" : "人数"}</th>
                    <th scope="col">{tr("操作")}</th>
                  </tr>
                </thead>
                <tbody>
                  {solved.candidates.map((candidate, index) => (
                    <tr key={`${candidate.axes.join("-")}-${index}`}>
                      <td>{candidate.axes.map((axis) => axisLabel(axis)).join(lang === "en" ? ", " : "・")}</td>
                      <td>
                        {candidate.changes.map((change) => (
                          <span className="scenario-conditions" key={`${change.axis}-${change.field}`}>
                            {label(change.label)}
                          </span>
                        ))}
                      </td>
                      <td>
                        {people(candidate.estimate.matched)}
                        <span className="visually-hidden"> </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onApply(candidate.conditions)}
                        >
                          {lang === "en" ? "Apply" : "適用"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="note">
        {lang === "en"
          ? "The search moves one or two steps within the options currently selected. Results are sorted by the number of changed filters; they are not a ranking of the options or a statement about anyone's chances of marriage. The Pareto table lists changes that cannot be improved on both cost and count, sorted by cost. Moving age or location changes the base population, so those rows say “changes” and are excluded from time-series comparisons."
          : "逆算は、いま選んでいる選択肢の範囲で1〜2段階だけ動かして探します。見つかった条件は「変更する条件が少ない順」に並べており、候補どうしの優劣や結婚の可能性を示すものではありません。Pareto の表は、変更コストと人数の両方で「これ以上良くならない」案だけを、安い順に並べています。年齢や地域を動かす案は推計の母数が変わるため「母数が変わる」と表示し、時系列比較の対象外です。"}
      </p>
    </ReportSection>
  );
}
