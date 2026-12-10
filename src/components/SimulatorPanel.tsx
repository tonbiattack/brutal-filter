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
  credibilityBaseRate,
} from "../engine/simulator";
import type { PosterTheme } from "../engine/poster";
import { currentUrl } from "../engine/url";
import type { Conditions, Dataset } from "../engine/types";
import { useI18n } from "../i18n";
import { FilterPanel } from "./FilterPanel";
import { ResultCard } from "./ResultCard";
import { ResearchPanel } from "./ResearchPanel";
import { LiveBar } from "./LiveBar";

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
const KIND_LABEL_EN: Record<string, string> = {
  measured: "measured",
  assumed: "assumed (normal approx.)",
  unavailable: "unavailable",
  unspecified: "not specified",
};
const SELF_MARITAL_EN: Record<string, string> = {
  never: "Never married",
  divorced: "Divorced",
  widowed: "Widowed",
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
  const { lang, tr, pref, fmtInt } = useI18n();
  const en = lang === "en";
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
  const defaultQ = useMemo(() => credibilityBaseRate(dataset, partner), [dataset, partner]);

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
      window.prompt(en ? "Copy this URL" : "このURLをコピーしてください", text);
    }
    onDone();
  };

  const copyPartnerUrl = async () => {
    await copy(currentUrl(partner, [], { mode: "simulator" }), () => {
      setCopiedPartner(true);
      window.setTimeout(() => setCopiedPartner(false), 2000);
    });
  };

  const copyCurrentUrl = async () => {
    await copy(
      currentUrl(partner, [], {
        mode: "simulator",
        self,
        meetup,
        credibility,
        includeSelf,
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
      shareUrl: currentUrl(partner, [], {
        mode: "simulator",
        self,
        meetup,
        credibility,
        includeSelf,
      }),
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
      setExportStatus(
        en
          ? "Markdown copied (includes your attributes)"
          : "Markdown をコピーしました（自分の条件を含みます）",
      );
    } catch {
      setExportStatus(
        en
          ? "Could not copy. Try downloading instead."
          : "コピーできませんでした。ダウンロードをお試しください。",
      );
    }
  };

  const download = (format: "md" | "json") => {
    const data = payload();
    if (format === "md") {
      downloadText("brutal-filter-simulator.md", toMarkdown(data), "text/markdown");
    } else {
      downloadText("brutal-filter-simulator.json", toJson(data), "application/json");
    }
    setExportStatus(
      en
        ? "File saved (includes your attributes)"
        : "ファイルを保存しました（自分の条件を含みます）",
    );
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

  const kindLabel = (kind: string) => (en ? KIND_LABEL_EN[kind] ?? kind : KIND_LABEL[kind] ?? kind);
  const optionMarital = (choice: { value: string; label: string }) =>
    en ? SELF_MARITAL_EN[choice.value] ?? choice.label : choice.label;
  const incomeOption = (value: number) =>
    en ? `¥${(value / 100).toFixed(value % 100 === 0 ? 0 : 1)}M` : `${value.toLocaleString("ja-JP")}万円`;

  return (
    <section className="report simulator" aria-labelledby="sim-heading">
      <LiveBar estimate={partnerEstimate} />
      <div className="report-head">
        <h2 id="sim-heading">{en ? "Marriage simulator" : "婚活シミュレーター"}</h2>
        <p className="report-lede">
          {en
            ? "A reference view for looking for a partner after starting work, as someone without a partner or spouse. Only sex and age are required; other fields can stay blank. Inputs are calculated in this browser only, and the share URL includes your attributes (you can exclude them). Shared images never include them."
            : "社会人になってから、交際相手・配偶者のいない状態で新しく相手を探す場合を想定した参考画面です。性別と年齢だけが必須で、ほかの項目は未指定のままでも使えます。入力内容はこのブラウザの中だけで計算し、共有URLには自分の条件も含まれます（外すこともできます）。共有画像には入れません。"}
        </p>
      </div>

      <div className="url-state">
        <p>
          <span className="url-state-label">URL</span>
          {en
            ? "Partner filters are added to the URL automatically. Your attributes and meeting settings are also included (turn the switch below off to exclude them)."
            : "相手の条件は変更すると自動でURLに反映されます。自分の条件と出会いの設定もURLに含めます（下のスイッチで外せます）。"}
        </p>
        <label className="field field-check">
          <input
            type="checkbox"
            checked={includeSelf}
            onChange={(event) => onIncludeSelfChange(event.target.checked)}
          />
          <span>
            {en
              ? "Include my attributes and meeting settings in the URL (on by default)"
              : "自分の条件と出会いの設定もURLに含める（既定でオン）"}
          </span>
        </label>
      </div>

      <div className="sim-layout">
        <form className="sim-self" aria-labelledby="sim-self-heading">
          <h3 id="sim-self-heading">{en ? "Your attributes" : "あなたの条件"}</h3>

          <div className="sim-grid">
            <label className="field">
              <span className="field-label">{en ? "Sex (required)" : "性別（必須）"}</span>
              <select
                aria-label={en ? "Your sex" : "自分の性別"}
                value={self.sex}
                onChange={(event) => update({ sex: event.target.value as SelfProfile["sex"] })}
              >
                <option value="male">{en ? "Male" : "男性"}</option>
                <option value="female">{en ? "Female" : "女性"}</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Age (required)" : "年齢（必須）"}</span>
              <select
                aria-label={en ? "Your age" : "自分の年齢"}
                value={self.age}
                onChange={(event) => update({ age: Number(event.target.value) })}
              >
                {yearOptions().map((age) => (
                  <option key={age} value={age}>
                    {en ? String(age) : `${age}歳`}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Prefecture" : "居住都道府県"}</span>
              <select
                aria-label={en ? "Your prefecture" : "自分の居住都道府県"}
                value={self.prefecture ?? ""}
                onChange={(event) =>
                  update({ prefecture: event.target.value === "" ? null : event.target.value })
                }
              >
                <option value="">{en ? "Not specified (national statistics)" : "未指定（全国の統計）"}</option>
                {prefectures
                  .filter((prefecture) => prefecture.code !== "00000")
                  .map((prefecture) => (
                    <option key={prefecture.code} value={prefecture.code}>
                      {pref(prefecture.code)}
                    </option>
                  ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Income" : "年収"}</span>
              <select
                aria-label={en ? "Your income" : "自分の年収"}
                value={self.income === null ? "" : String(self.income)}
                onChange={(event) =>
                  update({ income: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">{en ? "Not specified" : "未指定"}</option>
                <option value="0">{en ? "No income" : "収入なし"}</option>
                {SELF_INCOME_CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {incomeOption(value)}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Height" : "身長"}</span>
              <select
                aria-label={en ? "Your height" : "自分の身長"}
                value={self.height === null ? "" : String(self.height)}
                onChange={(event) =>
                  update({ height: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">{en ? "Not specified" : "未指定"}</option>
                {HEIGHT_CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {value}cm
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Marital status" : "婚姻歴"}</span>
              <select
                aria-label={en ? "Your marital status" : "自分の婚姻歴"}
                value={self.marital ?? ""}
                onChange={(event) =>
                  update({
                    marital:
                      event.target.value === "" ? null : (event.target.value as SelfProfile["marital"]),
                  })
                }
              >
                <option value="">{en ? "Not specified" : "未指定"}</option>
                {SELF_MARITAL_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {optionMarital(choice)}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">{en ? "Search period" : "婚活期間"}</span>
              <select
                aria-label={en ? "Search period" : "婚活期間"}
                value={self.months === null ? "" : String(self.months)}
                onChange={(event) =>
                  update({ months: event.target.value === "" ? null : Number(event.target.value) })
                }
              >
                <option value="">{en ? "Not set" : "未設定"}</option>
                {MONTH_OPTIONS.map((months) => (
                  <option key={months} value={months}>
                    {en ? `${months} months` : months === 0 ? "0か月" : `${months}か月`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button type="button" className="text-button" onClick={resetSelf}>
            {en ? "Reset optional fields" : "任意項目をすべて未指定に戻す"}
          </button>

          <p className="field-note">
            {en
              ? "“Never married” means never married. Unspecified fields are not filled with 0 or the average. Inputs are not saved (they disappear on reload)."
              : "婚姻歴の「未婚」は、一度も結婚していない状態を指します。未指定の項目は 0 や平均値で埋めません。入力内容は保存されません（再読み込みで消えます）。"}
          </p>
          <p className="sim-boundary">
            {en
              ? "Because the search targets single people, “married” is excluded from partner filters. If you are married, this screen does not apply to you."
              : "婚活の対象は配偶者のいない人に限るため、相手の条件から「有配偶」は外しています。自分が有配偶の場合はこの画面の対象外です。"}
          </p>
        </form>

        <div className="sim-partner">
          <FilterPanel
            conditions={partner}
            onChange={onPartnerChange}
            onReset={onPartnerReset}
            title={en ? "Partner preferences" : "相手の希望条件"}
            headingId="sim-filters-heading"
            excludeMarried
          />
        </div>
      </div>

      <div className="sim-result">
        <ResultCard
          dataset={dataset}
          estimate={partnerEstimate}
          shareUrl={currentUrl(partner, [], { mode: "simulator" })}
          copied={copiedPartner}
          onCopyUrl={() => void copyPartnerUrl()}
          onDownloadPoster={() => addScenario(partner)}
          primaryLabel={en ? "Add to comparison" : "比較に追加"}
        />
        <p className="field-note">
          {en
            ? "The URL here includes partner filters only (not your attributes). “Add to comparison” saves the partner filters for comparison."
            : "ここでの URL は相手の希望条件だけを含みます（自分の属性は含みません）。「比較に追加」は相手の条件を比較用に保存します。"}
        </p>
      </div>

      <h3 className="report-subhead">{en ? "Where you stand statistically" : "統計の上でのあなたの位置"}</h3>
      {en ? (
        <p className="field-note">
          Statistical detail text in this section is provided in Japanese only.
        </p>
      ) : null}
      <div className="position-grid" lang={en ? "ja" : undefined}>
        <article className="position-card">
          <p className="position-eyebrow">
            {en ? "Income" : "年収"}
            <span className={`kind kind-${income.kind}`}>{kindLabel(income.kind)}</span>
          </p>
          <p className="position-headline">{income.headline}</p>
          <p className="position-detail">{income.detail}</p>
          {income.reason ? <p className="position-reason">{income.reason}</p> : null}
          {income.denominator !== "—" ? (
            <p className="position-meta">
              {en ? "Denominator" : "分母"}: {income.denominator}
            </p>
          ) : null}
          {income.source !== "—" ? (
            <p className="position-meta">
              {en ? "Source" : "出典"}: {income.source}
            </p>
          ) : null}
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            {en ? "Height" : "身長"}
            <span className={`kind kind-${height.kind}`}>{kindLabel(height.kind)}</span>
          </p>
          <p className="position-headline">{height.headline}</p>
          <p className="position-detail">{height.detail}</p>
          {height.reason ? <p className="position-reason">{height.reason}</p> : null}
          {height.source !== "—" ? (
            <p className="position-meta">
              {en ? "Source" : "出典"}: {height.source}
            </p>
          ) : null}
        </article>

        <article className="position-card">
          <p className="position-eyebrow">
            {en ? "Never-married share, same age" : "同年代の未婚率"}
            <span className="kind kind-measured">{en ? "measured" : "実測"}</span>
          </p>
          <p className="position-headline">
            {never.available && never.share !== null ? formatPercentage(never.share * 100) : tr("算出不可")}
          </p>
          <p className="position-detail">
            {en
              ? "Share of never-married people among the same sex and age class in the same prefecture (or nationally). It does not mean they have no partner or do not want to marry."
              : "同じ都道府県・同性・同じ年齢階級の人口のうち、未婚の人の割合です。「相手がいない」「結婚する気がない」とは限りません。"}
          </p>
          {never.available ? (
            <p className="position-meta">
              {en ? "Base" : "母数"}: {en ? fmtInt(never.base) : formatJapaneseCount(never.base)}
              {en ? " people" : "人"}
            </p>
          ) : (
            <p className="position-reason">{never.reason}</p>
          )}
        </article>
      </div>
      <p className="field-note">
        {en
          ? "These are positions within a distribution, not a person's attractiveness, desirability, or chance of marrying. Income uses the income-class distribution of employed people; height uses a normal approximation from mean and standard deviation. Unspecified fields are not analysed or treated as zero."
          : "これらは分布の上での位置であって、個人の魅力・選ばれやすさ・結婚できる確率ではありません。年収は有業者の所得階級が判明している人の分布、身長は平均と標準偏差からの正規近似です。未指定の項目は分析せず、0 として扱いません。"}
      </p>

      <h3 className="report-subhead">{en ? "Reference" : "参考情報"}</h3>
      <ul className="reference-list" lang={en ? "ja" : undefined}>
        {REFERENCE_ITEMS.map((item) => (
          <li key={item.id}>
            <p className="reference-title">
              {item.title}
              <span className={`kind kind-${item.status}`}>{kindLabel(item.status)}</span>
            </p>
            <p className="position-detail">{item.detail}</p>
            <p className="position-meta">
              {en ? "Source" : "出典"}:{" "}
              <a href={item.url} target="_blank" rel="noreferrer noopener">
                {item.source}
              </a>
            </p>
          </li>
        ))}
      </ul>

      <h3 className="report-subhead">
        {en ? "Meeting and match scenario (assumptions)" : "出会いと成立のシナリオ（仮定）"}
      </h3>
      <div className="solver-controls scenario-controls">
        <label className="field">
          <span className="field-label">{en ? "New meetings per month" : "月間の新しい出会い人数"}</span>
          <input
            type="number"
            min={0}
            step={1}
            value={meetup.meetingsPerMonth}
            onChange={(event) => onMeetupChange({ ...meetup, meetingsPerMonth: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span className="field-label">
            {en ? "Match probability per candidate (assumption)" : "候補者1人あたりの成立確率（仮定）"}
          </span>
          <div className="percent-input">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              placeholder={en ? "Not set" : "未設定"}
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
          {en
            ? "The match probability is not derived from official statistics. No result is shown while it is unset. If you use an example value, it is a placeholder, not a personal measurement."
            : "成立確率は公的統計から自動的に決めません。未設定のあいだは結果を出しません。例として使う場合も、個人の実測値ではなく仮の値です。"}
        </p>
      </div>

      <div className="scenario-result" aria-live="polite">
        {scenario.available && scenario.probability !== null ? (
          <>
            <p className="statement scenario-statement">
              {en ? (
                <>
                  Assuming {self.months} months of searching and {meetup.meetingsPerMonth} new meetings a
                  month, there are <span className="figure">{scenario.n}<span className="figure-unit"> people</span></span>{" "}
                  and the probability of a match within the period (scenario) is{" "}
                  <span className="figure">{(scenario.probability * 100).toFixed(1)}<span className="figure-unit">%</span></span>.
                </>
              ) : (
                <>
                  婚活期間 {self.months}か月・月{meetup.meetingsPerMonth}人の出会いを仮定すると、
                  候補者 <span className="figure">{scenario.n}<span className="figure-unit">人</span></span>、
                  期間内の成立確率（シナリオ）は{" "}
                  <span className="figure">{(scenario.probability * 100).toFixed(1)}<span className="figure-unit">%</span></span>
                  です。
                </>
              )}
            </p>
            <p className="field-note">
              {en
                ? "Formula: 1 − (1 − p)^n, where p is the assumed match probability per candidate and n is the number of candidates in the period."
                : "計算式: 1 − (1 − p)^n。p は候補者1人あたりの成立確率（仮定）、n は期間内の候補者数です。"}
            </p>
          </>
        ) : (
          <p className="scenario-unavailable" lang={en ? "ja" : undefined}>
            {scenario.reason ?? (en ? "Not calculated because the conditions are unset." : "条件が未設定のため算出しません。")}
          </p>
        )}
        <ul className="scenario-warnings" lang={en ? "ja" : undefined}>
          {scenario.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      </div>

      <h3 className="report-subhead">
        {en ? "Adjust for profile credibility (optional)" : "プロフィール信頼性を考慮する（任意）"}
      </h3>
      <div className="credibility-panel">
        <label className="field field-check">
          <input
            type="checkbox"
            checked={credibility.enabled}
            onChange={(event) => onCredibilityChange({ ...credibility, enabled: event.target.checked })}
          />
          <span>
            {en
              ? "Estimate the share of people who claim to match the filters but do not"
              : "条件に合うという申告のうち、条件非適合が混ざる割合を見積もる"}
          </span>
        </label>
        <p className="field-note">
          {en
            ? "This does not judge whether a specific person is lying. It sets f (probability that a non-matching person claims to match) and s (probability that a matching person claims to match), then computes the share of genuine matches among self-reported matches."
            : "特定の個人が虚偽を申告しているかを判定するものではありません。条件に合わない人が「合う」と申告する確率 f と、合う人が「合う」と申告する確率 s を置いて、自称適合者に占める真正な適合者の割合を計算します。"}
        </p>

        {credibility.enabled ? (
          <>
            <div className="solver-controls">
              <label className="field">
                <span className="field-label">
                  {en ? "Genuine match rate q (population)" : "真正適合率 q（母集団）"}
                </span>
                <div className="percent-input">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    placeholder={defaultQ === null ? (en ? "Not set" : "未設定") : toPercentText(defaultQ)}
                    value={credibility.q === null ? "" : toPercentText(credibility.q)}
                    onChange={(event) =>
                      onCredibilityChange({ ...credibility, q: percentToNumber(event.target.value) })
                    }
                  />
                  <span>%</span>
                </div>
                <span className="field-note">
                  {en
                    ? "If blank, the share of people matching the partner's age, location and marital filters who also meet the income filter is used"
                    : "空欄なら、相手の条件（年齢・地域・婚姻歴）に当てはまる人のうち、年収条件も満たす人の割合"}
                  {defaultQ === null ? (en ? " (unavailable)" : "（算出不可）") : en ? ` (${formatPercentage(defaultQ * 100)})` : `（${formatPercentage(defaultQ * 100)}）`}
                  {en ? ". This is a population ratio, not a measured dating-market value." : "を使います。婚活市場の実測値ではなく、人口比です。"}
                </span>
              </label>
              <label className="field">
                <span className="field-label">
                  {en ? "False positive rate f (claims outside the filters)" : "偽陽性率 f（条件外の申告）"}
                </span>
                <div className="percent-input">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    placeholder={en ? "Not set" : "未設定"}
                    value={toPercentText(credibility.falsePositive)}
                    onChange={(event) =>
                      onCredibilityChange({ ...credibility, falsePositive: percentToNumber(event.target.value) })
                    }
                  />
                  <span>%</span>
                </div>
              </label>
              <label className="field">
                <span className="field-label">
                  {en ? "Sensitivity s (claims inside the filters)" : "感度 s（条件内の申告）"}
                </span>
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
                    {en ? (
                      <>
                        Of self-reported matches,{" "}
                        <span className="figure">
                          {(credibilityResult.r * 100).toFixed(1)}
                          <span className="figure-unit">%</span>
                        </span>{" "}
                        genuinely match (non-matching claims{" "}
                        {(Math.max(0, credibilityResult.nonMatchShare ?? 0) * 100).toFixed(1)}%)
                      </>
                    ) : (
                      <>
                        自称適合者のうち、真正に適合する人は{" "}
                        <span className="figure">{(credibilityResult.r * 100).toFixed(1)}<span className="figure-unit">%</span></span>
                        （条件非適合の申告 {(Math.max(0, credibilityResult.nonMatchShare ?? 0) * 100).toFixed(1)}%）
                      </>
                    )}
                  </p>
                  <p className="field-note">
                    {en ? "Formula: r = q × s / (q × s + (1 − q) × f)" : "計算式: r = q × s / (q × s + (1 − q) × f)"}
                  </p>
                  {comparison.available && comparison.base !== null && comparison.corrected !== null ? (
                    <table className="data-table text-first credibility-table">
                      <thead>
                        <tr>
                          <th scope="col">{en ? "Item" : "項目"}</th>
                          <th scope="col">{en ? "Before adjustment" : "補正前"}</th>
                          <th scope="col">{en ? "After adjustment" : "補正後"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row">{en ? "Self-reported candidates" : "自称適合者の候補者数"}</th>
                          <td>
                            {en ? `${scenario.n} people` : `${scenario.n}人`}
                          </td>
                          <td>
                            {comparison.genuineCandidates === null
                              ? tr("算出不可")
                              : en
                                ? `${Math.round(comparison.genuineCandidates)} people`
                                : `${Math.round(comparison.genuineCandidates)}人`}
                          </td>
                        </tr>
                        <tr>
                          <th scope="row">{en ? "Match scenario" : "成立シナリオ"}</th>
                          <td>{(comparison.base * 100).toFixed(1)}%</td>
                          <td>{(comparison.corrected * 100).toFixed(1)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <p className="scenario-unavailable">
                      {comparison.reason ??
                        (en ? "A match probability is needed to compare." : "比較には成立確率の入力が必要です。")}
                    </p>
                  )}
                </>
              ) : (
                <p className="scenario-unavailable">
                  {credibilityResult.reason ?? (en ? "The inputs are unset." : "入力が未設定です。")}
                </p>
              )}
            </div>

            <table className="data-table text-first credibility-table">
              <caption>
                {en
                  ? "Sensitivity to the false positive rate (illustrative, not measured)"
                  : "偽陽性率を変えたときの感度（例示であり実測値ではありません）"}
              </caption>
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
                  <th scope="row">{en ? "Genuine match rate r" : "真正適合率 r"}</th>
                  {sensitivity.map((row) => (
                    <td key={row.f}>{row.r === null ? "—" : `${(row.r * 100).toFixed(1)}%`}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">{en ? "Adjusted match scenario" : "補正後の成立シナリオ"}</th>
                  {sensitivity.map((row) => (
                    <td key={row.f}>{row.corrected === null ? "—" : `${(row.corrected * 100).toFixed(1)}%`}</td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="field-note">
              {en
                ? "This does not model selection bias when applying population ratios to a dating market, reporting or meeting bias, duplication, mutual selection, time from dating to marriage, or the simplification of independent trials. Non-matching and deliberate falsehood are not the same."
                : "人口比を婚活市場に当てはめる際の選択バイアス、申告・出会いの偏り、重複、相互選択、交際から入籍までの時間、独立試行という単純化は反映していません。条件非適合と意図的な虚偽は同じではありません。"}
            </p>
          </>
        ) : null}
      </div>

      <ResearchPanel self={self} partnerEstimate={partnerEstimate} />

      <div className="share-panel">
        <h3 className="report-subhead">{en ? "Share this screen" : "この画面を共有する"}</h3>
        <p className="field-note">
          {en
            ? "When sharing, use a link that does not include your attributes. The address-bar URL includes them by default so a reload returns to the same screen."
            : "共有するときは、自分の条件を含まないリンクを使ってください。アドレスバーの URL は、再読み込みで同じ画面に戻れるよう、既定で自分の条件を含みます。"}
        </p>
        <div className="export-actions">
          <button type="button" className="primary-button" onClick={() => void copyPartnerUrl()}>
            {copiedPartner
              ? en
                ? "Copied"
                : "コピーしました"
              : en
                ? "Copy share link (without me)"
                : "共有用リンクをコピー（自分を含めない）"}
          </button>
          <button type="button" className="ghost-button" onClick={() => void copyCurrentUrl()}>
            {copiedShare ? (en ? "Copied" : "コピーしました") : en ? "Copy this screen's URL" : "この画面のURLをコピー"}
          </button>
        </div>
        <p className="field-note">
          {includeSelf
            ? en
              ? "The current URL includes your attributes. If you do not want to hand your input to the recipient, use the share link above."
              : "いまの URL には自分の条件も入っています。共有相手に自分の入力を渡したくないときは、上の「共有用リンク」を使ってください。"
            : en
              ? "Your attributes are not in the current URL (the switch at the top is off)."
              : "いまの URL に自分の条件は入っていません（画面上部のスイッチがオフ）。"}
        </p>
      </div>

      <div className="export-panel">
        <p className="export-warning">
          {en
            ? "The exported file contains your attributes. Treat it as personal information and do not upload it anywhere."
            : PERSONAL_DATA_WARNING}
        </p>
        <div className="export-actions">
          <button type="button" className="primary-button" onClick={() => void copyMarkdown()}>
            {en ? "Copy Markdown" : "Markdown をコピー"}
          </button>
          <button type="button" className="ghost-button" onClick={() => download("md")}>
            {en ? "Save .md" : ".md で保存"}
          </button>
          <button type="button" className="ghost-button" onClick={() => download("json")}>
            {en ? "Save .json" : ".json で保存"}
          </button>
        </div>
        {exportStatus ? <p className="export-status" role="status">{exportStatus}</p> : null}
      </div>

      <p className="field-note">
        {en
          ? `Shown for ${self.prefecture ? pref(self.prefecture) : "all Japan"}, age ${self.age}${
              self.marital
                ? `, ${SELF_MARITAL_EN[self.marital] ?? "marital status specified"}`
                : ", marital status not specified"
            }. Height choices are 150–190cm.`
          : `${self.prefecture ? self.prefecture : "全国"}・${self.age}歳${
              self.marital
                ? `・${SELF_MARITAL_CHOICES.find((choice) => choice.value === self.marital)?.label ?? ""}`
                : "・婚姻歴未指定"
            }の前提で表示しています。身長の選択肢は 150〜190cm です。`}
      </p>
    </section>
  );
}
