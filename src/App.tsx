import { useCallback, useEffect, useMemo, useState } from "react";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { ComparisonPanel } from "./components/ComparisonPanel";
import { ExportPanel } from "./components/ExportPanel";
import { FilterPanel } from "./components/FilterPanel";
import { HeatmapPanel } from "./components/HeatmapPanel";
import { RankingPanel } from "./components/RankingPanel";
import { ResultCard } from "./components/ResultCard";
import { HistoryPanel } from "./components/HistoryPanel";
import { SimulatorPanel } from "./components/SimulatorPanel";
import { LiveBar } from "./components/LiveBar";
import { dataset } from "./engine/dataset";
import { computeEstimate } from "./engine/estimate";
import { PRESETS } from "./engine/presets";
import { downloadPoster, type PosterTheme } from "./engine/poster";
import {
  currentUrl,
  DEFAULT_CONDITIONS,
  MAX_SCENARIOS,
  parseConditions,
  parseScenarioList,
  parseShareState,
  partnerConditionsFromSearch,
  type Scenario,
} from "./engine/url";
import { DEFAULT_SELF, type MeetupInputs, type SelfProfile } from "./engine/simulator";
import { DEFAULT_CREDIBILITY, type CredibilityInputs } from "./engine/credibility";
import type { Conditions } from "./engine/types";
import { readLanguage, useI18n } from "./i18n";

type Theme = PosterTheme;

const THEME_KEY = "brutal-filter-theme";
type Mode = "estimate" | "simulator";
const SCENARIO_KEY = "brutal-filter-scenarios";

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function initialScenarios(): Scenario[] {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = parseScenarioList(params);
  if (fromUrl.length > 0) return fromUrl;
  try {
    const raw = localStorage.getItem(SCENARIO_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_SCENARIOS)
      .map((item, index) => {
        const scenario = item as Partial<Scenario>;
        return {
          id: typeof scenario.id === "string" ? scenario.id : `local-${index}`,
          name: typeof scenario.name === "string" ? scenario.name : `条件${index + 1}`,
          conditions: { ...DEFAULT_CONDITIONS, ...(scenario.conditions ?? {}) },
        } satisfies Scenario;
      });
  } catch {
    return [];
  }
}

const INITIAL_SHARE = parseShareState(window.location.search);
/** URL 自体に含まれる比較条件の数。ブラウザ保存分と区別して案内を出す。 */
const URL_SCENARIO_COUNT = parseScenarioList(new URLSearchParams(window.location.search)).length;

export function App() {
  const { lang, setLang, tr } = useI18n();
  const [conditions, setConditions] = useState<Conditions>(() =>
    parseConditions(window.location.search),
  );
  const [scenarios, setScenarios] = useState<Scenario[]>(initialScenarios);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<Mode>(INITIAL_SHARE.mode);
  const [detail, setDetail] = useState(
    () => new URLSearchParams(window.location.search).get("detail") === "1",
  );
  const [self, setSelf] = useState<SelfProfile>(INITIAL_SHARE.self ?? DEFAULT_SELF);
  const [meetup, setMeetup] = useState<MeetupInputs>(INITIAL_SHARE.meetup);
  const [credibility, setCredibility] = useState<CredibilityInputs>(
    INITIAL_SHARE.credibility.enabled ? INITIAL_SHARE.credibility : DEFAULT_CREDIBILITY,
  );
  const [includeSelf, setIncludeSelf] = useState(INITIAL_SHARE.includeSelf);
  const [methodOpen, setMethodOpen] = useState(() => window.matchMedia("(min-width: 901px)").matches);
  const [partner, setPartner] = useState<Conditions>(() => {
    if (INITIAL_SHARE.mode === "simulator") {
      return partnerConditionsFromSearch(
        INITIAL_SHARE.conditions,
        new URLSearchParams(window.location.search).has("s"),
        INITIAL_SHARE.self?.sex ?? DEFAULT_SELF.sex,
      );
    }
    return {
      ...DEFAULT_CONDITIONS,
      maritals: ["never"],
      sex: INITIAL_SHARE.conditions.sex === "male" ? "female" : "male",
    };
  });

  const changePartner = useCallback((next: Conditions) => {
    // 婚活の相手に有配偶者は選べないため、常に取り除く
    const maritals = next.maritals.filter((marital) => marital !== "married");
    setPartner({ ...next, maritals: maritals.length > 0 ? maritals : ["any"] });
  }, []);

  const estimate = useMemo(() => computeEstimate(dataset, conditions), [conditions]);

  const addScenario = useCallback((next: Conditions) => {
    setScenarios((currentScenarios) =>
      currentScenarios.length >= MAX_SCENARIOS
        ? currentScenarios
        : [
            ...currentScenarios,
            {
              id: `s${Date.now()}`,
              name: `条件${currentScenarios.length + 1}`,
              conditions: { ...next },
            },
          ],
    );
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SCENARIO_KEY, JSON.stringify(scenarios));
    } catch {
      // 保存できない環境（プライベートモード等）ではURLだけに残す
    }
  }, [scenarios]);

  useEffect(() => {
    const next =
      mode === "estimate"
        ? currentUrl(conditions, scenarios, { mode: "estimate", detail })
        : currentUrl(partner, [], {
            mode: "simulator",
            self,
            meetup,
            credibility,
            includeSelf,
          });
    const currentMode = new URLSearchParams(window.location.search).get("mode") === "marriage" ? "simulator" : "estimate";
    const url = new URL(next, window.location.href);
    if (lang === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    const href = `${url.pathname}${url.search}`;
    if (currentMode !== mode) {
      window.history.pushState(null, "", href);
    } else {
      window.history.replaceState(null, "", href);
    }
  }, [conditions, scenarios, mode, partner, self, meetup, credibility, includeSelf, detail, lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === "en"
        ? "Brutal Filter — How many people in Japan match your filters?"
        : "Brutal Filter — 希望条件に合う人は、日本に何人いるか";
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute(
      "content",
      lang === "en"
        ? "Estimate how many people in Japan match your filters, using census and employment statistics."
        : "希望条件に当てはまる人が日本に何人いるかを、国勢調査と就業構造基本調査から推計するツール。",
    );
  }, [lang]);

  // ブラウザの戻る・進むでタブと条件を復元する
  useEffect(() => {
    const onPopState = () => {
      const state = parseShareState(window.location.search);
      setMode(state.mode);
      if (state.mode === "simulator") {
        setPartner(
          partnerConditionsFromSearch(
            state.conditions,
            new URLSearchParams(window.location.search).has("s"),
            (state.self ?? DEFAULT_SELF).sex,
          ),
        );
      } else {
        setConditions(state.conditions);
        setScenarios(state.scenarios);
      }
      setSelf(state.self ?? DEFAULT_SELF);
      setMeetup(state.meetup);
      setCredibility(state.credibility.enabled ? state.credibility : DEFAULT_CREDIBILITY);
      setIncludeSelf(state.includeSelf);
      setLang(readLanguage(window.location.search));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const copyUrl = useCallback(() => {
    const url = currentUrl(conditions, scenarios);
    const markCopied = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    };
    const fallback = () => {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        // クリップボードが使えない環境では、URL を選択状態のまま残す
        window.prompt("このURLをコピーしてください", url);
      }
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(markCopied, () => {
        fallback();
        markCopied();
      });
    } else {
      fallback();
      markCopied();
    }
  }, [conditions, scenarios]);

  const playHref = useMemo(() => {
    const params = new URLSearchParams({
      s: conditions.sex,
      a: `${conditions.ageFrom}-${conditions.ageTo}`,
    });
    const regions = conditions.prefectures.filter((code) => code !== "00000");
    if (regions.length > 0) params.set("p", regions.join(","));
    if (conditions.incomeMin > 0) params.set("i", String(conditions.incomeMin));
    return `./play/?${params.toString()}`;
  }, [conditions]);

  return (
    <div className="app">
      <header className="masthead">
        <span className="wordmark">BRUTAL FILTER</span>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? tr("ライトテーマに切り替える") : tr("ダークテーマに切り替える")}
        >
          {theme === "dark" ? tr("ライト") : tr("ダーク")}
        </button>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setLang(lang === "ja" ? "en" : "ja")}
          aria-label={tr("言語を切り替える")}
        >
          {lang === "ja" ? "EN" : "JA"}
        </button>
      </header>

      <nav className="tabs" aria-label={tr("表示モード")}>
        <button
          type="button"
          className={mode === "estimate" ? "tab is-active" : "tab"}
          aria-pressed={mode === "estimate"}
          onClick={() => setMode("estimate")}
        >
          {tr("人口推計")}
        </button>
        <button
          type="button"
          className={mode === "simulator" ? "tab is-active" : "tab"}
          aria-pressed={mode === "simulator"}
          onClick={() => setMode("simulator")}
        >
          {tr("婚活シミュレーター")}
        </button>
        <a className="tab tab-link" href={playHref}>
          Play<span className="tab-sub">{tr("出会いの確率")}</span>
        </a>
      </nav>

      {mode === "estimate" ? (
        <>
      <LiveBar estimate={estimate} />

      <section className="intro">
        <h1>{tr("希望条件に合う人は、日本に何人いるか")}</h1>
        <p className="lede">
          {tr("国勢調査と就業構造基本調査から、条件に当てはまる人の数を推計します。")}
          {lang === "en" ? " " : ""}
          {tr("数値は人口の推計であって、出会える人数や結婚できる確率ではありません。")}
        </p>
      </section>

      <div className="preset-row" aria-label={tr("条件の例")}>
        <span className="preset-label">{tr("すぐ試す")}</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="preset"
            title={preset.description}
            onClick={() => setConditions({ ...preset.conditions })}
          >
            {lang === "en" ? preset.labelEn : preset.label}
          </button>
        ))}
      </div>

      <nav className="section-nav" aria-label={tr("ページ内の目次")}>
        <a href="#result">{tr("推計結果")}</a>
        <a href="#analysis-heading">{tr("条件をゆるめる")}</a>
        {detail ? (
          <>
            <a href="#heatmap-heading">{tr("組み合わせ")}</a>
            <a href="#ranking-heading">{tr("都道府県")}</a>
            <a href="#compare">{tr("比較")}</a>
            <a href="#export-heading">{tr("書き出し")}</a>
          </>
        ) : null}
        <a href="#method-heading">{tr("推計の方法")}</a>
      </nav>

      {URL_SCENARIO_COUNT > 0 ? (
        <p className="scenario-banner">
          {tr("このURLには比較条件が")}{URL_SCENARIO_COUNT}{tr("件含まれています。")}
          <a href="#compare">{tr("比較表を見る")}</a>
        </p>
      ) : null}

      <main className="layout">
        <FilterPanel
          conditions={conditions}
          onChange={setConditions}
          onReset={() => setConditions(DEFAULT_CONDITIONS)}
        />
        <ResultCard
          dataset={dataset}
          estimate={estimate}
          shareUrl={currentUrl(conditions, scenarios)}
          copied={copied}
          onCopyUrl={copyUrl}
          onDownloadPoster={() => downloadPoster(estimate, theme)}
        />
      </main>

      <HistoryPanel
        dataset={dataset}
        conditions={conditions}
        onClearIncomeHeight={() => setConditions({ ...conditions, incomeMin: 0, incomeMax: 0, heightMin: 0, heightMax: 0 })}
      />

      <p className="play-cta">
        <a href={playHref}>{tr("この条件で、出会える確率を遊ぶ（Play版）")}→</a>
        <span className="play-cta-note">
          {tr("分母は同じ推計、確率は仮定からの計算です。")}
          {(conditions.heightMin ?? 0) > 0 ? tr("身長条件はPlay版では扱いません。") : ""}
        </span>
      </p>

      <AnalysisPanel
        dataset={dataset}
        conditions={conditions}
        onApply={setConditions}
        onSave={addScenario}
      />

      {detail ? (
        <>
          <div className="detail-close-row">
            <button type="button" className="detail-close" onClick={() => setDetail(false)}>
              {tr("詳しい分析を閉じる")}
            </button>
          </div>

          <HeatmapPanel dataset={dataset} conditions={conditions} onApply={setConditions} />

          <RankingPanel dataset={dataset} conditions={conditions} onApply={setConditions} />

          <ComparisonPanel
            dataset={dataset}
            current={conditions}
            scenarios={scenarios}
            maxScenarios={MAX_SCENARIOS}
            onAdd={() => addScenario(conditions)}
            onRemove={(id) => setScenarios((list) => list.filter((scenario) => scenario.id !== id))}
            onApply={(id) => {
              if (id === "current") return;
              const scenario = scenarios.find((item) => item.id === id);
              if (scenario) setConditions({ ...scenario.conditions });
            }}
          />

          <ExportPanel
            dataset={dataset}
            estimate={estimate}
            scenarios={scenarios}
            shareUrl={currentUrl(conditions, scenarios, { detail })}
          />
        </>
      ) : (
        <div className="detail-gate">
          <button type="button" className="detail-open" onClick={() => setDetail(true)}>
            {tr("詳しい分析を表示する")}
          </button>
          <p>
            {tr("組み合わせ・都道府県ランキング・条件セットの比較・書き出しは、必要なときに開けます。")}
            {tr("まずは条件と推計結果、条件をゆるめたときの変化から見てください。")}
          </p>
        </div>
      )}

      <section className="method" aria-labelledby="method-heading">
        <h2 id="method-heading">
          <button
            type="button"
            className="method-disclosure"
            aria-expanded={methodOpen}
            aria-controls="method-body"
            onClick={() => setMethodOpen((value) => !value)}
          >
            <span>{tr("推計の方法と限界")}</span>
            <span className="disclosure-mark" aria-hidden="true">
              {methodOpen ? "−" : "＋"}
            </span>
          </button>
        </h2>
        <div id="method-body" hidden={!methodOpen}>
        <ol className="notes">
          <li>
            <span>
              <strong>母数（実測）</strong>
              令和2年国勢調査 第5表の、性別・5歳階級・都道府県別・配偶関係別人口（15歳以上）。全国は「全国」行、都道府県は該当行を使い、複数選んだときは合計します。
            </span>
          </li>
          <li>
            <span>
              <strong>婚姻歴（実測）</strong>
              同じ第5表の配偶関係（未婚・有配偶・死別・離別）。複数選んだときは該当する区分を合計します。「こだわらない」は総数（配偶関係不詳を含む）です。
            </span>
          </li>
          <li>
            <span>
              <strong>年収（割合を適用）</strong>
              令和4年就業構造基本調査 第23表の、都道府県・性別・年齢階級・所得階級別の有業者数から「指定した範囲に入る」割合を出し、母数に掛けています。複数の都道府県を選んだときは、地域ごとの割合を掛けてから合計します（割合の単純平均はしません）。無業者は第1-3表から分母に加えます。所得不詳と無業者は「条件を満たさない」ものとして分母に残します（不詳を除いた値ではありません）。
            </span>
          </li>
          <li>
            <span>
              <strong>年収「指定なし」</strong>
              所得・就業状態では絞り込まず、婚姻歴までの人数をそのまま返します。所得分布が公表されていない年齢・都道府県でも、この条件なら算出できます。年収の上限だけを指定した場合も、範囲に入る所得階級の合計を使います。
            </span>
          </li>
          <li>
            <span>
              <strong>近似している点</strong>
              婚姻歴別の所得分布は「総数」と「未婚」しか公表されていないため、未婚は「うち未婚」、有配偶・死別・離別は「総数 − うち未婚」で導出した分布（配偶関係不詳を含む）で近似しています。婚姻区分ごとに人数を掛けてから合計します。所得の割合は都道府県別の表を使いますが、性別・年齢階級別の内訳であり、婚姻状況別の所得分布ではありません。また、就業構造基本調査の年齢区分は75歳以上で1区分のため、75〜79歳・80〜84歳・85歳以上には同じ割合を適用しています。
            </span>
          </li>
          <li>
            <span>
              <strong>統計年次のずれ</strong>
              人口は令和2年（2020年）国勢調査、所得の割合は令和4年（2022年）就業構造基本調査で、2年のずれがあります。どちらも執筆時点で公表されている最新の同種統計ですが、人口動態と所得分布の変化は反映していません。
            </span>
          </li>
          <li>
            <span>
              <strong>丸めと桁の読み方</strong>
              原表の人数は100人単位に丸められています。そのため表示する人数の下2桁は目安で、同じ条件でも原表の丸め方によって数百人単位で動き得ます。割合と「何人に1人」は、この丸めを含んだ推計値です。
            </span>
          </li>
          <li>
            <span>
              <strong>欠測・秘匿の扱い</strong>
              原表で「X」（秘匿）や空欄のセルは0人とみなさず、その年齢階級の所得推計を「算出不可」として扱います。「-」（調査は行ったが事実がない）だけを0人として扱います。算出不可の年齢が1つでも含まれる範囲では、年収を含む合計を出しません（母数と婚姻歴は実測値のまま表示します）。
            </span>
          </li>
          <li>
            <span>
              <strong>補正推計と理論上限</strong>
              「補正推計」は所得不詳者を既知の所得割合で按分した値、「理論上限」は不詳者が全員条件を満たすと仮定した値です。どちらもモデル内部の仮定に基づく参考値で、信頼区間でも母集団の厳密な上限でもありません。0件のときは「該当者なし」、データがないときは「算出不可」と表示し、両者を区別します。
            </span>
          </li>
          <li>
            <span>
              <strong>条件を1つ外すと</strong>
              いまの条件から1つだけ条件を外したときの人数を並べ、増加が最も大きい条件を「最も効いている」として示します。同時に外すと条件どうしが重なるため、それぞれの増加は単純には足せません。
            </span>
          </li>
          <li>
            <span>
              <strong>身長（参考）</strong>
              令和6年国民健康・栄養調査の性別・年齢階級別の平均値と標準偏差から、正規分布を仮定して「指定した範囲に入る」割合を出しています（例: 170cm以上、160cm以上175cm未満）。実測の身長分布ではなく、年収や婚姻歴との相関も考えていないため、参考の仮定シナリオとして扱ってください。平均値・標準偏差が公表されていない年齢階級が含まれる場合は、身長を含む合計を「算出不可」とし、0人とは表示しません。
            </span>
          </li>
          <li>
            <span>
              <strong>条件セットの比較</strong>
              保存した条件セット（最大3つ）と、いまの条件を並べて人数・母数・割合を比べます。母数が異なる条件どうしの差は、その条件だけの効果ではありません。保存内容はこのブラウザの localStorage とURL（scパラメータ）にだけ置き、サーバーには送りません。
            </span>
          </li>
          <li>
            <span>
              <strong>組み合わせで見る</strong>
              年収×身長、年収×年齢、身長×年齢の2軸で、ほかの条件を固定したままセルごとに推計します。年収・身長は指定した範囲の区間、年齢は5歳階級で区切ります。年収と身長は独立と仮定しており、実際の相関は反映していません。
            </span>
          </li>
          <li>
            <span>
              <strong>都道府県で見る</strong>
              いまの条件のまま47都道府県を個別に推計し、人数順または母数に占める割合順に並べます。母数が大きい地域ほど人数は多く出るため、どちらの順位を見るかを選んでください。地図は地方ごとのまとまりを示す概略図です。
            </span>
          </li>
          <li>
            <span>
              <strong>AI 分析用データ</strong>
              条件・推計・内訳・条件別の増加・感度分析・出典・注意を Markdown または JSON で書き出します。外部 AI への送信は行わず、内容を確認してから利用者が貼り付ける方式です。JSON は丸める前の計算値を含みます。
            </span>
          </li>
          <li>
            <span>
              <strong>恋人の有無</strong>
              性別・年齢・所得の交差で恋人の有無を公表している公的統計がないため、条件として提供していません。無理に推計すると根拠のない数字になるので、算出不可としています。
            </span>
          </li>
          </ol>
        </div>

        <h3>{tr("出典")}</h3>
        <ul className="sources">
          {dataset.sources.map((source) => (
            <li key={source.id}>
              <a href={source.url} target="_blank" rel="noreferrer noopener">
                {source.name}
              </a>
              <span className="source-meta">
                {source.publisher}・{source.surveyYear}・{source.page}
              </span>
              <span className="source-meta">{source.items}</span>
            </li>
          ))}
        </ul>
      </section>
        </>
      ) : (
        <SimulatorPanel
          dataset={dataset}
          self={self}
          onSelfChange={setSelf}
          meetup={meetup}
          onMeetupChange={setMeetup}
          credibility={credibility}
          onCredibilityChange={setCredibility}
          includeSelf={includeSelf}
          onIncludeSelfChange={setIncludeSelf}
          partner={partner}
          onPartnerChange={changePartner}
          onPartnerReset={() => setPartner({ ...DEFAULT_CONDITIONS, maritals: ["never"], sex: partner.sex })}
          theme={theme}
          addScenario={addScenario}
        />
      )}

      <footer className="app-footer">
        <p>
          {tr("本アプリは公的統計を基にした推計ツールです。特定の個人・属性を評価するものではなく、結婚や交際を保証するものでもありません。")}
        </p>
        <p className="footer-meta">
          {tr("データ生成")} {new Date(dataset.meta.generatedAt).toLocaleDateString(lang === "en" ? "en-US" : "ja-JP")}・MIT License
        </p>
        <p className="footer-meta">
          <a href="./guides/">{tr("特集: 条件別の推計を読む")} →</a>　
          <a href={playHref}>{tr("娯楽版: 出会える確率を試算する")} →</a>
        </p>
        <p className="footer-meta">
          <a
            href="https://tonbiattack.github.io/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={tr("他のアプリを見る（新しいタブで開きます）")}
          >
            {tr("他のアプリを見る")} <span aria-hidden="true">↗</span>
          </a>
        </p>
      </footer>
    </div>
  );
}


