# Brutal Filter

希望条件に当てはまる人が日本に何人いるかを、公的統計から推計する Web アプリです。

「男性・30代・未婚・年収500万円以上・東京都」のような条件を選ぶと、その条件に該当する人口と割合、
条件ごとの絞り込み（ファネル）、条件を緩めたときの感度分析を表示します。

- 公開: https://tonbiattack.github.io/brutal-filter/ （GitHub Pages）
- 数値は**人口の推計**です。出会える人数や、結婚できる確率ではありません。

## できること

- 相手の性別・年齢範囲・都道府県・婚姻歴・年収の下限で絞り込み
- 該当人口、母数に対する割合、「何人に1人か」を即時表示
- 条件ごとのファネル（母数 → 婚姻歴 → 年収）
- 感度分析（年収の下限を変える／年齢範囲を広げる・狭める／年齢階級別の内訳）
- 条件を URL で共有、SNS 用の PNG 画像を保存
- 出典・調査年・推計方法・仮定を画面上に明記
- スマートフォン対応、ダーク／ライトテーマ

## 推計のしくみ

| 段階 | 内容 | 扱い |
| --- | --- | --- |
| 母数 | 令和2年国勢調査 第5表の性別×5歳階級×都道府県別人口（15歳以上） | 実測 |
| 婚姻歴 | 同じ表の配偶関係（未婚・有配偶・死別・離別） | 実測 |
| 年収 | 令和4年就業構造基本調査 第40表の所得階層別の割合を母数に適用 | 割合の適用 |
| 無業者 | 第118表の無業者数を年収条件の分母に加える（条件は満たさない扱い） | 割合の適用 |

- **所得不詳**は割合の分母から外して下限を出し、按分した上限も併記します。0 人としては扱いません。
- **婚姻歴別の所得分布**は公表されていないため、未婚以外は「婚姻歴を問わない」分布で近似します（画面に表示）。
- **都道府県別の所得分布**も公表されていないため、全国の割合を一律に適用します（画面に表示）。
- **恋人の有無**は、性別・年齢・所得の交差で公表している公的統計がないため、条件として提供していません（算出不可）。

推定値は `matched = Σ_age 人口(性別, 年齢, 都道府県, 婚姻歴) × 年収条件を満たす割合(性別, 年齢)` で計算しています。
割合の分母は有業者＋無業者で、分子は所得階級が下限以上の有業者です。

## データの出典

| 統計 | 表 | 用途 | e-Stat |
| --- | --- | --- | --- |
| 令和2年国勢調査 人口等基本集計 | 第5表 | 性別・年齢・都道府県・配偶関係別人口 | statInfId `000032142480` |
| 令和4年就業構造基本調査 | 第40表 | 性別・年齢・所得階層別の有業者 | statInfId `000040077301` |
| 令和4年就業構造基本調査 | 第118表 | 性別・年齢別の無業者 | statInfId `000040077389` |

出典: 総務省統計局「令和2年国勢調査」「令和4年就業構造基本調査」（e-Stat より取得）。
政府統計の総合窓口 e-Stat: https://www.e-stat.go.jp/

## 開発

```powershell
npm ci
npm run dev        # http://localhost:5173
npm test           # 計算ロジックのテスト（Vitest）
npm run build      # 型チェック + 本番ビルド
npm run preview    # ビルド結果の確認
```

構成:

```
src/engine/    計算ロジック（dataset / estimate / format / url / poster）
src/components UI（FilterPanel / ResultCard）
src/data/      生成済みの静的 JSON（dataset.json）
scripts/       データ生成スクリプト（Python）
data/raw/      原本の Excel（git 管理外）
```

計算ロジックは React に依存しません。`computeEstimate(dataset, conditions)` が唯一の入口です。

## データの再生成

原本を取得してから、Python で `src/data/dataset.json` を作り直します。

```powershell
$env:PYTHONIOENCODING = "utf-8"
New-Item -ItemType Directory -Force data\raw | Out-Null

Invoke-WebRequest "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142480&fileKind=0" -OutFile data\raw\census_5.xlsx
Invoke-WebRequest "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077301&fileKind=0" -OutFile data\raw\estat_2022_income_by_marital_age.xlsx
Invoke-WebRequest "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077389&fileKind=0" -OutFile data\raw\estat_2022_nonworker_by_marital_age.xlsx

pip install openpyxl
python scripts\build_data.py
```

スクリプトは表の列位置を検証し、母数の合計が想定範囲か、全都道府県の合計が全国と一致するか、
所得不詳が負にならないかをチェックしてから JSON を書き出します。列位置が変わった場合はここで失敗します。

## 統計上の限界

- 国勢調査（2020年）と就業構造基本調査（2022年）で調査年が異なります。人口構成の変化は補正していません。
- 所得は「主な仕事からの年間収入」で、世帯所得や資産は含みません。無業者・所得不詳は条件を満たさないものとして下限を出しています。
- 都道府県別・婚姻歴別の所得分布は公表されていないため、全国一律・婚姻歴を問わない分布で近似しています。この部分は実測ではありません。
- 年齢は5歳階級、年収は階級の下限で扱うため、境界の値（例: ちょうど500万円）は階級の定義に従います。
- 母数は「15歳以上人口」で、結婚を希望する人に限定したものではありません。恋愛・結婚の意思、交際状況、健康状態などは考慮していません。
- したがって本アプリの数値は「条件に当てはまる人口」であり、出会いの機会や結婚の成否を示すものではありません。

## ライセンス

[MIT License](LICENSE)
