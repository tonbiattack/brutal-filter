import { useMemo, useState } from "react";
import { REFERENCE_ITEMS } from "../data/reference";
import { INCOME_OPTIONS, prefectures, prefectureLabel } from "../engine/dataset";
import { computeEstimate } from "../engine/estimate";
import {
  buildSimulatorPayload,
  downloadText,
  PERSONAL_DATA_WARNING,
  toJson,
  toMarkdown,
} from "../engine/export";
import { formatJapaneseCount, formatPercentage } from "../engine/format";
import {
  computeMeetupScenario,
  DEFAULT_MEETUP,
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

interface Props {
  dataset: Dataset;
  self: SelfProfile;
  onSelfChange: (next: SelfProfile) => void;
  partner: Conditions;
  onPartnerChange: (next: Conditions) => void;
  onPartnerReset: () => void;
  theme: PosterTheme;
  addScenario: (next: Conditions) => void;
}

const MONTH_OPTIONS = [0, 3, 6, 12, 24, 36, 60];

const KIND_LABEL: Record<string, string> = {
  measured: "実測分布",
  assumed: "仮定（正規近似）",
  unavailable: "算出不可",
};

function yearOptions(): number[] {
  const values: number[] = [];
  for (let age = MIN_SELF_AGE; age <= MAX_SELF_AGE; age += 1) values.push(age);
  return values;
}

export function SimulatorPanel({
  dataset,
  self,
  onSelfChange,
  partner,
  onPartnerChange,
  onPartnerReset,
  addScenario,
}: Props) {
  const [probabilityText, setProbabilityText] = useState("");
  const [meetup, setMeetup] = useState<MeetupInputs>(DEFAULT_MEETUP);
  const [copied, setCopied] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const partnerEstimate = useMemo(() => computeEstimate(dataset, partner), [dataset, partner]);
  const income = useMemo(() => incomePosition(dataset, self), [dataset, self]);
  const height = useMemo(() => heightPosition(dataset, self), [dataset, self]);
  const never = useMemo(() => neverMarriedShare(dataset, self), [dataset, self]);

  const scenario = useMemo(() => {
    const trimmed = probabilityText.trim();
    const parsed = trimmed === "" ? null : Number(trimmed.replace("%", "")) / 100;
    const probability = parsed === null || Number.isNaN(parsed) ? null : parsed;
    return computeMeetupScenario({ ...meetup, months: self.months, probabilityPerCandidate: probability });
  }, [meetup, probabilityText, self.months]);

  const update = (patch: Partial<SelfProfile>) => onSelfChange({ ...self, ...patch });

  const copyPartnerUrl = async () => {
    const url = currentUrl(partner, []);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("このURLをコピーしてください（相手の条件のみ）", url);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const payload = () =>
    buildSimulatorPayload({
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
        probabilityPerCandidate:
          probabilityText.trim() === "" ? null : Number(probabilityText.replace("%", "")) / 100,
        n: scenario.n,
        probability: scenario.probability,
        available: scenario.available,
        reason: scenario.reason ?? null,
        warnings: scenario.warnings,
      },
    });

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
    setExportStatus(`ファイルを保存しました（自分の条件を含みます）`);
  };

  return (
    <section className="report simulator" aria-labelledby="sim-heading">
      <div className="report-head">
        <h2 id="sim-heading">婚活シミュレーター</h2>
        <p className="report-lede">
          社会人になってから、交際相手・配偶者のいない状態で新しく相手を探す場合を想定した参考画面です。
          入力した自分の属性はブラウザの中だけで使い、URL や共有画像には入れません。
        </p>
      </div>

      <div className="sim-layout">
        <form className="sim-self" aria-labelledby="sim-self-heading">
          <h3 id="sim-self-heading">あなたの条件</h3>

          <div className="sim-grid">
            <label className="field">
              <span className="field-label">性別</span>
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
              <span className="field-label">年齢</span>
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
                value={self.prefecture}
                onChange={(event) => update({ prefecture: event.target.value })}
              >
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
                value={self.income}
                onChange={(event) => update({ income: Number(event.target.value) })}
              >
                <option value={0}>収入なし</option>
                {INCOME_OPTIONS.filter((value) => value > 0).map((value) => (
                  <option key={value} value={value}>
                    {value}万円
                  </option>
                ))}
                <option value={1200}>1,200万円</option>
                <option value={1500}>1,500万円以上</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">身長</span>
              <select
                aria-label="自分の身長"
                value={self.height}
                onChange={(event) => update({ height: Number(event.target.value) })}
              >
                {Array.from({ length: 41 }, (_, index) => 150 + index).map((value) => (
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
                value={self.marital}
                onChange={(event) => update({ marital: event.target.value as SelfProfile["marital"] })}
              >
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
                value={self.months}
                onChange={(event) => update({ months: Number(event.target.value) })}
              >
                {MONTH_OPTIONS.map((months) => (
                  <option key={months} value={months}>
                    {months === 0 ? "未設定" : `${months}か月`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="field-note">
            婚姻歴の「未婚」は、一度も結婚していない状態を指します。
          ここで入力した内容は保存されません（再読み込みで消えます）。URL・画像・共有データには含めません。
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
          copied={copied}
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
          <p className="position-meta">分母: {income.denominator}</p>
          <p className="position-meta">出典: {income.source}</p>
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            身長<span className={`kind kind-${height.kind}`}>{KIND_LABEL[height.kind]}</span>
          </p>
          <p className="position-headline">{height.headline}</p>
          <p className="position-detail">{height.detail}</p>
          <p className="position-meta">分母: {height.denominator}</p>
          <p className="position-meta">出典: {height.source}</p>
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            同年代の未婚率<span className="kind kind-measured">実測</span>
          </p>
          <p className="position-headline">
            {never.available && never.share !== null ? formatPercentage(never.share * 100) : "算出不可"}
          </p>
          <p className="position-detail">
            同じ都道府県・性別・年齢階級の人口のうち、未婚の人の割合です。
            「相手がいない」「結婚する気がない」とは限りません。
          </p>
          {never.available ? (
            <p className="position-meta">
              母数: {formatJapaneseCount(never.base)}人（令和2年国勢調査 第5表）
            </p>
          ) : (
            <p className="position-reason">{never.reason}</p>
          )}
        </article>
      </div>
      <p className="field-note">
        これらは分布の上での位置であって、個人の魅力・選ばれやすさ・結婚できる確率ではありません。
        年収は有業者の所得階級が判明している人の分布、身長は平均と標準偏差からの正規近似です。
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
            onChange={(event) => setMeetup({ ...meetup, meetingsPerMonth: Number(event.target.value) })}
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
              onChange={(event) => setProbabilityText(event.target.value)}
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
        {prefectureLabel(self.prefecture)}・{self.age}歳・{self.marital === "never" ? "未婚" : self.marital === "widowed" ? "死別" : "離別"}の前提で表示しています。
        身長の選択肢は 150〜190cm です。
      </p>
    </section>
  );
}
