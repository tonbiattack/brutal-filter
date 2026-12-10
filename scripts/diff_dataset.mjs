import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * 再生成したデータセットの差分検証。
 *
 * 例: node scripts/diff_dataset.mjs src/data/dataset.json ..\backup\dataset.json
 *
 * - 数値は、絶対差が 500 人または相対 0.5% を超えたものだけを「変化」として表示する
 *   （原表の 100 人単位の丸めを許容するため）。
 * - 配列の長さやキーの増減はそのまま表示する。
 * - 変化が許容範囲を超えていれば終了コード 1。
 */

const [aPath, bPath] = process.argv.slice(2);
if (!aPath || !bPath) {
  console.error("使い方: node scripts/diff_dataset.mjs <新 dataset.json> <旧 dataset.json>");
  process.exit(2);
}

const next = JSON.parse(readFileSync(resolve(aPath), "utf8"));
const prev = JSON.parse(readFileSync(resolve(bPath), "utf8"));

const TOLERANCE = { absolute: 500, relative: 0.005 };
const changes = [];
const structural = [];

function walk(a, b, path) {
  if (typeof a === "number" && typeof b === "number") {
    const diff = Math.abs(a - b);
    const relative = b === 0 ? (a === 0 ? 0 : 1) : diff / Math.abs(b);
    if (diff > TOLERANCE.absolute && relative > TOLERANCE.relative) {
      changes.push({ path, before: b, after: a, diff, relative });
    }
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      structural.push(`${path}: 件数 ${b.length} → ${a.length}`);
    }
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) walk(a[i], b[i], `${path}[${i}]`);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (!(key in a)) {
        structural.push(`${path}.${key}: 削除`);
        continue;
      }
      if (!(key in b)) {
        structural.push(`${path}.${key}: 追加`);
        continue;
      }
      walk(a[key], b[key], `${path}.${key}`);
    }
  }
}

walk(next, prev, "dataset");

if (changes.length === 0 && structural.length === 0) {
  console.log("差分なし（許容範囲内）");
} else {
  for (const item of structural) console.log(`[構造] ${item}`);
  changes
    .sort((left, right) => right.relative - left.relative)
    .slice(0, 40)
    .forEach((item) => {
      console.log(
        `[変化] ${item.path}: ${item.before.toLocaleString("ja-JP")} → ${item.after.toLocaleString("ja-JP")}（${(item.relative * 100).toFixed(2)}%）`,
      );
    });
  if (changes.length > 40) console.log(`…ほか ${changes.length - 40} 件`);
}

if (structural.length > 0) process.exit(1);
if (changes.length > 0) process.exit(1);
