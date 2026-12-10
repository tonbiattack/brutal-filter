import { useMemo, useState } from "react";
import type { Conditions, Dataset } from "../engine/types";
import { computeEstimate } from "../engine/estimate";
import { ALL_AXES, AXIS_LABEL, relaxCandidates, solveTarget, type AxisKey } from "../engine/candidates";
import { paretoRelaxations, planRelaxations } from "../engine/relax";
import { formatEstimatedCount } from "../engine/format";
import { ReportSection } from "./ReportSection";

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onApply: (next: Conditions) => void;
  onSave: (next: Conditions) => void;
}

export function AnalysisPanel({ dataset, conditions, onApply, onSave }: Props) {
  const [target, setTarget] = useState("500000");
  const [axes, setAxes] = useState<AxisKey[]>(ALL_AXES);
  const [solved, setSolved] = useState<ReturnType<typeof solveTarget> | null>(null);
  const [plan, setPlan] = useState<ReturnType<typeof planRelaxations> | null>(null);
  const [pareto, setPareto] = useState<ReturnType<typeof paretoRelaxations> | null>(null);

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
    <ReportSection headingId="analysis-heading" title="条件をゆるめる・逆算する" defaultOpenWide>
        <p className="report-lede">
          どの条件が効いているかを確かめ、目標の人数から条件を探せます。
        </p>

      <h3 className="report-subhead">1段階だけゆるめる</h3>
      <div className="table-scroll">
        <table className="data-table text-first relax-table">
          <thead>
            <tr>
              <th scope="col">変更</th>
              <th scope="col">人数</th>
              <th scope="col">増加</th>
              <th scope="col">倍率</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {relaxed.map(({ candidate, estimate }) => {
              const change = candidate.changes[0];
              const delta = estimate.complete ? estimate.matched - current.matched : 0;
              return (
                <tr key={candidate.id}>
                  <td data-label="変更">{change.label}</td>
                  <td data-label="人数">{estimate.complete ? `${formatEstimatedCount(estimate.matched)}人` : "算出不可"}</td>
                  <td data-label="増加" className={delta > 0 ? "delta-up" : undefined}>
                    {estimate.complete ? `+${formatEstimatedCount(delta)}人` : "—"}
                  </td>
                  <td data-label="倍率">
                    {estimate.complete && current.matched > 0
                      ? `${(estimate.matched / current.matched).toFixed(1)}倍`
                      : "—"}
                  </td>
                  <td data-label="操作">
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => onApply(candidate.conditions)}
                      aria-label={`${change.label}を適用`}
                    >
                      適用
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => onSave(candidate.conditions)}
                      aria-label={`${change.label}を比較に保存`}
                    >
                      ＋保存
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        1回につき1つの条件だけを動かしています。条件どうしは独立ではないため、複数動かしたときの増加はこの表の合計にはなりません。
      </p>

      <h3 className="report-subhead">目標の人数から逆算する</h3>
      <div className="solver-controls">
        <label className="field">
          <span className="field-label">目標の人数</span>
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
          <legend className="field-label">動かしてよい条件</legend>
          <div className="check-grid">
            {ALL_AXES.map((axis) => (
              <label key={axis}>
                <input
                  type="checkbox"
                  checked={axes.includes(axis)}
                  onChange={() => toggleAxis(axis)}
                />
                {AXIS_LABEL[axis]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="export-actions">
          <button type="button" className="button primary" onClick={runSolver} disabled={axes.length === 0}>
            条件を探す
          </button>
          <button type="button" className="ghost-button" onClick={runPlan}>
            変更コストの小さい順に組み合わせる
          </button>
          <button type="button" className="ghost-button" onClick={runPareto} disabled={axes.length === 0}>
            コストと人数の両方で見る（Pareto）
          </button>
        </div>
      </div>

      {plan ? (
        <div className="solver-result" role="status">
          <p className="solver-status">
            {plan.reached
              ? `目標に届くまで、変更コストの合計 ${plan.totalCost} で届きます。`
              : plan.reason ?? "目標に届きませんでした。"}
          </p>
          <p className="note">
            目標: {Number(target).toLocaleString("ja-JP")}人 / 到達: {formatEstimatedCount(plan.finalMatched)}人
            （コストは年齢1歳=1、年収100万円=1、身長5cm=1、婚姻歴の拡大=2、全国化=3）
          </p>
          {plan.steps.length > 0 ? (
            <ol className="plan-steps">
              {plan.steps.map((step, index) => (
                <li key={`${step.label}-${index}`}>
                  {step.detail}（+{formatEstimatedCount(step.matched - step.matchedBefore)}人 →{" "}
                  {formatEstimatedCount(step.matched)}人）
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
              この計画を適用する
            </button>
          ) : null}
        </div>
      ) : null}

      {pareto ? (
        <div className="solver-result" role="status">
          <p className="solver-status">
            {!pareto.available
              ? (pareto.reason ?? "案を出せませんでした。")
              : pareto.points.length === 0
                ? (pareto.reason ?? "条件をゆるめても人数は増えませんでした。")
                : pareto.reached
                  ? `目標に届く案が ${pareto.points.filter((point) => point.matched >= pareto.target).length} 件あります。`
                  : "探索した範囲では目標に届きませんでした。"}
          </p>
          <p className="note">
            探索: {pareto.evaluated}通り
            {pareto.truncated ? "（上限に達したため打ち切り）" : ""}。コストは年齢1歳=1、年収100万円=1、身長5cm=1、婚姻歴の拡大=2、全国化=3。
          </p>
          {pareto.points.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table text-first relax-table">
                <thead>
                  <tr>
                    <th scope="col">変更の組み合わせ</th>
                    <th scope="col">コスト</th>
                    <th scope="col">人数</th>
                    <th scope="col">母数</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {pareto.points.map((point, index) => (
                    <tr key={`pareto-${index}`}>
                      <td data-label="変更の組み合わせ">
                        <span className="scenario-conditions">
                          {point.changes.join(" / ")}
                        </span>
                      </td>
                      <td data-label="コスト">{point.cost}</td>
                      <td data-label="人数">{formatEstimatedCount(point.matched)}人</td>
                      <td data-label="母数">{point.changesBase ? "変わる" : "変わらない"}</td>
                      <td data-label="操作">
                        <button type="button" className="ghost-button" onClick={() => onApply(point.conditions)}>
                          適用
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
          <p className="solver-status">{solved.note}</p>
          <p className="note">
            いまの条件: {current.complete ? `${formatEstimatedCount(current.matched)}人` : "算出不可"} / 目標:{" "}
            {Number(target).toLocaleString("ja-JP")}人
            {solved.maxReachable !== null ? ` / 到達できた最大: ${formatEstimatedCount(solved.maxReachable)}人` : ""}
          </p>
          {solved.candidates.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table text-first relax-table">
                <thead>
                  <tr>
                    <th scope="col">変更する条件</th>
                    <th scope="col">変更内容</th>
                    <th scope="col">人数</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {solved.candidates.map((candidate, index) => (
                    <tr key={`${candidate.axes.join("-")}-${index}`}>
                      <td>{candidate.axes.map((axis) => AXIS_LABEL[axis]).join("・")}</td>
                      <td>
                        {candidate.changes.map((change) => (
                          <span className="scenario-conditions" key={`${change.axis}-${change.field}`}>
                            {change.label}
                          </span>
                        ))}
                      </td>
                      <td>{formatEstimatedCount(candidate.estimate.matched)}人</td>
                      <td>
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onApply(candidate.conditions)}
                        >
                          適用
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
        逆算は、いま選んでいる選択肢の範囲で1〜2段階だけ動かして探します。見つかった条件は「変更する条件が少ない順」に並べており、
        候補どうしの優劣や結婚の可能性を示すものではありません。Pareto の表は、変更コストと人数の両方で「これ以上良くならない」案だけを、
        安い順に並べています。年齢や地域を動かす案は推計の母数が変わるため「母数が変わる」と表示し、時系列比較の対象外です。
      </p>
    </ReportSection>
  );
}
