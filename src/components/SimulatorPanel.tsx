import { useMemo, useState } from "react";
import { REFERENCE_ITEMS } from "../data/reference";
import {
  credibilitySensitivity,
  compareScenarios,
  computeCredibility,
  type CredibilityInputs,
} from "../engine/credibility";
import { INCOME_OPTIONS, prefectures } from "../engine/dataset";
import { computeEstimate } from "../engine/estimate";
import {
  buildSimulatorPayload,
  downloadText,
  PERSONAL_DATA_WARNING,
  toJson,
  toMarkdown,
  type CredibilityExport,
} from "../engine/export";
import { formatJapaneseCount, formatPercentage } from "../engine/format";
import {
  computeMeetupScenario,
  heightPosition,
  incomePosition,
  MAX_SELF_AGE,
  MIN_SELF_AGE,
  neverMarriedShare,
  SELF_MARITAL_CHOICES,
  type MeetupInputs,
  type SelfProfile,
} from "../engine/simulator";
import type { PosterTheme } from "../engine/poster";
import { currentUrl } from "../engine/url";
import type { Conditions, Dataset } from "../engine/types";
import { FilterPanel } from "./FilterPanel";
import { ResultCard } from "./ResultCard";
import { ResearchPanel } from "./ResearchPanel";

interface Props {
  dataset: Dataset;
  self: SelfProfile;
  onSelfChange: (next: SelfProfile) => void;
  meetup: MeetupInputs;
  onMeetupChange: (next: MeetupInputs) => void;
  credibility: CredibilityInputs;
  onCredibilityChange: (next: CredibilityInputs) => void;
  includeSelf: boolean;
  onIncludeSelfChange: (next: boolean) => void;
  partner: Conditions;
  onPartnerChange: (next: Conditions) => void;
  onPartnerReset: () => void;
  theme: PosterTheme;
  addScenario: (next: Conditions) => void;
}

const MONTH_OPTIONS = [0, 3, 6, 12, 24, 36, 60];
const HEIGHT_CHOICES = Array.from({ length: 41 }, (_, index) => 150 + index);
const SELF_INCOME_CHOICES = [...INCOME_OPTIONS.filter((value) => value > 0), 1200, 1500];

const KIND_LABEL: Record<string, string> = {
  measured: "実測分布",
  assumed: "仮定（正規近似）",
  unavailable: "算出不可",
  unspecified: "未指定",
};

function yearOptions(): number[] {
  const values: number[] = [];
  for (let age = MIN_SELF_AGE; age <= MAX_SELF_AGE; age += 1) values.push(age);
  return values;
}

const percentToNumber = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed.replace("%", ""));
  return Number.isFinite(value) ? value / 100 : null;
};

const toPercentText = (value: number | null): string =>
  value === null ? "" : String(Math.round(value * 1000) / 10);

export function SimulatorPanel({
  dataset,
  self,
  onSelfChange,
  meetup,
  onMeetupChange,
  credibility,
  onCredibilityChange,
  includeSelf,
  onIncludeSelfChange,
  partner,
  onPartnerChange,
  onPartnerReset,
  addScenario,
}: Props) {
  const [probabilityText, setProbabilityText] = useState(() =>
    toPercentText(meetup.probabilityPerCandidate),
  );
  const [copiedPartner, setCopiedPartner] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const partnerEstimate = useMemo(() => computeEstimate(dataset, partner), [dataset, partner]);
  const income = useMemo(() => incomePosition(dataset, self), [dataset, self]);
  const height = useMemo(() => heightPosition(dataset, self), [dataset, self]);
  const never = useMemo(() => neverMarriedShare(dataset, self), [dataset, self]);

  // 年収条件だけの人口比（年齢・婚姻・地域を広げた推計）。信頼性分析の q の初期値。
  const incomeOnlyEstimate = useMemo(
    () =>
      computeEstimate(dataset, {
        sex: partner.sex,
        ageFrom: 0,
        ageTo: 14,
        prefectures: ["00000"],
        maritals: ["any"],
        incomeMin: partner.incomeMin,
        incomeMax: partner.incomeMax,
        heightMin: 0,
        heightMax: 0,
      }),
    [dataset, partner.sex, partner.incomeMin, partner.incomeMax],
  );

  const defaultQ =
    incomeOnlyEstimate.complete && incomeOnlyEstimate.base > 0
      ? incomeOnlyEstimate.matched / incomeOnlyEstimate.base
      : null;
  const effectiveQ = credibility.q ?? defaultQ;

  const scenario = useMemo(() => {
    return computeMeetupScenario({
      ...meetup,
      months: self.months,
    });
  }, [meetup, self.months]);

  const credibilityResult = useMemo(
    () => computeCredibility({ ...credibility, q: credibility.enabled ? effectiveQ : credibility.q }),
    [credibility, effectiveQ],
  );
  const scenarioProbability = meetup.probabilityPerCandidate;
  const comparison = useMemo(
    () =>
      compareScenarios(
        scenario.n,
        Number.isFinite(scenarioProbability) ? scenarioProbability : null,
        credibilityResult.available ? credibilityResult.r : null,
      ),
    [scenario.n, scenarioProbability, credibilityResult],
  );
  const sensitivity = useMemo(
    () =>
      credibilitySensitivity(
        { ...credibility, q: credibility.enabled ? effectiveQ : credibility.q },
        scenario.n,
        Number.isFinite(scenarioProbability) ? scenarioProbability : null,
      ),
    [credibility, effectiveQ, scenario.n, scenarioProbability],
  );

  const update = (patch: Partial<SelfProfile>) => onSelfChange({ ...self, ...patch });

  const copy = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt("このURLをコピーしてください", text);
    }
    onDone();
  };

  const copyPartnerUrl = async () => {
    await copy(currentUrl(partner, [], { mode: "simulator" }), () => {
      setCopiedPartner(true);
      window.setTimeout(() => setCopiedPartner(false), 2000);
    });
  };

  const copySelfUrl = async () => {
    await copy(
      currentUrl(partner, [], {
        mode: "simulator",
        self,
        meetup,
        credibility,
        includeSelf: true,
      }),
      () => {
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2000);
      },
    );
  };

  const payload = () => {
    const credibilityExport: CredibilityExport | null = credibility.enabled
      ? {
          enabled: true,
          q: credibilityResult.q,
          falsePositive: credibility.falsePositive,
          sensitivity: credibility.sensitivity,
          r: credibilityResult.r,
          nonMatchShare: credibilityResult.nonMatchShare,
          available: credibilityResult.available,
          reason: credibilityResult.reason ?? null,
          sensitivityTable: sensitivity,
          comparison: comparison.available
            ? {
                n: comparison.n,
                p: comparison.p,
                genuineCandidates: comparison.genuineCandidates,
                base: comparison.base,
                corrected: comparison.corrected,
              }
            : null,
        }
      : null;
    return buildSimulatorPayload({
      dataset,
      estimate: partnerEstimate,
      scenarios: [],
      shareUrl: null,
      self: {
        sex: self.sex,
        age: self.age,
        prefecture: self.prefecture,
        income: self.income,
        height: self.height,
        marital: self.marital,
        months: self.months,
      },
      positions: {
        income: {
          kind: income.kind,
          percentile: income.percentile,
          headline: income.headline,
          detail: income.detail,
          denominator: income.denominator,
          source: income.source,
        },
        height: {
          kind: height.kind,
          percentile: height.percentile,
          headline: height.headline,
          detail: height.detail,
          denominator: height.denominator,
          source: height.source,
        },
        neverMarried: { available: never.available, share: never.share, base: never.base },
      },
      meetup: {
        meetingsPerMonth: meetup.meetingsPerMonth,
        months: self.months,
        probabilityPerCandidate: Number.isFinite(scenarioProbability) ? scenarioProbability : null,
        n: scenario.n,
        probability: scenario.probability,
        available: scenario.available,
        reason: scenario.reason ?? null,
        warnings: scenario.warnings,
      },
      credibility: credibilityExport,
    });
  };

  const copyMarkdown = async () => {
    const text = toMarkdown(payload());
    try {
      await navigator.clipboard.writeText(text);
      setExportStatus("Markdown をコピーしました（自分の条件を含みます）");
    } catch {
      setExportStatus("コピーできませんでした。ダウンロードをお試しください。");
    }
  };

  const download = (format: "md" | "json") => {
    const data = payload();
    if (format === "md") {
      downloadText("brutal-filter-simulator.md", toMarkdown(data), "text/markdown");
    } else {
      downloadText("brutal-filter-simulator.json", toJson(data), "application/json");
    }
    setExportStatus("ファイルを保存しました（自分の条件を含みます）");
  };

  const resetSelf = () =>
    onSelfChange({
      sex: self.sex,
      age: self.age,
      prefecture: null,
      income: null,
      height: null,
      marital: null,
      months: null,
    });

  return (
    <section className="report simulator" aria-labelledby="sim-heading">
      <div className="report-head">
        <h2 id="sim-heading">婚活シミュレーター</h2>
        <p className="report-lede">
          社会人になってから、交際相手・配偶者のいない状態で新しく相手を探す場合を想定した参考画面です。
          性別と年齢だけが必須で、ほかの項目は未指定のままでも使えます。入力内容はこのブラウザの中だけで計算し、
          共有URLや画像には既定では入れません。
        </p>
      </div>

      <div className="url-state">
        <p>
          <span className="url-state-label">URL</span>
          相手の条件は変更すると自動でURLに反映されます。自分の条件と出会いの設定は、下のスイッチをオンにしたときだけ含めます。
        </p>
        <label className="field field-check">
          <input
            type="checkbox"
            checked={includeSelf}
            onChange={(event) => onIncludeSelfChange(event.target.checked)}
          />
          <span>自分の条件と出会いの設定もURLに含める</span>
        </label>
      </div>

      <div className="sim-layout">
        <form className="sim-self" aria-labelledby="sim-self-heading">
          <h3 id="sim-self-heading">あなたの条件</h3>

          <div className="sim-grid">
            <label className="field">
              <span className="field-label">性別（必須）</span>
              <select
                aria-label="自分の性別"
                value={self.sex}
                onChange={(event) => update({ sex: event.target.value as SelfProfile["sex"] })}
              >
                <option value="male">男性</option>
                <option value="female">女性</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">年齢（必須）</span>
              <select
                aria-label="自分の年齢"
                value={self.age}
                onChange={(event) => update({ age: Number(event.target.value) })}
              >
                {yearOptions().map((age) => (
                  <option key={age} value={age}>
                    {age}歳
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">居住都道府県</span>
              <select
                aria-label="自分の居住都道府県"
                value={self.prefecture ?? ""}
                onChange={(event) =>
                  update({ prefecture: event.target.value === "" ? null : event.target.value })
                }
              >
                <option value="">未指定（全国の統計）</option>
                {prefectures
                  .filter((prefecture) => prefecture.code !== "00000")
                  .map((prefecture) => (
                    <option key={prefecture.code} value={prefecture.code}>
                      {prefecture.label}
                    </option>
                  ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">年収</span>
              <select
                aria-label="自分の年収"
                value={self.income === null ? "" : String(self.income)}
                onChange={(event) =>
                  update({ income: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">未指定</option>
                <option value="0">収入なし</option>
                {SELF_INCOME_CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {value.toLocaleString("ja-JP")}万円
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">身長</span>
              <select
                aria-label="自分の身長"
                value={self.height === null ? "" : String(self.height)}
                onChange={(event) =>
                  update({ height: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">未指定</option>
                {HEIGHT_CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {value}cm
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">婚姻歴</span>
              <select
                aria-label="自分の婚姻歴"
                value={self.marital ?? ""}
                onChange={(event) =>
                  update({
                    marital:
                      event.target.value === "" ? null : (event.target.value as SelfProfile["marital"]),
                  })
                }
              >
                <option value="">未指定</option>
                {SELF_MARITAL_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">婚活期間</span>
              <select
                aria-label="婚活期間"
                value={self.months === null ? "" : String(self.months)}
                onChange={(event) =>
                  update({ months: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">未設定</option>
                {MONTH_OPTIONS.map((months) => (
                  <option key={months} value={months}>
                    {months === 0 ? "0か月" : `${months}か月`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button type="button" className="text-button" onClick={resetSelf}>
            任意項目をすべて未指定に戻す
          </button>

          <p className="field-note">
            婚姻歴の「未婚」は、一度も結婚していない状態を指します。未指定の項目は 0 や平均値で埋めません。
            入力内容は保存されません（再読み込みで消えます）。
          </p>
          <p className="sim-boundary">
            婚活の対象は配偶者のいない人に限るため、相手の条件から「有配偶」は外しています。自分が有配偶の場合はこの画面の対象外です。
          </p>
        </form>

        <div className="sim-partner">
          <FilterPanel
            conditions={partner}
            onChange={onPartnerChange}
            onReset={onPartnerReset}
            title="相手の希望条件"
            headingId="sim-filters-heading"
            excludeMarried
          />
        </div>
      </div>

      <div className="sim-result">
        <ResultCard
          dataset={dataset}
          estimate={partnerEstimate}
          copied={copiedPartner}
          onCopyUrl={() => void copyPartnerUrl()}
          onDownloadPoster={() => addScenario(partner)}
          primaryLabel="比較に追加"
        />
        <p className="field-note">
          ここでの URL は相手の希望条件だけを含みます（自分の属性は含みません）。「比較に追加」は相手の条件を比較用に保存します。
        </p>
      </div>

      <h3 className="report-subhead">統計の上でのあなたの位置</h3>
      <div className="position-grid">
        <article className="position-card">
          <p className="position-eyebrow">
            年収<span className={`kind kind-${income.kind}`}>{KIND_LABEL[income.kind]}</span>
          </p>
          <p className="position-headline">{income.headline}</p>
          <p className="position-detail">{income.detail}</p>
          {income.reason ? <p className="position-reason">{income.reason}</p> : null}
          {income.denominator !== "—" ? (
            <p className="position-meta">分母: {income.denominator}</p>
          ) : null}
          {income.source !== "—" ? <p className="position-meta">出典: {income.source}</p> : null}
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            身長<span className={`kind kind-${height.kind}`}>{KIND_LABEL[height.kind]}</span>
          </p>
          <p className="position-headline">{height.headline}</p>
          <p className="position-detail">{height.detail}</p>
          {height.reason ? <p className="position-reason">{height.reason}</p> : null}
          {height.source !== "—" ? <p className="position-meta">出典: {height.source}</p> : null}
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            同年代の未婚率<span className="kind kind-measured">実測</span>
          </p>
          <p className="position-headline">
            {never.available && never.share !== null ? formatPercentage(never.share * 100) : "算出不可"}
          </p>
          <p className="position-detail">
            {self.prefecture ? "同じ都道府県" : "全国"}・同性・同じ年齢階級の人口のうち、未婚の人の割合です。
            「相手がいない」「結婚する気がない」とは限りません。
          </p>
          {never.available ? (
            <p className="position-meta">
              母数: {formatJapaneseCount(never.base)}人（令和2年国勢調査 第5表・{self.prefecture ? "都道府県" : "全国"}）
            </p>
          ) : (
            <p className="position-reason">{never.reason}</p>
          )}
        </article>
      </div>
      <p className="field-note">
        これらは分布の上での位置であって、個人の魅力・選ばれやすさ・結婚できる確率ではありません。
        年収は有業者の所得階級が判明している人の分布、身長は平均と標準偏差からの正規近似です。
        未指定の項目は分析せず、0 として扱いません。
      </p>

      <h3 className="report-subhead">参考情報</h3>
      <ul className="reference-list">
        {REFERENCE_ITEMS.map((item) => (
          <li key={item.id}>
            <p className="reference-title">
              {item.title}
              <span className={`kind kind-${item.status}`}>算出不可</span>
            </p>
            <p className="position-detail">{item.detail}</p>
            <p className="position-meta">
              出典: <a href={item.url} target="_blank" rel="noreferrer noopener">{item.source}</a>
            </p>
          </li>
        ))}
      </ul>

      <h3 className="report-subhead">出会いと成立のシナリオ（仮定）</h3>
      <div className="solver-controls scenario-controls">
        <label className="field">
          <span className="field-label">月間の新しい出会い人数</span>
          <input
            type="number"
            min={0}
            step={1}
            value={meetup.meetingsPerMonth}
            onChange={(event) => onMeetupChange({ ...meetup, meetingsPerMonth: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span className="field-label">候補者1人あたりの成立確率（仮定）</span>
          <div className="percent-input">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              placeholder="未設定"
              value={probabilityText}
              onChange={(event) => {
                setProbabilityText(event.target.value);
                onMeetupChange({
                  ...meetup,
                  probabilityPerCandidate: percentToNumber(event.target.value),
                });
              }}
            />
            <span>%</span>
          </div>
        </label>
        <p className="field-note">
          成立確率は公的統計から自動的に決めません。未設定のあいだは結果を出しません。
          例として使う場合も、個人の実測値ではなく仮の値です。
        </p>
      </div>

      <div className="scenario-result" aria-live="polite">
        {scenario.available && scenario.probability !== null ? (
          <>
            <p className="statement scenario-statement">
              婚活期間 {self.months}か月・月{meetup.meetingsPerMonth}人の出会いを仮定すると、
              候補者 <span className="figure">{scenario.n}<span className="figure-unit">人</span></span>、
              期間内の成立確率（シナリオ）は{" "}
              <span className="figure">{(scenario.probability * 100).toFixed(1)}<span className="figure-unit">%</span></span>
              です。
            </p>
            <p className="field-note">
              計算式: 1 − (1 − p)^n。p は候補者1人あたりの成立確率（仮定）、n は期間内の候補者数です。
            </p>
          </>
        ) : (
          <p className="scenario-unavailable">
            {scenario.reason ?? "条件が未設定のため算出しません。"}
          </p>
        )}
        <ul className="scenario-warnings">
          {scenario.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      </div>

      <h3 className="report-subhead">プロフィール信頼性を考慮する（任意）</h3>
      <div className="credibility-panel">
        <label className="field field-check">
          <input
            type="checkbox"
            checked={credibility.enabled}
            onChange={(event) => onCredibilityChange({ ...credibility, enabled: event.target.checked })}
          />
          <span>条件に合うという申告のうち、条件非適合が混ざる割合を見積もる</span>
        </label>
        <p className="field-note">
          特定の個人が虚偽を申告しているかを判定するものではありません。条件に合わない人が「合う」と申告する確率 f と、
          合う人が「合う」と申告する確率 s を置いて、自称適合者に占める真正な適合者の割合を計算します。
        </p>

        {credibility.enabled ? (
          <>
            <div className="solver-controls">
              <label className="field">
                <span className="field-label">真正適合率 q（母集団）</span>
                <div className="percent-input">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    placeholder={defaultQ === null ? "未設定" : toPercentText(defaultQ)}
                    value={credibility.q === null ? "" : toPercentText(credibility.q)}
                    onChange={(event) =>
                      onCredibilityChange({ ...credibility, q: percentToNumber(event.target.value) })
                    }
                  />
                  <span>%</span>
                </div>
                <span className="field-note">
                  空欄なら、相手の年収条件に当てはまる人の全国・15歳以上の割合（{defaultQ === null ? "算出不可" : formatPercentage(defaultQ * 100)}）を使います。
                  婚活市場の実測値ではなく、人口比です。
                </span>
              </label>
              <label className="field">
                <span className="field-label">偽陽性率 f（条件外の申告）</span>
                <div className="percent-input">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    placeholder="未設定"
                    value={toPercentText(credibility.falsePositive)}
                    onChange={(event) =>
                      onCredibilityChange({ ...credibility, falsePositive: percentToNumber(event.target.value) })
                    }
                  />
                  <span>%</span>
                </div>
              </label>
              <label className="field">
                <span className="field-label">感度 s（条件内の申告）</span>
                <div className="percent-input">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={toPercentText(credibility.sensitivity)}
                    onChange={(event) =>
                      onCredibilityChange({ ...credibility, sensitivity: percentToNumber(event.target.value) })
                    }
                  />
                  <span>%</span>
                </div>
              </label>
            </div>

            <div className="credibility-result" aria-live="polite">
              {credibilityResult.available && credibilityResult.r !== null ? (
                <>
                  <p className="statement scenario-statement">
                    自称適合者のうち、真正に適合する人は{" "}
                    <span className="figure">{(credibilityResult.r * 100).toFixed(1)}<span className="figure-unit">%</span></span>
                    （条件非適合の申告 {(Math.max(0, credibilityResult.nonMatchShare ?? 0) * 100).toFixed(1)}%）
                  </p>
                  <p className="field-note">計算式: r = q × s / (q × s + (1 − q) × f)</p>
                  {comparison.available && comparison.base !== null && comparison.corrected !== null ? (
                    <table className="data-table text-first credibility-table">
                      <thead>
                        <tr>
                          <th scope="col">項目</th>
                          <th scope="col">補正前</th>
                          <th scope="col">補正後</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row">自称適合者の候補者数</th>
                          <td>{scenario.n}人</td>
                          <td>{comparison.genuineCandidates === null ? "算出不可" : `${Math.round(comparison.genuineCandidates)}人`}</td>
                        </tr>
                        <tr>
                          <th scope="row">成立シナリオ</th>
                          <td>{(comparison.base * 100).toFixed(1)}%</td>
                          <td>{(comparison.corrected * 100).toFixed(1)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <p className="scenario-unavailable">{comparison.reason ?? "比較には成立確率の入力が必要です。"}</p>
                  )}
                </>
              ) : (
                <p className="scenario-unavailable">{credibilityResult.reason ?? "入力が未設定です。"}</p>
              )}
            </div>

            <table className="data-table text-first credibility-table">
              <caption>偽陽性率を変えたときの感度（例示であり実測値ではありません）</caption>
              <thead>
                <tr>
                  <th scope="col">f</th>
                  {sensitivity.map((row) => (
                    <th key={row.f} scope="col">{(row.f * 100).toFixed(0)}%</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">真正適合率 r</th>
                  {sensitivity.map((row) => (
                    <td key={row.f}>{row.r === null ? "—" : `${(row.r * 100).toFixed(1)}%`}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">補正後の成立シナリオ</th>
                  {sensitivity.map((row) => (
                    <td key={row.f}>{row.corrected === null ? "—" : `${(row.corrected * 100).toFixed(1)}%`}</td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="field-note">
              人口比を婚活市場に当てはめる際の選択バイアス、申告・出会いの偏り、重複、相互選択、交際から入籍までの時間、
              独立試行という単純化は反映していません。条件非適合と意図的な虚偽は同じではありません。
            </p>
          </>
        ) : null}
      </div>

      <ResearchPanel self={self} partnerEstimate={partnerEstimate} />

      <div className="share-panel">
        <h3 className="report-subhead">この画面を共有する</h3>
        <div className="export-actions">
          <button type="button" className="primary-button" onClick={() => void copyPartnerUrl()}>
            {copiedPartner ? "コピーしました" : "相手の条件のURLをコピー"}
          </button>
        </div>
        <p className="field-note">
          {includeSelf
            ? "いまのURLには、自分の条件と出会いの設定も含まれています。URLはブラウザの履歴やアクセスログに残ることがあるため、共有先に注意してください。"
            : "いまのURLには、相手の条件だけが入っています。自分の条件も含めるには、画面上部の「自分の条件と出会いの設定もURLに含める」をオンにしてください。"}
        </p>
        {includeSelf ? (
          <div className="export-actions">
            <button type="button" className="ghost-button" onClick={() => void copySelfUrl()}>
              {copiedShare ? "コピーしました" : "自分の入力を含むURLをコピー"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="export-panel">
        <p className="export-warning">{PERSONAL_DATA_WARNING}</p>
        <div className="export-actions">
          <button type="button" className="primary-button" onClick={() => void copyMarkdown()}>
            Markdown をコピー
          </button>
          <button type="button" className="ghost-button" onClick={() => download("md")}>
            .md で保存
          </button>
          <button type="button" className="ghost-button" onClick={() => download("json")}>
            .json で保存
          </button>
        </div>
        {exportStatus ? <p className="export-status" role="status">{exportStatus}</p> : null}
      </div>

      <p className="field-note">
        {self.prefecture ? self.prefecture : "全国"}・{self.age}歳
        {self.marital ? `・${SELF_MARITAL_CHOICES.find((choice) => choice.value === self.marital)?.label ?? ""}` : "・婚姻歴未指定"}
        の前提で表示しています。身長の選択肢は 150〜190cm です。
      </p>
    </section>
  );
}
