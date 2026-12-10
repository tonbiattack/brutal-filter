"""2015年国勢調査 第5-2表（CSV）から、時系列比較用の母数・婚姻歴を取り出す。

出力: src/data/history.json
- 2015年の全国・都道府県 × 男女 × 年齢階級（2020年データと同じ15区分）
- 総数（15歳以上）、不詳、未婚、有配偶、死別、離別
- 2020年分は既存の dataset.json を使うため、ここには 2015年だけを入れる

CSV は e-Stat の「ファイル」> CSV（fileKind=1）で取得する。
  https://www.e-stat.go.jp/stat-search/file-download?statInfId=000031473218&fileKind=1
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "census_2015_5.csv"
OUT = ROOT / "src" / "data" / "history.json"

AGE_CLASSES = [
    ("15_19", ["0001"]),
    ("20_24", ["0002"]),
    ("25_29", ["0003"]),
    ("30_34", ["0004"]),
    ("35_39", ["0005"]),
    ("40_44", ["0006"]),
    ("45_49", ["0007"]),
    ("50_54", ["0008"]),
    ("55_59", ["0009"]),
    ("60_64", ["0010"]),
    ("65_69", ["0011"]),
    ("70_74", ["0012"]),
    ("75_79", ["0013"]),
    ("80_84", ["0014"]),
    ("85_plus", ["0015", "0016", "0017", "0018"]),
]

# CSV の列（0 始まり）
COL_TOTAL = 7
COL_NEVER = 8
COL_MARRIED = 9
COL_WIDOWED = 10
COL_DIVORCED = 11
COL_UNKNOWN = 12

MALE_OFFSET = 10
FEMALE_OFFSET = 20


def to_int(value: str) -> int:
    text = (value or "").strip().replace(",", "")
    if text in {"", "-", "X", "…", "x"}:
        return 0
    return int(float(text))


def main() -> None:
    if not RAW.exists():
        raise SystemExit(f"{RAW} がありません。docs/data-sources.md の手順で取得してください。")

    with RAW.open(encoding="cp932") as handle:
        rows = list(csv.reader(handle))

    regions: dict[str, dict[str, dict[str, dict[str, int]]]] = {}
    # CSV は「総数（国籍）」→「日本人」の順に同じ表が2回出る。最初の出現だけを使う。
    seen: set[tuple[str, str]] = set()

    for row in rows:
        if len(row) < COL_UNKNOWN + 1:
            continue
        if row[1] != "01" or row[3] != "a" or not row[4].startswith("nen5F."):
            continue
        code = row[4].split(".")[1]
        if code == "0000":
            continue

        region = row[2]
        if len(region) != 5 or not region.endswith("000"):
            continue
        if (region, code) in seen:
            continue
        seen.add((region, code))

        for sex, offset in (("male", MALE_OFFSET), ("female", FEMALE_OFFSET)):
            total = to_int(row[COL_TOTAL + offset])
            unknown = to_int(row[COL_UNKNOWN + offset])
            never = to_int(row[COL_NEVER + offset])
            married = to_int(row[COL_MARRIED + offset])
            widowed = to_int(row[COL_WIDOWED + offset])
            divorced = to_int(row[COL_DIVORCED + offset])
            regions.setdefault(region, {}).setdefault(sex, {})[code] = {
                "total": total,
                "unknown": unknown,
                "never": never,
                "married": married,
                "widowed": widowed,
                "divorced": divorced,
            }

    # 2020年データと同じ15区分にまとめる
    output: dict[str, dict[str, dict[str, dict[str, int]]]] = {}
    for region, by_sex in regions.items():
        output[region] = {}
        for sex, by_age in by_sex.items():
            merged: dict[str, dict[str, int]] = {}
            for name, codes in AGE_CLASSES:
                totals = {"total": 0, "unknown": 0, "never": 0, "married": 0, "widowed": 0, "divorced": 0}
                for code in codes:
                    cell = by_age.get(code)
                    if cell is None:
                        continue
                    for field in totals:
                        totals[field] += cell[field]
                merged[name] = totals
            output[region][sex] = merged

    payload = {
        "year": 2015,
        "source": {
            "name": "平成27年国勢調査 人口等基本集計 第5-2表",
            "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000031473218&fileKind=1",
            "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000031473218",
            "surveyYear": 2015,
            "note": "総数（国籍）の15歳以上人口。年齢階級は2020年データと同じ15区分に合わせ、85歳以上を合算している。",
        },
        "regions": output,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    national = output["00000"]["male"]["25_29"]
    print(f"2015 全国 男性25〜29歳: 総数 {national['total']:,} / 未婚 {national['never']:,}")
    print(f"wrote {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
