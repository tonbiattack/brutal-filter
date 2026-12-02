#!/usr/bin/env python3
"""公的統計から Brutal Filter 用のデータセットを生成する。

入力 (data/raw/):
  census_5.xlsx
      令和2年国勢調査 人口等基本集計 第5表
      男女，年齢(5歳階級)，配偶関係，世帯の種類別世帯人員
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142480&fileKind=0
  estat_2022_income_by_pref.xlsx
      令和4年就業構造基本調査 地域編 第23表
      男女，配偶関係，従業上の地位・雇用形態，所得，年齢別人口（有業者）
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077603&fileKind=0
  estat_2022_nonworker_by_pref.xlsx
      令和4年就業構造基本調査 地域編 第1-3表
      男女，配偶関係，就業希望の有無・求職活動の有無，年齢別人口（無業者）
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077223&fileKind=0

出力: src/data/dataset.json

記号の扱い（e-Stat の凡例）:
  "-"  調査は行ったが事実のないもの（= 0）
  "X"  秘匿（= 値が不明。0 ではない）
  "…"  不詳（= 値が不明。0 ではない）
  空欄  欠測（= 値が不明。0 ではない）

秘匿・不詳・欠測は 0 に丸めず、フラグとして保持し、推計側で
「算出不可」または「範囲」として扱えるようにする。
"""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "src" / "data" / "dataset.json"

# 15歳以上を5歳階級で扱う（国勢調査 第5表の区分。90歳以上は85歳以上へ統合）
# 第3要素は国勢調査 第5表のデータ列（0始まり）。列10が15～19歳（01_0～4歳が列7）。
AGE_CLASSES = [
    ("15_19", "15～19歳", [10]),
    ("20_24", "20～24歳", [11]),
    ("25_29", "25～29歳", [12]),
    ("30_34", "30～34歳", [13]),
    ("35_39", "35～39歳", [14]),
    ("40_44", "40～44歳", [15]),
    ("45_49", "45～49歳", [16]),
    ("50_54", "50～54歳", [17]),
    ("55_59", "55～59歳", [18]),
    ("60_64", "60～64歳", [19]),
    ("65_69", "65～69歳", [20]),
    ("70_74", "70～74歳", [21]),
    ("75_79", "75～79歳", [22]),
    ("80_84", "80～84歳", [23]),
    ("85_plus", "85歳以上", [24, 25, 26]),
]

# 就業構造基本調査の年齢区分（13区分）。国勢調査の15区分との対応。
# 75歳以上は1区分にまとまっているため、75_79/80_84/85_plus は同じ割合を使う。
ESTAT_AGES = [
    ("01", "15_19", ["15_19"]),
    ("02", "20_24", ["20_24"]),
    ("03", "25_29", ["25_29"]),
    ("04", "30_34", ["30_34"]),
    ("05", "35_39", ["35_39"]),
    ("06", "40_44", ["40_44"]),
    ("07", "45_49", ["45_49"]),
    ("08", "50_54", ["50_54"]),
    ("09", "55_59", ["55_59"]),
    ("10", "60_64", ["60_64"]),
    ("11", "65_69", ["65_69"]),
    ("12", "70_74", ["70_74"]),
    ("13", "75_plus", ["75_79", "80_84", "85_plus"]),
]

# 2022年 所得階級（01..16）と、その下限（万円）
INCOME_CLASSES = [
    ("01", "50万円未満", 0, 50),
    ("02", "50～99万円", 50, 100),
    ("03", "100～149万円", 100, 150),
    ("04", "150～199万円", 150, 200),
    ("05", "200～249万円", 200, 250),
    ("06", "250～299万円", 250, 300),
    ("07", "300～399万円", 300, 400),
    ("08", "400～499万円", 400, 500),
    ("09", "500～599万円", 500, 600),
    ("10", "600～699万円", 600, 700),
    ("11", "700～799万円", 700, 800),
    ("12", "800～899万円", 800, 900),
    ("13", "900～999万円", 900, 1000),
    ("14", "1000～1249万円", 1000, 1250),
    ("15", "1250～1499万円", 1250, 1500),
    ("16", "1500万円以上", 1500, None),
]

PREFECTURES = [
    ("01000", "北海道"), ("02000", "青森県"), ("03000", "岩手県"), ("04000", "宮城県"),
    ("05000", "秋田県"), ("06000", "山形県"), ("07000", "福島県"), ("08000", "茨城県"),
    ("09000", "栃木県"), ("10000", "群馬県"), ("11000", "埼玉県"), ("12000", "千葉県"),
    ("13000", "東京都"), ("14000", "神奈川県"), ("15000", "新潟県"), ("16000", "富山県"),
    ("17000", "石川県"), ("18000", "福井県"), ("19000", "山梨県"), ("20000", "長野県"),
    ("21000", "岐阜県"), ("22000", "静岡県"), ("23000", "愛知県"), ("24000", "三重県"),
    ("25000", "滋賀県"), ("26000", "京都府"), ("27000", "大阪府"), ("28000", "兵庫県"),
    ("29000", "奈良県"), ("30000", "和歌山県"), ("31000", "鳥取県"), ("32000", "島根県"),
    ("33000", "岡山県"), ("34000", "広島県"), ("35000", "山口県"), ("36000", "徳島県"),
    ("37000", "香川県"), ("38000", "愛媛県"), ("39000", "高知県"), ("40000", "福岡県"),
    ("41000", "佐賀県"), ("42000", "長崎県"), ("43000", "熊本県"), ("44000", "大分県"),
    ("45000", "宮崎県"), ("46000", "鹿児島県"), ("47000", "沖縄県"),
]
PREF_NAME_TO_CODE = {name: code for code, name in PREFECTURES}

SEXES = ("male", "female")
MARITAL_KEYS = ["any", "never", "married", "widowed", "divorced"]
CENSUS_MARITAL = {
    "any": "0_総数",
    "never": "1_未婚",
    "married": "2_有配偶",
    "widowed": "3_死別",
    "divorced": "4_離別",
}

# 就業構造基本調査 第23表の配偶関係は「総数」「うち未婚」の2区分のみ。
ESTAT_INCOME_MARITAL = {"0_総数": "any", "1_うち未婚": "never"}

# 第1-3表の無業者は「総数」「未婚」「配偶者あり」「死別・離別」の4区分。
ESTAT_NONWORK_MARITAL = {
    "0_総数": "any",
    "1_未婚": "never",
    "2_配偶者あり": "married",
    "3_死別・離別": "widowed_divorced",
}

TOLERANCE = 0.001  # 0.1%


@dataclass(frozen=True)
class Cell:
    """1つの表セルの値と、その値が何を意味するか。"""

    value: int
    kind: str  # value / zero / missing / suppressed / unknown


def parse_cell(raw) -> Cell:
    """e-Stat の記号を、0 と「不明」を区別して解釈する。"""
    if raw is None:
        return Cell(0, "missing")
    if isinstance(raw, (int, float)):
        return Cell(int(round(raw)), "value" if raw else "zero")
    text = str(raw).replace(",", "").strip()
    if text == "":
        return Cell(0, "missing")
    if text in {"-", "－", "—", "‐"}:
        return Cell(0, "zero")
    if text.upper() == "X":
        return Cell(0, "suppressed")
    if text in {"…", "...", "･･･"}:
        return Cell(0, "unknown")
    try:
        return Cell(int(round(float(text))), "value")
    except ValueError:
        raise ValueError(f"unexpected cell value: {raw!r}") from None


def _merge(flags: dict[str, int], cell: Cell) -> None:
    if cell.kind in {"missing", "suppressed", "unknown"}:
        flags[cell.kind] = flags.get(cell.kind, 0) + 1


def load_sheet(path: Path, sheet: str | None = None):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet] if sheet else wb[wb.sheetnames[0]]
    return wb, ws


def build_census() -> dict:
    """都道府県 × 男女 × 年齢 × 配偶関係 の人口（令和2年国勢調査）。"""
    wb, ws = load_sheet(RAW / "census_5.xlsx")
    rows = ws.iter_rows(min_row=11, values_only=True)

    by_region = {
        code: {sex: {age: {m: 0 for m in MARITAL_KEYS} for age, _, _ in AGE_CLASSES} for sex in SEXES}
        for code in ["00000", *(code for code, _ in PREFECTURES)]
    }

    sex_map = {"1_男": "male", "2_女": "female"}
    marital_map = {v: k for k, v in CENSUS_MARITAL.items()}
    flags: dict[str, int] = {}

    for row in rows:
        if row[0] != "a":
            continue
        if str(row[4]).strip() != "1":
            continue  # 世帯の種類の階層「1」のみ
        if str(row[5]).strip() != "0_総数":
            continue  # 世帯の種類「総数」（一般世帯・施設等・再掲を除く）
        region_name = str(row[1]) if row[1] is not None else ""
        code = region_name.split("_")[0]
        if code not in by_region:
            continue
        sex = sex_map.get(str(row[2]))
        marital = marital_map.get(str(row[3]))
        if sex is None or marital is None:
            continue
        for age_key, _, cols in AGE_CLASSES:
            for col in cols:
                cell = parse_cell(row[col])
                _merge(flags, cell)
                by_region[code][sex][age_key][marital] += cell.value
    wb.close()
    if flags:
        print(f"census: non-numeric cells {flags}", file=sys.stderr)
    return by_region


def _region_code(raw: str) -> str | None:
    """'00_全国' / '13_東京都' / '011_札幌市' をデータセットの地域コードへ。"""
    if not raw or "_" not in raw:
        return None
    key, label = raw.split("_", 1)
    if key == "00" or label == "全国":
        return "00000"
    if len(key) == 2:
        return PREF_NAME_TO_CODE.get(label)
    return None  # 政令指定都市などは使わない


def build_income() -> dict:
    """地域 × 性別 × 年齢(13区分) × 配偶関係 の所得階級別有業者（2022年 第23表）。"""
    wb, ws = load_sheet(RAW / "estat_2022_income_by_pref.xlsx")
    income_index = {code: i for i, (code, *_rest) in enumerate(INCOME_CLASSES)}
    sex_map = {"1_男": "male", "2_女": "female"}
    result: dict = {}
    flags: dict[str, int] = {}

    def blank() -> dict:
        return {
            "total": 0,
            "byClass": [0] * len(INCOME_CLASSES),
            "flags": {"missing": 0, "suppressed": 0, "unknown": 0},
        }

    for row in ws.iter_rows(min_row=10, values_only=True):
        # 列: 0 lvl, 1 地域, 2 lvl, 3 男女, 4 lvl, 5 配偶関係, 6 lvl, 7 従業上の地位,
        #     8 lvl, 9 所得, 10 年齢00_総数, 11-23 年齢01-13
        if not all(str(row[i]) == "1" for i in (0, 2, 4, 6, 8)):
            continue
        if str(row[7]) != "0_総数":
            continue
        code = _region_code(str(row[1]))
        sex = sex_map.get(str(row[3]))
        marital = ESTAT_INCOME_MARITAL.get(str(row[5]))
        if code is None or sex is None or marital is None:
            continue
        income_raw = str(row[9])
        income_code = income_raw.split("_")[0]
        if income_code not in income_index and income_code != "00":
            continue

        for age_index, (age_code, _key, _members) in enumerate(ESTAT_AGES):
            cell = parse_cell(row[11 + age_index])
            _merge(flags, cell)
            slot = (
                result.setdefault(code, {})
                .setdefault(sex, {})
                .setdefault(age_code, {})
                .setdefault(marital, blank())
            )
            if income_code == "00":
                slot["total"] += cell.value
            else:
                slot["byClass"][income_index[income_code]] += cell.value
            if cell.kind != "value" and cell.kind != "zero":
                slot["flags"][cell.kind] += 1
    wb.close()
    if flags:
        print(f"income: non-numeric cells {flags}", file=sys.stderr)
    return result


def build_nonworker() -> dict:
    """地域 × 性別 × 年齢(13区分) × 配偶関係 の無業者（2022年 第1-3表）。"""
    wb, ws = load_sheet(RAW / "estat_2022_nonworker_by_pref.xlsx")
    sex_map = {"1_男": "male", "2_女": "female"}
    result: dict = {}
    flags: dict[str, int] = {}

    for row in ws.iter_rows(min_row=10, values_only=True):
        # 列: 0 lvl, 1 地域, 2 lvl, 3 男女, 4 lvl, 5 配偶関係, 6 lvl, 7 就業希望,
        #     8 年齢00_総数, 9-23 年齢01-15
        if not all(str(row[i]) == "1" for i in (0, 2, 4, 6)):
            continue
        if str(row[7]) != "0_総数":
            continue
        code = _region_code(str(row[1]))
        sex = sex_map.get(str(row[3]))
        marital = ESTAT_NONWORK_MARITAL.get(str(row[5]))
        if code is None or sex is None or marital is None:
            continue
        if marital not in {"any", "never"}:
            continue  # 推計では any/never のみ使う

        for age_index, (age_code, _key, members) in enumerate(ESTAT_AGES):
            value = 0
            for member in members:
                offset = next(i for i, (k, _, _) in enumerate(AGE_CLASSES) if k == member)
                cell = parse_cell(row[9 + offset])
                _merge(flags, cell)
                value += cell.value
            slot = (
                result.setdefault(code, {})
                .setdefault(sex, {})
                .setdefault(age_code, {})
                .setdefault(marital, {"count": 0, "flags": {"missing": 0, "suppressed": 0, "unknown": 0}})
            )
            slot["count"] += value
    wb.close()
    if flags:
        print(f"nonworker: non-numeric cells {flags}", file=sys.stderr)
    return result


HEIGHT_POOLS = {
    "15_19": ["15歳", "16歳", "17歳", "18歳", "19歳"],
    "20_24": ["20歳", "21歳", "22歳", "23歳", "24歳"],
    "25_29": ["25歳", "26-29歳"],
    "30_34": ["30-39歳"],
    "35_39": ["30-39歳"],
    "40_44": ["40-49歳"],
    "45_49": ["40-49歳"],
    "50_54": ["50-59歳"],
    "55_59": ["50-59歳"],
    "60_64": ["60-64歳"],
    "65_69": ["65-69歳"],
    "70_74": ["70-74歳"],
    "75_79": ["75-79歳"],
    "80_84": ["80歳以上"],
    "85_plus": ["80歳以上"],
}


def _pool_height(rows: list[tuple[float, float, float]]) -> dict:
    """人数で重みづけして、平均と標準偏差をまとめる。"""
    n = sum(r[0] for r in rows)
    if n <= 0:
        return {"mean": 0.0, "sd": 0.0, "n": 0}
    mean = sum(r[0] * r[1] for r in rows) / n
    variance = sum(r[0] * (r[2] ** 2 + r[1] ** 2) for r in rows) / n - mean**2
    return {"mean": round(mean, 2), "sd": round(max(variance, 0) ** 0.5, 2), "n": int(n)}


def build_height() -> dict:
    """性別 × 年齢階級 の身長の平均・標準偏差（2024年 国民健康・栄養調査 第14表）。"""
    wb, ws = load_sheet(RAW / "height_2024.xlsx")
    rows = list(ws.iter_rows(values_only=True))
    wb.close()

    # 0-based: 男性 人数1・平均2・標準偏差3 / 女性 人数7・平均8・標準偏差9
    table: dict[str, dict[float, float, float]] = {"male": {}, "female": {}}
    for row in rows:
        label = str(row[0] or "").strip()
        if not label:
            continue
        for sex, offset in (("male", 1), ("female", 7)):
            n, mean, sd = row[offset], row[offset + 1], row[offset + 2]
            if isinstance(n, (int, float)) and isinstance(mean, (int, float)) and isinstance(sd, (int, float)):
                table[sex][label] = (float(n), float(mean), float(sd))

    result: dict = {}
    for sex, labels in table.items():
        result[sex] = {}
        for age_code, pool in HEIGHT_POOLS.items():
            picked = [labels[name] for name in pool if name in labels]
            if not picked:
                continue
            stats = _pool_height(picked)
            if not (140 <= stats["mean"] <= 185 and 3 <= stats["sd"] <= 15):
                print(f"height: suspicious value {sex}/{age_code} {stats}", file=sys.stderr)
            result[sex][age_code] = stats
    return result


def main() -> int:
    required = (
        "census_5.xlsx",
        "estat_2022_income_by_pref.xlsx",
        "estat_2022_nonworker_by_pref.xlsx",
        "height_2024.xlsx",
    )
    for name in required:
        if not (RAW / name).exists():
            print(f"missing {RAW / name}", file=sys.stderr)
            return 1

    census = build_census()
    income = build_income()
    nonworker = build_nonworker()
    height = build_height()

    errors: list[str] = []
    warnings: list[str] = []

    regions = ["00000", *(code for code, _ in PREFECTURES)]
    estat_age_codes = [code for code, _, _ in ESTAT_AGES]

    # 検証1: 国勢調査の合計
    national_total = sum(
        census["00000"][sex][age]["any"] for sex in SEXES for age, _, _ in AGE_CLASSES
    )
    if not (100_000_000 < national_total < 120_000_000):
        errors.append(f"census 15+ total out of range: {national_total}")

    pref_sum = sum(
        census[code][sex][age]["any"] for code, _ in PREFECTURES for sex in SEXES for age, _, _ in AGE_CLASSES
    )
    if abs(pref_sum - national_total) / max(national_total, 1) > 0.002:
        warnings.append(f"prefecture sum {pref_sum} differs from national {national_total}")

    # 検証2: 所得表・無業者表の地域合計と全国の差、所得階級合計 vs 総数
    for table, label in ((income, "income"), (nonworker, "nonworker")):
        for sex in SEXES:
            for age_code in estat_age_codes:
                if nonworker is table and age_code == "13":
                    pass
                national = table.get("00000", {}).get(sex, {}).get(age_code, {})
                for marital in ("any", "never"):
                    cell = national.get(marital)
                    if cell is None:
                        errors.append(f"{label}: missing national {sex}/{age_code}/{marital}")
                        continue
                    pref_total = 0
                    for code, _ in PREFECTURES:
                        sub = table.get(code, {}).get(sex, {}).get(age_code, {}).get(marital)
                        pref_total += sub["total"] if label == "income" else sub["count"]
                    base = cell["total"] if label == "income" else cell["count"]
                    if base > 0 and abs(pref_total - base) / base > 0.01:
                        warnings.append(
                            f"{label}: pref sum {pref_total:,} vs national {base:,} ({sex}/{age_code}/{marital})"
                        )

    max_unknown_share = 0.0
    for code in regions:
        for sex in SEXES:
            for age_code in estat_age_codes:
                for marital in ("any", "never"):
                    cell = income.get(code, {}).get(sex, {}).get(age_code, {}).get(marital)
                    if cell is None:
                        errors.append(f"income: missing {code}/{sex}/{age_code}/{marital}")
                        continue
                    known = sum(cell["byClass"])
                    excess = known - cell["total"]
                    # 地域編は100人単位に丸めて公表されるため、階級合計が総数を
                    # 数百人上回ることがある。丸めの範囲を超える不整合だけを弾く。
                    if excess > max(500, cell["total"] * 0.005):
                        errors.append(
                            f"income: classes exceed total {code}/{sex}/{age_code}/{marital} (+{excess:,})"
                        )
                        continue
                    cell["unknown"] = max(0, cell["total"] - known)
                    unknown = cell["unknown"]
                    if cell["total"] > 0:
                        max_unknown_share = max(max_unknown_share, unknown / cell["total"])
                    nw = nonworker.get(code, {}).get(sex, {}).get(age_code, {}).get(marital)
                    if nw is None:
                        errors.append(f"nonworker: missing {code}/{sex}/{age_code}/{marital}")

    if max_unknown_share > 0.30:
        warnings.append(f"所得不詳の割合が最大 {max_unknown_share:.1%} に達する")

    for sex in SEXES:
        for age, _, _ in AGE_CLASSES:
            stats = height.get(sex, {}).get(age)
            if not stats or stats["n"] <= 0:
                errors.append(f"height: missing {sex}/{age}")
                continue
            if not (140 <= stats["mean"] <= 185 and 3 <= stats["sd"] <= 15):
                errors.append(f"height: suspicious {sex}/{age} {stats}")

    if errors:
        for e in errors[:50]:
            print("ERROR:", e, file=sys.stderr)
        print(f"... {len(errors)} errors", file=sys.stderr)
        return 1

    dataset = {
        "meta": {
            "generatedAt": date.today().isoformat(),
            "ageClasses": [{"code": c, "label": l} for c, l, _ in AGE_CLASSES],
            "estatAgeClasses": [{"code": code, "label": label} for code, label, _ in ESTAT_AGES],
            "incomeClasses": [
                {"code": c, "label": l, "min": lo, "max": hi} for c, l, lo, hi in INCOME_CLASSES
            ],
            "sexes": [{"code": "male", "label": "男性"}, {"code": "female", "label": "女性"}],
            "maritalStatuses": [
                {"code": "any", "label": "こだわらない"},
                {"code": "never", "label": "未婚"},
                {"code": "married", "label": "有配偶（既婚）"},
                {"code": "widowed", "label": "死別"},
                {"code": "divorced", "label": "離別"},
            ],
            "prefectures": [{"code": "00000", "label": "全国"}]
            + [{"code": c, "label": n} for c, n in PREFECTURES],
            "height": height,
        },
        "sources": [
            {
                "id": "census2020",
                "name": "令和2年国勢調査 人口等基本集計 第5表",
                "publisher": "総務省統計局",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142480&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000032142480",
                "surveyYear": 2020,
                "items": "男女、年齢（5歳階級）、配偶関係、都道府県別人口",
            },
            {
                "id": "ess2022income",
                "name": "令和4年就業構造基本調査 地域編 第23表",
                "publisher": "総務省統計局",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077603&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000040077603",
                "surveyYear": 2022,
                "items": "男女、配偶関係、従業上の地位、所得（主な仕事からの年間収入）、年齢別人口（有業者）",
            },
            {
                "id": "ess2022nonworker",
                "name": "令和4年就業構造基本調査 地域編 第1-3表",
                "publisher": "総務省統計局",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077223&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000040077223",
                "surveyYear": 2022,
                "items": "男女、配偶関係、就業希望の有無、年齢別人口（無業者）",
            },
            {
                "id": "height2024",
                "name": "令和6年国民健康・栄養調査 第14表",
                "publisher": "厚生労働省",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040502147&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000040502147",
                "surveyYear": 2024,
                "items": "男女、年齢階級別の身長の平均値・標準偏差（全国補正値）",
            },
        ],
        "census": {
            code: {
                sex: {age: {m: census[code][sex][age][m] for m in MARITAL_KEYS} for age, _, _ in AGE_CLASSES}
                for sex in SEXES
            }
            for code in regions
        },
        "income": {
            code: {
                sex: {
                    age_code: {
                        marital: {
                            "total": income[code][sex][age_code][marital]["total"],
                            "byClass": income[code][sex][age_code][marital]["byClass"],
                            "unknown": income[code][sex][age_code][marital]["unknown"],
                            "flags": income[code][sex][age_code][marital]["flags"],
                        }
                        for marital in ("any", "never")
                    }
                    for age_code in estat_age_codes
                }
                for sex in SEXES
            }
            for code in regions
        },
        "nonEmployed": {
            code: {
                sex: {
                    age_code: {
                        marital: nonworker[code][sex][age_code][marital]
                        for marital in ("any", "never")
                    }
                    for age_code in estat_age_codes
                }
                for sex in SEXES
            }
            for code in regions
        },
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size / 1024:.1f} KB)")
    print(f"15歳以上人口（全国・国勢調査2020）: {national_total:,}")
    print(f"所得不詳の最大割合: {max_unknown_share:.1%}")
    for w in warnings:
        print("WARN:", w)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
