import { useMemo, useState } from "react";
import { dataset } from "../engine/dataset";
import { computeEstimate } from "../engine/estimate";
import { formatJapaneseCount } from "../engine/format";
import { DEFAULT_CONDITIONS } from "../engine/url";
import type { Conditions, Sex } from "../engine/types";
import {
  formatPercentile,
  formatProbability,
  playProbability,
  specPosition,
  type Assumptions,
} from "./model";
import "./play.css";

const DEFAULT_ASSUMPTIONS: Assumptions = {
  meetPerYear: 30,
  contactRate: 0.3,
  dateRate: 0.1,
  years: 3,
};

const num = (value: number) => value.toLocaleString("ja-JP");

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
  const [partner, setPartner] = useState<Conditions>({
    ...DEFAULT_CONDITIONS,
    maritals: ["never"],
  });
  const [assumptions, setAssumptions] = useState<Assumptions>(DEFAULT_ASSUMPTIONS);
  const [selfSex, setSelfSex] = useState<Sex>("female");
  const [selfAge, setSelfAge] = useState(2);
  const [selfIncome, setSelfIncome] = useState(500);
  const [selfHeight, setSelfHeight] = useState(160);

  const estimate = useMemo(() => computeEstimate(dataset, partner), [partner]);
  const result = useMemo(
    () => playProbability(estimate, assumptions),
    [estimate, assumptions],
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
              label="連絡が続く割合"
              value={Math.round(assumptions.contactRate * 100)}
              min={1}
              max={100}
              step={1}
              display={`${Math.round(assumptions.contactRate * 100)}%`}
              onChange={(value) => patchAssumptions({ contactRate: value / 100 })}
            />
            <Slider
              label="交際に至る割合"
              value={Math.round(assumptions.dateRate * 100)}
              min={1}
              max={80}
              step={1}
              display={`${Math.round(assumptions.dateRate * 100)}%`}
              onChange={(value) => patchAssumptions({ dateRate: value / 100 })}
            />
            <Slider
              label="試算する期間"
              value={assumptions.years}
              min={1}
              max={5}
              step={1}
              display={`${assumptions.years}年`}
              onChange={(years) => patchAssumptions({ years })}
            />
          </section>
        </div>

        <section className="play-result" aria-live="polite">
          {result ? (
            <>
              <p className="play-result-label">
                {assumptions.years}年で、条件に合う相手と出会える確率
              </p>
              <p className="play-result-number">
                {formatProbability(result.probability)}
              </p>
              <p className="play-result-range">
                仮定を弱めると {formatProbability(result.low)}、強めると{" "}
                {formatProbability(result.high)}
              </p>
              <p className="play-result-math">
                年に{num(assumptions.meetPerYear)}人と知り合い、
                {Math.round(assumptions.contactRate * 100)}%と連絡が続き、
                {Math.round(assumptions.dateRate * 100)}%と交際に至ると仮定。
                条件に合う人は出会いの母集団の{(result.share * 100).toFixed(1)}%。
                出会いは独立に起きると仮定して 1−exp(−λ×{assumptions.years}) で計算。
              </p>
              <p className="play-result-disclaimer">
                これは実際の個人予測ではありません。下の仮定から計算した遊びの数字です。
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
              知り合う人数・連絡が続く割合・交際に至る割合・期間。既定値は説明のための例で、実測に基づく値ではありません。
            </li>
            <li>
              <span className="tag tag-na">算出不可</span>
              表が公表されていない条件では推計しません。0 として扱いません。
            </li>
          </ul>
        </section>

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
                条件に合う相手と、相手からも選ばれること。この画面では「連絡が続く割合」と「交際に至る割合」の積で表す。相手の選好は統計で公表されていないため、仮定の数字であり、実証的な相互適合分析ではない。
              </dd>
            </div>
            <div>
              <dt>交際</dt>
              <dd>連絡が続き、交際に至った状態。この画面では「出会って交際に至る」までを数え、結婚は扱わない。</dd>
            </div>
            <div>
              <dt>期間</dt>
              <dd>何年分を試算するか。年ごとの出会いは独立に起きると仮定し、同じ相手と複数回出会う場合は数えない。</dd>
            </div>
            <div>
              <dt>計算式</dt>
              <dd>
                年間の期待成立数 λ = 知り合う人数 × 連絡率 × 交際率 × 条件適合割合。期間内の確率は
                1−exp(−λT)。出会いが珍しく独立に起きるという仮定の上での近似で、実測値ではない。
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
        </footer>
      </main>
    </div>
  );
}
