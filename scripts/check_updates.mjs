import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * 公的統計の更新検知。
 *
 * src/data/dataset.json の sources に記録した調査年と、e-Stat のページに
 * 表示されている調査年を突き合わせる。新しい調査年に差し替わっていれば
 * 終了コード 1 を返す（CI や手元の確認で使う）。
 *
 * 使い方: node scripts/check_updates.mjs [--json]
 */

const datasetPath = resolve("src/data/dataset.json");
const dataset = JSON.parse(readFileSync(datasetPath, "utf8"));
const json = process.argv.includes("--json");

/** 「令和4年」「平成27年」「2020年」から西暦を拾う。 */
function surveyYearOf(text) {
  const reiwa = text.match(/令和\s*(\d+)\s*年/);
  if (reiwa) return 2018 + Number(reiwa[1]);
  const heisei = text.match(/平成\s*(\d+)\s*年/);
  if (heisei) return 1988 + Number(heisei[1]);
  const western = text.match(/(20\d{2})\s*年/);
  if (western) return Number(western[1]);
  return null;
}

async function checkSource(source) {
  const url = source.page ?? source.url;
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "brutal-filter-update-check/1.0" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      return { id: source.id, name: source.name, url, ok: false, error: `HTTP ${response.status}` };
    }
    const html = await response.text();
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim() ?? "";
    const detected = surveyYearOf(title) ?? surveyYearOf(html.slice(0, 4000));
    return {
      id: source.id,
      name: source.name,
      url,
      ok: true,
      expected: source.surveyYear,
      detected,
      title,
      changed: detected !== null && detected !== source.surveyYear,
    };
  } catch (error) {
    return { id: source.id, name: source.name, url, ok: false, error: String(error) };
  }
}

const results = [];
for (const source of dataset.sources ?? []) {
  results.push(await checkSource(source));
}

if (json) {
  console.log(JSON.stringify(results, null, 2));
} else {
  for (const result of results) {
    if (!result.ok) {
      console.log(`[エラー] ${result.id}: ${result.error} (${result.url})`);
      continue;
    }
    if (result.changed) {
      console.log(`[更新] ${result.id}: 記録 ${result.expected}年 → ページ ${result.detected}年`);
      console.log(`        ${result.title}`);
    } else {
      console.log(`[同じ] ${result.id}: ${result.expected}年`);
    }
  }
}

const failed = results.some((result) => !result.ok);
const changed = results.some((result) => result.changed);
if (failed) process.exit(2);
if (changed) process.exit(1);
