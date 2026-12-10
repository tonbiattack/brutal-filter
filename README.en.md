# Brutal Filter

[![deploy](https://github.com/tonbiattack/brutal-filter/actions/workflows/deploy.yml/badge.svg)](https://github.com/tonbiattack/brutal-filter/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[日本語版 README はこちら](README.md)

**How many people in Japan meet your partner preferences?**

Brutal Filter estimates, from official Japanese statistics, how many people match a set of conditions: age range, prefecture, marital status, income, and height. The result is a population estimate — not the number of people you will meet, and not a probability of marriage.

**[Open the app →](https://tonbiattack.github.io/brutal-filter/)**

![Brutal Filter screen: filters on the left, and a result saying 123,100 women aged 30–49, never married, in Tokyo, with income of 5 million yen or more](docs/images/app-desktop.webp)

## Quick start

1. Choose the gender of the person you are looking for.
2. Choose an age range.
3. Choose one or more prefectures (or a whole region) and marital statuses.
4. Choose an income range, and optionally a height range.

The app updates the number of matching people, the share of the base population, and “one in N” as you change conditions. You can share the result by URL, save a PNG for social media, and use it on a phone.

<img src="docs/images/demo.gif" alt="Demo: choosing Tokyo and setting the income floor to 5 million yen updates the result" width="800">

<p align="center"><img src="docs/images/app-mobile.webp" alt="Mobile layout with filters above the result" width="300"></p>

## Examples

All figures below are real estimates from this repository's engine (rounded to the nearest 100). Each link reproduces the conditions.

| Conditions | Estimate | Base | Share | Link |
| --- | ---: | ---: | ---: | --- |
| Men aged 25–29, never married, income ≥ ¥8M | 18,400 | 3,074,087 | 0.60% (1 in 167) | [Open](https://tonbiattack.github.io/brutal-filter/?s=male&a=2-2&p=00000&m=never&i=800) |
| Men aged 25–34, never married, height ≥ 180cm | 176,900 | 6,371,118 | 2.78% (1 in 36) | [Open](https://tonbiattack.github.io/brutal-filter/?s=male&a=2-3&p=00000&m=never&i=0&h=180) |
| Men in their 30s in Greater Tokyo (Tokyo, Kanagawa, Saitama, Chiba), income ≥ ¥6M | 722,000 | 2,282,876 | 31.6% (1 in 3.2) | [Open](https://tonbiattack.github.io/brutal-filter/?s=male&a=3-4&p=13000,14000,11000,12000&m=any&i=600) |
| Women aged 25–29, never married, income ≥ ¥5M | 74,600 | 2,957,877 | 2.52% (1 in 40) | [Open](https://tonbiattack.github.io/brutal-filter/?s=female&a=2-2&p=00000&m=never&i=500) |

### Relaxing a condition

For men aged 25–34 and never married, relaxing the income floor from ¥8M to ¥6M raises the estimate from 54,100 to 200,700 (+146,600, about 3.7×).

[Open the comparison](https://tonbiattack.github.io/brutal-filter/?s=male&a=2-3&p=00000&m=never&i=800&sc=%3Fs%3Dmale%26a%3D2-3%26p%3D00000%26m%3Dnever%26i%3D600)

## Features

- **Dating simulator**: enter your own age, income, height, marital history and search period alongside the partner conditions, and read your statistical position against the same public data

- Conditions: gender, age range, multiple prefectures (with region presets and search), multiple marital statuses (never married, married, widowed, divorced, or “no spouse”), income range, optional height range.
- One-tap examples: “no extra conditions”, “income ¥7M+”, “height 170cm+”, “Greater Tokyo, income ¥6M+”, “women aged 25–34”.
- An on-page table of contents linking to results, analysis, heatmaps, prefectures, comparison, export and method (horizontally scrollable on mobile).
- Results: matching population, base population, share of the base, one-in-N, and a 1,000-dot field (one dot = one person).
- Comparison with the 2015 census: base population and marital status next to 2020 (income and height are not compared because the definitions do not line up).
- Breakdown by condition, a “remove one condition” impact table, and side-by-side comparison of 2–3 saved condition sets (difference and ratio against the current condition, changed fields, and a log-scale bar chart; URLs containing `sc` show a comparison banner up top).
- Stepwise relaxation and a reverse solver: one-step candidates, or 1–2 step conditions that reach a target population.
- Heatmaps for income × height, income × age, and height × age; click a cell to apply it.
- Prefecture ranking and a schematic map: all 47 prefectures by count or by share of their own base.
- “Export data for AI analysis”: conditions, estimate, breakdown, sensitivity, sources, and caveats as Markdown or JSON (clipboard or file).
- Sensitivity analysis for income floor and age range.
- URL sharing, a one-line result copy, an X share intent, PNG export, an OGP card, dark/light theme, Japanese UI, mobile layout.

## Dating simulator

The "婚活シミュレーター" tab keeps the partner conditions separate from your own attributes. Your attributes never enter the population estimate, the default share URL or the share image.

- **Optional attributes**: sex and age are required; prefecture, income, height, marital history and search period can be left unspecified. Unspecified values are kept as `null` — never imputed as zero or an average — and only that item's analysis is skipped. Income of zero is distinct from unspecified. With no prefecture, national statistics are used and the comparison universe is shown.
- **Statistical position**: your income percentile among employed people of the same prefecture (or Japan), sex and age band (measured); your height position from the published mean and standard deviation, assuming a normal distribution (reference only); the never-married share of the same group (census, measured).
- **Meetup scenario**: `1 − (1 − p)^n` from the monthly new meetings you enter and the per-candidate probability p you set. p is never derived automatically, and nothing duration-dependent is computed while the search period is unspecified. The model ignores dependence between candidates, dating duration, ageing and mutual choice, so it is not a measured probability.
- **Profile credibility (optional)**: with a genuine-match rate q, a false-positive rate f and a sensitivity s, the share of self-claimed matches who genuinely match is `r = q·s / (q·s + (1−q)·f)`. Expected genuine candidates are `n·r` and the corrected scenario is `1 − (1 − r·p)^n`. It is a group-level assumption check, not a lie detector; f is swept over 0–10% as examples, not measurements.
- **Research-based references**: cumulative first-marriage probabilities over 1, 3 and 5 years from the 2020 age-specific first-marriage rates, computed as `1 − ∏(1 − h_t)`, plus published market-level figures (establishment rate, mismatch rate, hope rate) from a study that treats a singles survey as a marriage market. These are population-level indicators, not your personal probability; popularity and individual-level match rates are shown as unavailable because the joint distribution is not published. See [docs/research.md](docs/research.md).
- **Reference statistics**: spousal age gaps and singles' dating status are shown as "算出不可" with their sources, because the necessary cross-tabulations are not published.
- **Privacy and URLs**: the address bar includes your attributes by default so that a reload restores the same state; turn that off in the app (`us=0`) if you do not want them there. When sharing, use **Copy share link (without me)**, which leaves your attributes out. That URL can persist in browser history or access logs, so share it carefully. The share image never includes your attributes; the Markdown/JSON export does, so review it before sharing. Nothing is sent automatically. `mode=marriage` opens this tab, and the partner conditions reuse `s/a/p/m/i/h`; if `s` is omitted in a simulator URL, the partner defaults to the opposite of your own sex.

## Entertainment page `/play/` (odds of meeting)

A separate entrance at `/play/` computes the odds of meeting someone who meets your conditions, from assumptions you control. It is kept apart so its made-up numbers never sit next to the measured ones.

- Denominator only: the same population estimate as the main app. Numerator: your assumptions — new acquaintances per year, the share who both accept dating, and the period.
- Probability is `1 − (1 − p)^(nT)` with `p = qualified share × mutual acceptance share`; meetings are assumed independent and equally likely every year. It is not measured.
- Meeting scenarios (natural, app, agency) are assumption sets that swap acquaintances per year and mutual acceptance. They are not measurements.
- The 10,000-life distribution and the one-life draw both sample each meeting independently from the same `p`. Failures stay in the distribution, and a fixed seed reproduces the run.
- "Relax one condition" moves income, height, age or region one step with the assumptions fixed; pressing a row adopts it. Widening a condition also widens the denominator, so the odds can fall.
- A 1200×630 result card can be saved. It carries only the partner conditions, the assumptions and the result; your own income and height never enter the image or the URL.
- Conditions and assumptions live in the URL, so a shared link reopens the same screen (`?s=female&a=2-3&i=500&n=30&r=20&y=5`; defaults are omitted).
- The page is `noindex` so its assumption-driven numbers are not mistaken for the statistical pages in search results.
- "Your position" counts, within the same sex and age band, the share of people at or above your income (published distribution) and height (normal approximation), and multiplies them assuming independence. It is not an attractiveness measurement.

## How the estimate works

| Kind | Meaning | Example |
| --- | --- | --- |
| Measured | Published table value | Population by prefecture, sex, age, marital status (Census) |
| Ratio applied | Measured population × published rate | Number meeting the income condition |
| Assumption | Reference value based on a stated assumption | Height distribution (normal approximation) |
| Not computable | Required value is unpublished or suppressed | Height condition for some age groups |

The population base is the 2020 Census (sex × 5-year age × prefecture × marital status). Income rates come from the 2022 Employment Status Survey, applied by sex, age class, and marital class. The denominator includes employed people with unknown income and non-employed people, so they count as not meeting the income condition. Estimates are rounded to the nearest 100 because the source tables are rounded.

- A national estimate and the sum of the 47 prefectures differ slightly (up to about 1.7% in our checks) because each uses a different income distribution; the base population matches exactly.
- Representative conditions are cross-checked by an independent recomputation in `src/engine/verify.test.ts` and by tests that exercise the engine directly.

See [docs/methodology.md](docs/methodology.md) for the formula, missing-data handling, and limitations (Japanese).

## FAQ

**Measured or estimated?** Population and marital counts are measured. Income and height conditions are estimates using published rates, labelled in the UI.

**What is the base population?** The population of the selected prefectures, sex, and age range. Selecting a marital status narrows the base to that group.

**Why is height an assumption?** There is no official cross-tab of height with income or marital status. The app uses the mean and standard deviation by sex and age from the National Health and Nutrition Survey and assumes a normal distribution. It does not model correlation with income or marital status.

**Why is relationship status not available?** The National Fertility Survey publishes dating status only for ages 18–34 at the national level, with no income or prefecture cross-tab. Combining it with other conditions would produce an unsupported estimate.

**Which years?** Population 2020, income 2022, height 2024 — the latest comparable official statistics at the time of writing.

**Free and private?** Yes. All computation happens in the browser; conditions are not sent to a server. Saved condition sets live in localStorage and are shared only through the URL. Page views are measured with Cloudflare Web Analytics (cookie-free aggregate counts; conditions are never sent).

**Does the AI export upload anything?** No. It only puts Markdown or JSON on your clipboard or downloads a file locally; there is no call to any external API or AI service. The export includes the share URL, so check what you paste or save.

**Does it predict marriage?** No. It counts people who meet the conditions, not opportunities, mutual interest, or marriage intentions.

## Data sources

| Data | Survey | Table | Year |
| --- | --- | --- | --- |
| Population and marital status | Population Census | Table 5 | 2020 |
| Income by prefecture | Employment Status Survey | Table 23 | 2022 |
| Non-employed by prefecture | Employment Status Survey | Table 1-3 | 2022 |
| Height | National Health and Nutrition Survey | Table 14 | 2024 |

All tables are published on e-Stat. Table numbers, download URLs, column mappings, and update steps are in [docs/data-sources.md](docs/data-sources.md) (Japanese).

## Development

```powershell
npm install
npm run dev        # dev server
npm test           # engine tests (vitest)
npm run build      # type-check + production build
npm run data:build # regenerate src/data/dataset.json from official statistics
```

Stack: React + TypeScript + Vite, static JSON, client-side computation, GitHub Pages.

## License

[MIT](LICENSE). The statistics themselves are subject to the terms of each official survey.


