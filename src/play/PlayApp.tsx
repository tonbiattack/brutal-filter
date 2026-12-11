import { useEffect, useMemo, useRef, useState } from "react";
import { dataset } from "../engine/dataset";
import { computeEstimate } from "../engine/estimate";
import { formatJapaneseCount } from "../engine/format";
import { DEFAULT_CONDITIONS } from "../engine/url";
import type { Conditions, Sex } from "../engine/types";
import {
  formatPercentile,
  formatProbability,
  formatYears,
  histogram,
  matchModel,
  runOneLife,
  simulateLives,
  specPosition,
  type Assumptions,
} from "./model";
import { relaxOptions, SCENARIOS } from "./relax";
import { downloadPlayCard, renderPlayCard } from "./share";
import { DEFAULT_ASSUMPTIONS, parsePlay, playUrl } from "./url";
import "./play.css";

const initial = parsePlay(window.location.search);

const num = (value: number) => value.toLocaleString("ja-JP");

function ageRangeLabel(fromLabel: string, toLabel: string): string {
  const start = fromLabel.match(/^(\d+)/)?.[1];
  const all = toLabel.match(/\d+/g);
  const end = all ? all[all.length - 1] : undefined;
  if (start && end) {
    return start === end ? toLabel : `${start}〜${end}歳`;
  }
  return fromLabel === toLabel ? fromLabel : `${fromLabel}〜${toLabel}`;
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span className="slider-head">
        <span>{label}</span>
        <output>{display}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function PlayApp() {
  const [partner, setPartner] = useState<Conditions>(
    () => initial?.partner ?? { ...DEFAULT_CONDITIONS, maritals: ["never"] },
  );
  const [assumptions, setAssumptions] = useState<Assumptions>(
    () => initial?.assumptions ?? DEFAULT_ASSUMPTIONS,
  );
  const [selfSex, setSelfSex] = useState<Sex>("female");
  const [selfAge, setSelfAge] = useState(2);
  const [selfIncome, setSelfIncome] = useState(500);
  const [selfHeight, setSelfHeight] = useState(160);
  const [view, setView] = useState<"distribution" | "life">("distribution");
  const [seed, setSeed] = useState(20261209);
  const [lifeSeed, setLifeSeed] = useState(20261210);

  const estimate = useMemo(() => computeEstimate(dataset, partner), [partner]);
  const model = useMemo(() => matchModel(estimate, assumptions), [estimate, assumptions]);
  const simulation = useMemo(
    () =>
      model
        ? simulateLives(model, assumptions, { trials: 10000, seed })
        : null,
    [model, assumptions, seed],
  );
  const relaxed = useMemo(
    () =>
      relaxOptions(partner).map((option) => {
        const next = computeEstimate(dataset, option.conditions);
        const nextModel = matchModel(next, assumptions);
        return { ...option, probability: nextModel ? nextModel.withinWindow : null };
      }),
    [partner, assumptions],
  );
  const bins = useMemo(
    () => (simulation ? histogram(simulation, assumptions.years) : []),
    [simulation, assumptions.years],
  );
  const life = useMemo(
    () => (model ? runOneLife(model, assumptions, lifeSeed) : null),
    [model, assumptions, lifeSeed],
  );
  const position = useMemo(
    () =>
      specPosition(
        dataset,
        selfSex,
        dataset.meta.ageClasses[selfAge]?.code ?? "20_24",
        selfIncome,
        selfHeight,
      ),
    [selfSex, selfAge, selfIncome, selfHeight],
  );

  const patch = (values: Partial<Conditions>) =>
    setPartner((current) => ({ ...current, ...values }));

  const patchAssumptions = (values: Partial<Assumptions>) =>
    setAssumptions((current) => ({ ...current, ...values }));

  const cardRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => playUrl(partner, assumptions), [partner, assumptions]);

  useEffect(() => {
    history.replaceState(null, "", shareUrl);
  }, [shareUrl]);

  const cardLabels = useMemo(() => {
    const region = partner.prefectures.find((code) => code !== "00000");
    const regionLabel = region
      ? dataset.meta.prefectures.find((prefecture) => prefecture.code === region)?.label ?? ""
      : "";
    return {
      sexLabel: partner.sex === "male" ? "男性" : "女性",
      ageLabel: ageRangeLabel(
        dataset.meta.ageClasses[partner.ageFrom].label,
        dataset.meta.ageClasses[partner.ageTo].label,
      ),
      incomeLabel:
        partner.incomeMin > 0
          ? dataset.meta.incomeClasses.find((income) => income.min === partner.incomeMin)?.label ??
            `${partner.incomeMin}万円以上`
          : "",
      regionLabel,
    };
  }, [partner]);

  useEffect(() => {
    if (!cardRef.current || !model) return;
    renderPlayCard(cardRef.current, {
      sexLabel: cardLabels.sexLabel,
      ageLabel: cardLabels.ageLabel,
      incomeLabel: cardLabels.incomeLabel,
      heightLabel: cardLabels.regionLabel,
      assumptions,
      model,
      url: shareUrl,
    });
  }, [cardLabels, assumptions, model, shareUrl]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const mainUrl = useMemo(() => {
    const params = new URLSearchParams({
      s: partner.sex,
      a: `${partner.ageFrom}-${partner.ageTo}`,
      p: partner.prefectures.join(","),
      i: String(partner.incomeMin),
    });
    return `../?${params.toString()}`;
  }, [partner]);

  return (
    <div className="play-shell">
      <header className="play-top">
        <a className="play-brand" href="../">
          BRUTAL FILTER
        </a>
        <span className="play-badge">PLAY</span>
        <a className="play-back" href="../">
          本編（人口推計）へ
        </a>
      </header>

      <main>
        <section className="play-hero">
          <p className="play-kicker">娯楽版・仮定の試算</p>
          <h1>
            出会える確率を、
            <br />
            好きな仮定で。
          </h1>
          <p className="play-warning">
            ここに出る確率は、下の仮定から計算した数字です。実測でも、統計から導いた値でもありません。
            分母（条件に合う人の数）だけが公表統計にもとづきます。
          </p>
        </section>

        <div className="play-grid">
          <section className="play-card">
            <h2>相手の条件</h2>

            <div className="play-field">
              <span className="play-label">性別</span>
              <div className="segmented compact">
                {(["male", "female"] as Sex[]).map((sex) => (
                  <button
                    key={sex}
                    type="button"
                    className={partner.sex === sex ? "is-active" : ""}
                    onClick={() => patch({ sex })}
                  >
                    {sex === "male" ? "男性" : "女性"}
                  </button>
                ))}
              </div>
            </div>

            <div className="play-field">
              <span className="play-label">年齢</span>
              <div className="play-two">
                <select
                  value={partner.ageFrom}
                  onChange={(event) =>
                    patch({
                      ageFrom: Number(event.target.value),
                      ageTo: Math.max(Number(event.target.value), partner.ageTo),
                    })
                  }
                >
                  {dataset.meta.ageClasses.map((age, index) => (
                    <option key={age.code} value={index}>
                      {age.label}
                    </option>
                  ))}
                </select>
                <span className="play-tilde">〜</span>
                <select
                  value={partner.ageTo}
                  onChange={(event) => patch({ ageTo: Number(event.target.value) })}
                >
                  {dataset.meta.ageClasses.map((age, index) => (
                    <option key={age.code} value={index} disabled={index < partner.ageFrom}>
                      {age.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="play-field">
              <span className="play-label">都道府県</span>
              <select
                value={partner.prefectures[0] ?? "00000"}
                onChange={(event) => patch({ prefectures: [event.target.value] })}
              >
                {dataset.meta.prefectures.map((prefecture) => (
                  <option key={prefecture.code} value={prefecture.code}>
                    {prefecture.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="play-field">
              <span className="play-label">年収</span>
              <select
                value={partner.incomeMin}
                onChange={(event) => patch({ incomeMin: Number(event.target.value) })}
              >
                <option value={0}>条件なし</option>
                {dataset.meta.incomeClasses
                  .filter((income) => income.min > 0)
                  .map((income) => (
                    <option key={income.code} value={income.min}>
                      {income.label}
                    </option>
                  ))}
              </select>
            </div>

            <p className="play-pool">
              条件に合う人 <strong>{formatJapaneseCount(estimate.matched)}</strong>人
              <span className="play-muted">
                　（{formatJapaneseCount(estimate.base)}人中）
              </span>
            </p>
          </section>

          <section className="play-card">
            <h2>出会いの仮定</h2>
            <p className="play-muted">既定値は説明のための例で、実測に基づく値ではありません。</p>

            <div className="play-scenarios">
              <span className="play-label">出会い方のシナリオ（仮定のセット）</span>
              <div className="play-chips">
                {SCENARIOS.map((scenario) => {
                  const active =
                    assumptions.meetPerYear === scenario.meetPerYear &&
                    Math.abs(assumptions.acceptRate - scenario.acceptRate) < 1e-9;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      className={active ? "is-active" : ""}
                      title={scenario.note}
                      onClick={() =>
                        patchAssumptions({
                          meetPerYear: scenario.meetPerYear,
                          acceptRate: scenario.acceptRate,
                        })
                      }
                    >
                      {scenario.label}
                    </button>
                  );
                })}
              </div>
              <p className="play-muted">数字は実測ではなく、比較のための仮定です。選ぶと上の2つが置き換わります。</p>
            </div>

            <Slider
              label="1年に新しく知り合う人数"
              value={assumptions.meetPerYear}
              min={1}
              max={200}
              step={1}
              display={`${num(assumptions.meetPerYear)}人`}
              onChange={(meetPerYear) => patchAssumptions({ meetPerYear })}
            />
            <Slider
              label="相互に交際に至る割合"
              value={Math.round(assumptions.acceptRate * 100)}
              min={1}
              max={50}
              step={1}
              display={`${Math.round(assumptions.acceptRate * 100)}%`}
              onChange={(value) => patchAssumptions({ acceptRate: value / 100 })}
            />
            <Slider
              label="試算する期間"
              value={assumptions.years}
              min={1}
              max={10}
              step={1}
              display={`${assumptions.years}年`}
              onChange={(years) => patchAssumptions({ years })}
            />
          </section>
        </div>

        <section className="play-result" aria-live="polite">
          {model ? (
            <>
              <p className="play-result-label">
                {assumptions.years}年以内に、交際が成立する確率
              </p>
              <p className="play-result-number">
                {formatProbability(model.withinWindow)}
              </p>
              <p className="play-result-range">
                中央値 {formatYears(model.medianYears)}・期待 {formatYears(model.expectedYears)}
                　／　{assumptions.years}年で未成立 {formatProbability(model.unmatched)}
              </p>
              <p className="play-result-mini">
                1年 {formatProbability(model.within[1])}・3年{" "}
                {formatProbability(model.within[3])}・5年{" "}
                {formatProbability(model.within[5])}
              </p>
              <p className="play-result-math">
                年に{num(assumptions.meetPerYear)}人と知り合い、そのうち
                {Math.round(assumptions.acceptRate * 100)}%と相互に交際に至ると仮定。
                条件に合う人は出会いの母集団の{(model.share * 100).toFixed(1)}%。
                1回の出会いの成立確率 p = {(model.p * 100).toFixed(2)}%、
                {assumptions.years}年以内の確率 = 1−(1−p)^({num(assumptions.meetPerYear)}×
                {assumptions.years})。
              </p>
              <p className="play-result-disclaimer">
                これは実際の個人予測ではありません。下の仮定から計算した遊びの数字です。
                分布では、成立しなかった回も同じ図に並べています。
              </p>
            </>
          ) : (
            <p className="play-empty">
              この条件では分母を推計できません。条件をゆるめてください。
            </p>
          )}

          <ul className="play-legend" aria-label="数字の種類">
            <li>
              <span className="tag tag-estimate">統計推計</span>
              条件に合う人の数。国勢調査と就業構造基本調査から推計した値で、実測の全数ではありません。
            </li>
            <li>
              <span className="tag tag-assumption">あなたの仮定</span>
              知り合う人数・相互に交際に至る割合・期間。既定値は説明のための例で、実測に基づく値ではありません。
            </li>
            <li>
              <span className="tag tag-na">算出不可</span>
              表が公表されていない条件では推計しません。0 として扱いません。
            </li>
          </ul>
        </section>

        {model ? (
          <section className="play-relax">
            <h2>条件を1つゆるめると</h2>
            <p className="play-muted">
              出会いの仮定はそのままに、条件だけを1段階ゆるめた場合の
              {assumptions.years}年以内の確率。
            </p>
            <ul className="relax-list">
              <li className="is-base">
                <span>現在の条件</span>
                <strong>{formatProbability(model.withinWindow)}</strong>
              </li>
              {relaxed.map((option) => {
                const delta =
                  option.probability === null
                    ? null
                    : (option.probability - model.withinWindow) * 100;
                return (
                  <li key={option.id}>
                    <button type="button" onClick={() => setPartner(option.conditions)}>
                      <span className="relax-label">
                        {option.label}
                        <em>{option.detail}</em>
                      </span>
                      <strong>
                        {option.probability === null
                          ? "算出不可"
                          : formatProbability(option.probability)}
                      </strong>
                      {delta !== null && Math.abs(delta) >= 0.05 ? (
                        <em className="relax-delta">
                          {delta > 0 ? "+" : ""}
                          {delta.toFixed(1)}pt
                        </em>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="play-muted">
              押すとその条件を採用します。条件を広げると分母の人口も広がるため、確率が下がることもあります。動かしてもほぼ変わらない条件は、結果をあまり左右していません。
            </p>
          </section>
        ) : null}

        {model && simulation && life ? (
          <section className="play-explore">
            <div className="play-tabs" role="tablist" aria-label="結果の見方">
              <button
                type="button"
                role="tab"
                aria-selected={view === "distribution"}
                className={view === "distribution" ? "is-active" : ""}
                onClick={() => setView("distribution")}
              >
                1万回の分布
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "life"}
                className={view === "life" ? "is-active" : ""}
                onClick={() => setView("life")}
              >
                1回の人生
              </button>
            </div>

            {view === "distribution" ? (
              <div className="play-panel">
                <div className="play-panel-head">
                  <p className="play-muted">
                    10,000回の人生を引いた結果（シード {seed}）
                  </p>
                  <button
                    type="button"
                    className="play-reroll"
                    onClick={() => setSeed(Math.floor(Math.random() * 1_000_000_000))}
                  >
                    引き直す
                  </button>
                </div>
                <ul className="play-hist">
                  {bins.map((bin) => {
                    const share = bin.count / simulation.trials;
                    return (
                      <li key={bin.label} className={bin.label === "未成立" ? "is-miss" : ""}>
                        <span className="hist-label">{bin.label}</span>
                        <span className="hist-track">
                          <span
                            className="hist-bar"
                            style={{ width: `${Math.max(share * 100, share > 0 ? 0.6 : 0)}%` }}
                          />
                        </span>
                        <span className="hist-value">
                          {formatProbability(share)}
                          <em>（{num(bin.count)}回）</em>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="play-muted">
                  成立しなかった回も「未成立」として同じ図に並べています。成功した回だけで平均すると過大になるためです。
                </p>
              </div>
            ) : (
              <div className="play-panel">
                <div className="play-panel-head">
                  <p className="play-muted">1回分の人生（シード {lifeSeed}）</p>
                  <button
                    type="button"
                    className="play-reroll"
                    onClick={() => setLifeSeed(Math.floor(Math.random() * 1_000_000_000))}
                  >
                    別の人生を引く
                  </button>
                </div>
                {life.matchedYear !== null ? (
                  <p className="life-verdict">
                    交際成立: {formatYears(life.matchedYear)}（
                    {Math.ceil(life.matchedYear)}年目の途中）
                  </p>
                ) : (
                  <p className="life-verdict is-miss">
                    {assumptions.years}年間で成立なし。これも起こりうる結果です。
                  </p>
                )}
                <ol className="life-timeline">
                  {life.timeline.map((row) => (
                    <li key={row.year}>
                      <span className="life-year">{row.year}年目</span>
                      <span className="life-dots" aria-hidden="true">
                        {Array.from({ length: Math.min(row.meetings, 40) }, (_, index) => (
                          <i
                            key={index}
                            className={index < Math.min(row.hits, 40) ? "is-hit" : ""}
                          />
                        ))}
                      </span>
                      <span className="life-count">
                        <strong>{row.hits}人</strong>成立
                        <em>出会い {row.meetings}人</em>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="play-muted">
                  点1つが1人の出会い（最大40人まで表示）。色が付いた点が交際成立です。
                  1回の結果は偶然で大きく振れるので、分布と合わせて見てください。
                </p>
              </div>
            )}
          </section>
        ) : null}

        {model ? (
          <section className="play-share">
            <h2>結果カード</h2>
            <p className="play-muted">
              画像には相手の条件・出会いの仮定・結果だけを載せています。自分の年収や身長は入りません。
            </p>
            <canvas
              ref={cardRef}
              className="share-canvas"
              role="img"
              aria-label="相手の条件と確率をまとめた結果カード"
            />
            <div className="share-actions">
              <button
                type="button"
                className="play-reroll"
                onClick={() => cardRef.current && downloadPlayCard(cardRef.current)}
              >
                PNGで保存
              </button>
              <button type="button" className="play-reroll" onClick={copyLink}>
                {copied ? "コピーしました" : "この条件のURLをコピー"}
              </button>
            </div>
          </section>
        ) : null}

        <details className="play-definitions">
          <summary>この画面の定義と計算式</summary>
          <dl>
            <div>
              <dt>出会い</dt>
              <dd>
                1年に新しく知り合う人数。相手が条件に合うかどうかは問わない。知り合った相手のうち、条件に合う人の割合は「条件適合」で別に扱う。
              </dd>
            </div>
            <div>
              <dt>条件適合</dt>
              <dd>
                出会った相手が希望条件（性別・年齢・都道府県・年収）に当てはまる割合。分母は同じ性別・年齢・地域の人口全体で、公的統計から推計する。
              </dd>
            </div>
            <div>
              <dt>相互選択</dt>
              <dd>
                条件に合う相手と、相手からも交際を望まれること。この画面では「相互に交際に至る割合」1つにまとめて仮定する。連絡の継続と交際の承諾を別々の率にして掛けると二重計上になるため、分けていない。相手の選好は統計で公表されていないため、仮定の数字であり、実証的な相互適合分析ではない。
              </dd>
            </div>
            <div>
              <dt>交際</dt>
              <dd>相互に交際を望み、成立した状態。この画面では「出会って交際に至る」までを数え、結婚は扱わない。</dd>
            </div>
            <div>
              <dt>期間</dt>
              <dd>何年分を試算するか。年ごとの出会いは独立に起きると仮定し、同じ相手と複数回出会う場合は数えない。年の中では一様に起こるとみなし、成立までの月数も表示する。</dd>
            </div>
            <div>
              <dt>計算式</dt>
              <dd>
                1回の出会いの成立確率 p = 条件適合割合 × 相互選択の割合。1年の出会い n 人なら、T年以内に成立する確率は
                1−(1−p)^(nT)。期待年数は 1/(np)、中央値は log(0.5)/log(1−p)/n。
                分布と1回の人生は、この p で毎回の出会いを独立に抽選するシミュレーションで、乱数シードを固定すれば再現できる。
              </dd>
            </div>
          </dl>
        </details>

        <section className="play-card play-spec">
          <h2>あなたのスペックの位置（参考）</h2>
          <p className="play-muted">
            同年代の同性の中で、その年収・身長以上の人がどれくらいいるか。
            モテの実測ではなく、分布上の位置です。
          </p>

          <div className="play-grid play-grid-tight">
            <div className="play-field">
              <span className="play-label">性別</span>
              <div className="segmented compact">
                {(["male", "female"] as Sex[]).map((sex) => (
                  <button
                    key={sex}
                    type="button"
                    className={selfSex === sex ? "is-active" : ""}
                    onClick={() => setSelfSex(sex)}
                  >
                    {sex === "male" ? "男性" : "女性"}
                  </button>
                ))}
              </div>
            </div>
            <div className="play-field">
              <span className="play-label">年齢</span>
              <select value={selfAge} onChange={(event) => setSelfAge(Number(event.target.value))}>
                {dataset.meta.ageClasses.map((age, index) => (
                  <option key={age.code} value={index}>
                    {age.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="play-field">
              <span className="play-label">年収</span>
              <select
                value={selfIncome}
                onChange={(event) => setSelfIncome(Number(event.target.value))}
              >
                <option value={0}>収入なし</option>
                {dataset.meta.incomeClasses
                  .filter((income) => income.min > 0)
                  .map((income) => (
                    <option key={income.code} value={income.min}>
                      {income.label}
                    </option>
                  ))}
              </select>
            </div>
            <div className="play-field">
              <span className="play-label">身長</span>
              <input
                type="number"
                min={120}
                max={210}
                value={selfHeight}
                onChange={(event) => setSelfHeight(Number(event.target.value))}
              />
            </div>
          </div>

          <dl className="play-position">
            <div>
              <dt>年収 {selfIncome > 0 ? `${selfIncome}万円以上` : "—"}</dt>
              <dd>{formatPercentile(position.incomeShare)}</dd>
            </div>
            <div>
              <dt>身長 {selfHeight}cm以上</dt>
              <dd>{formatPercentile(position.heightShare)}</dd>
            </div>
            <div>
              <dt>両方（独立と仮定）</dt>
              <dd>{formatPercentile(position.bothShare)}</dd>
            </div>
          </dl>
        </section>

        <footer className="play-footer">
          <p>
            出典: 国勢調査 2020、就業構造基本調査 2022、国民健康・栄養調査 2024。
            確率の計算式と仮定はこのページ内に書いたとおりで、公的な推計ではありません。
          </p>
          <p>
            <a href={mainUrl}>本編で、条件に合う人の数を詳しく見る →</a>
          </p>
          <p>
            <a
              href="https://tonbiattack.github.io/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="他のアプリを見る（新しいタブで開きます）"
            >
              他のアプリを見る<span aria-hidden="true"> ↗</span>
            </a>
          </p>
        </footer>
      </main>
    </div>
  );
}





