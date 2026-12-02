import { useCallback, useEffect, useMemo, useState } from "react";
import { FilterPanel } from "./components/FilterPanel";
import { ResultCard } from "./components/ResultCard";
import { dataset } from "./engine/dataset";
import { computeEstimate } from "./engine/estimate";
import { downloadPoster, type PosterTheme } from "./engine/poster";
import { currentUrl, DEFAULT_CONDITIONS, parseConditions } from "./engine/url";
import type { Conditions } from "./engine/types";

type Theme = PosterTheme;

const THEME_KEY = "brutal-filter-theme";

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function App() {
  const [conditions, setConditions] = useState<Conditions>(() =>
    parseConditions(window.location.search),
  );
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [copied, setCopied] = useState(false);

  const estimate = useMemo(() => computeEstimate(dataset, conditions), [conditions]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const url = currentUrl(conditions);
    window.history.replaceState(null, "", url);
  }, [conditions]);

  const copyUrl = useCallback(() => {
    const url = currentUrl(conditions);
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
  }, [conditions]);

  return (
    <div className="app">
      <header className="masthead">
        <span className="wordmark">BRUTAL FILTER</span>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "ライトテーマに切り替える" : "ダークテーマに切り替える"}
        >
          {theme === "dark" ? "ライト" : "ダーク"}
        </button>
      </header>

      <section className="intro">
        <h1>希望条件に合う人は、日本に何人いるか</h1>
        <p className="lede">
          国勢調査と就業構造基本調査から、条件に当てはまる人の数を推計します。
          数値は人口の推計であって、出会える人数や結婚できる確率ではありません。
        </p>
      </section>

      <main className="layout">
        <FilterPanel
          conditions={conditions}
          onChange={setConditions}
          onReset={() => setConditions(DEFAULT_CONDITIONS)}
        />
        <ResultCard
          dataset={dataset}
          estimate={estimate}
          copied={copied}
          onCopyUrl={copyUrl}
          onDownloadPoster={() => downloadPoster(estimate, theme)}
        />
      </main>

      <section className="method" aria-labelledby="method-heading">
        <h2 id="method-heading">推計の方法と限界</h2>
        <ol className="notes">
          <li>
            <span>
              <strong>母数（実測）</strong>
              令和2年国勢調査 第5表の、性別・5歳階級・都道府県別・配偶関係別人口（15歳以上）。全国は「全国」行、都道府県は該当行を使います。
            </span>
          </li>
          <li>
            <span>
              <strong>婚姻歴（実測）</strong>
              同じ第5表の配偶関係（未婚・有配偶・死別・離別）。「婚姻歴を問わない」は総数です。
            </span>
          </li>
          <li>
            <span>
              <strong>年収（割合を適用）</strong>
              令和4年就業構造基本調査 第40表の、性別・年齢階級・所得階級別の有業者数から「下限以上」の割合を出し、母数に掛けています。無業者は第118表から分母に加え、所得条件を満たさないものとして扱います。所得不詳は割合の分母から外し、上限推計では按分します。
            </span>
          </li>
          <li>
            <span>
              <strong>近似している点</strong>
              婚姻歴別の所得分布は公表されていないため、未婚以外（有配偶・死別・離別）は「婚姻歴を問わない」分布で近似しています。都道府県別の所得分布も公表されていないため、全国の割合を一律に適用しています。どちらも「割合を適用」と表示しています。
            </span>
          </li>
          <li>
            <span>
              <strong>恋人の有無</strong>
              性別・年齢・所得の交差で恋人の有無を公表している公的統計がないため、条件として提供していません。無理に推計すると根拠のない数字になるので、算出不可としています。
            </span>
          </li>
        </ol>

        <h3>出典</h3>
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

      <footer className="app-footer">
        <p>
          本アプリは公的統計を基にした推計ツールです。特定の個人・属性を評価するものではなく、結婚や交際を保証するものでもありません。
        </p>
        <p className="footer-meta">
          データ生成 {new Date(dataset.meta.generatedAt).toLocaleDateString("ja-JP")}・MIT License
        </p>
      </footer>
    </div>
  );
}
