import { MUTUAL_MATCHING_STUDY, RESEARCH_SOURCES } from "../data/research";
import { firstMarriageProjection } from "../engine/firstMarriage";
import { useI18n } from "../i18n";
import { formatPercentage } from "../engine/format";
import type { SelfProfile } from "../engine/simulator";
import type { Estimate } from "../engine/types";

interface ResearchPanelProps {
  self: SelfProfile;
  partnerEstimate: Estimate;
}

function statusClass(status: "採用" | "参考" | "不採用"): string {
  if (status === "採用") return "kind kind-measured";
  if (status === "参考") return "kind kind-assumed";
  return "kind kind-unavailable";
}

export function ResearchPanel({ self, partnerEstimate }: ResearchPanelProps) {
  const { lang } = useI18n();
  const en = lang === "en";
  const projection = firstMarriageProjection(self.sex, self.age);
  const study = MUTUAL_MATCHING_STUDY;
  const hopeRate =
    partnerEstimate.complete && partnerEstimate.base > 0 ? partnerEstimate.percentage : null;

  return (
    <section className="research-panel" aria-labelledby="research-heading">
      <div className="research-head">
        <h2 id="research-heading">{en ? "Reference values from research" : "研究に基づく参考値"}</h2>
        <p>
          {en
            ? "Reference values transcribed and computed from published sources. They are not an individual probability of marriage or of a match with a specific person. The detailed notes below are in Japanese."
            : "公表資料から転記・計算した参考値です。個人の結婚確率や、特定の相手との成立確率ではありません。"}
        </p>
      </div>

      <div className="research-card">
        <h3>初婚への移行（参考）</h3>
        {projection.available ? (
          <>
            <p className="research-lede">
              {self.age}歳の未婚者が、いまの年齢別初婚率が続くと仮定した場合の累積確率です。
            </p>
            <dl className="research-horizons">
              {projection.horizons.map((horizon) => (
                <div key={horizon.years}>
                  <dt>{horizon.years}年以内</dt>
                  <dd>{formatPercentage(horizon.probability * 100)}</dd>
                </div>
              ))}
            </dl>
            <div className="table-scroll">
            <table className="data-table text-first research-table">
              <caption>年齢ごとの年間初婚率と累積（{projection.sourceYear}年・未婚者人口千対）</caption>
              <thead>
                <tr>
                  <th scope="col">年齢</th>
                  <th scope="col">年間初婚率</th>
                  <th scope="col">累積</th>
                </tr>
              </thead>
              <tbody>
                {projection.curve.map((point) => (
                  <tr key={point.age}>
                    <th scope="row">{point.age}歳</th>
                    <td>{point.ratePerThousand.toFixed(2)}</td>
                    <td>{formatPercentage(point.cumulative * 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <p className="research-note">
              {projection.sourceYear}年の期間初婚率（分子は初婚数、分母は未婚人口）から 1 − ∏(1 − h_t) を計算しています。
              5歳階級の値を各歳に一律に当てはめているため、同じ階級内では毎年同じ率になります。
              全年齢の未婚者全体の指標で、交際の有無・希望条件との一致・所得や身長は反映しません。
              未婚人口は婚活している人に限りません。2020年は新型コロナウイルスの影響を含む年で、その後の水準はさらに低い可能性があります。
              個人の結婚確率ではなく、因果効果でもありません。
            </p>
          </>
        ) : (
          <p className="scenario-unavailable">{projection.reason ?? "算出できません。"}</p>
        )}
      </div>

      <div className="research-card">
        <h3>相互マッチング（公表値と推計）</h3>
        <p className="research-lede">
          独身者アンケートを疑似的な結婚市場とみなした研究の公表値と、この画面の希望条件に対する推計を並べます。
        </p>
        <div className="table-scroll">
            <table className="data-table text-first research-table">
          <caption>
            {study.authors.join("・")}（{study.year}）{study.outlet}
          </caption>
          <thead>
            <tr>
              <th scope="col">指標</th>
              <th scope="col">値</th>
              <th scope="col">意味</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">成立率（相互一致）</th>
              <td>{formatPercentage(study.establishmentRate * 100)}</td>
              <td>市場全体で、双方の希望条件が一致する割合（公表値）</td>
            </tr>
            <tr>
              <th scope="row">ミスマッチ率</th>
              <td>{formatPercentage(study.mismatchRate * 100)}</td>
              <td>どちらかに希望があるのに成立していない割合（公表値）</td>
            </tr>
            <tr>
              <th scope="row">希望率・男性</th>
              <td>{formatPercentage(study.hopeRate.male * 100)}</td>
              <td>男性の希望条件を全て満たす異性が市場にいる割合（公表値）</td>
            </tr>
            <tr>
              <th scope="row">希望率・女性</th>
              <td>{formatPercentage(study.hopeRate.female * 100)}</td>
              <td>女性の希望条件を全て満たす異性が市場にいる割合（公表値）</td>
            </tr>
            <tr>
              <th scope="row">この画面の条件に合う人の割合</th>
              <td>{hopeRate === null ? "算出不可" : formatPercentage(hopeRate)}</td>
              <td>相手の希望条件に当てはまる人の割合（このアプリの推計。上の希望率とは母集団・条件が異なります）</td>
            </tr>
            <tr>
              <th scope="row">人気率・個人別の成立率</th>
              <td>算出不可</td>
              <td>相手側の希望分布（同時分布）が公開されていないため</td>
            </tr>
          </tbody>
        </table>
        </div>
        <p className="research-note">
          対象は{study.population}、標本は{study.sample}、条件は{study.conditions.join("・")}です。
          {study.note}
          希望率と人気率を掛け合わせても成立率にはなりません（周辺割合の積は相互適合を表しません）。
        </p>
      </div>

      <div className="research-card">
        <h3>文献と採用判断</h3>
        <ul className="research-list">
          {RESEARCH_SOURCES.map((source) => (
            <li key={source.id}>
              <div className="research-list-head">
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.title}
                </a>
                <span className={statusClass(source.status)}>{source.status}</span>
              </div>
              <p className="research-meta">
                {source.authors}／{source.outlet}（{source.year}）
                {source.doi ? `／DOI ${source.doi}` : ""}
              </p>
              <p className="research-meta">{source.design}</p>
              <p className="research-note">{source.reason}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
