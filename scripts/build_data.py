#!/usr/bin/env python3
"""公的統計から Brutal Filter 用のデータセットを生成する。

入力 (data/raw/):
  census_5.xlsx
      令和2年国勢調査 人口等基本集計 第5表
      男女，年齢(5歳階級)，配偶関係，世帯の種類別世帯人員
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142480&fileKind=0
  estat_2022_income_by_marital_age.xlsx
      令和4年就業構造基本調査 第40表
      男女，配偶関係，年齢，従業上の地位，所得(主な仕事からの年間収入)，教育別人口（有業者）
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077301&fileKind=0
  estat_2022_nonworker_by_marital_age.xlsx
      令和4年就業構造基本調査 第118表
      男女，配偶関係，年齢，教育，就業希望別人口（無業者）
      https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077389&fileKind=0

出力: src/data/dataset.json
"""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "src" / "data" / "dataset.json"

# 15歳以上を5歳階級で扱う（2022年就業構造基本調査の区分に合わせ、90歳以上は85歳以上へ統合）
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

# 2022年 第40表の所得階級（01..16）と、その下限（万円）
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

SEX_LABELS = {"male": "男性", "female": "女性"}
MARITAL_KEYS = ["any", "never", "married", "widowed", "divorced"]
CENSUS_MARITAL = {
    "any": "0_総数",
    "never": "1_未婚",
    "married": "2_有配偶",
    "widowed": "3_死別",
    "divorced": "4_離別",
}
ESTAT_MARITAL = {"any": "0_総数", "never": "1_うち未婚"}

# 就業構造基本調査の年齢コード（01..15）→ 年齢キー
ESTAT_AGE = {f"{i + 1:02d}": key for i, (key, _label, _cols) in enumerate(AGE_CLASSES)}

TOLERANCE = 0.001  # 0.1%


def to_int(value) -> int:
    if value is None or value == "":
        return 0
    if isinstance(value, (int, float)):
        return int(round(value))
    text = str(value).replace(",", "").strip()
    if text in {"", "-", "－", "…", "x", "X"}:
        return 0
    return int(round(float(text)))


def load_sheet(path: Path, sheet: str | None = None):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet] if sheet else wb[wb.sheetnames[0]]
    return wb, ws


def build_census() -> dict:
    """都道府県 × 男女 × 年齢 × 配偶関係 の人口（令和2年国勢調査）。"""
    wb, ws = load_sheet(RAW / "census_5.xlsx")
    rows = ws.iter_rows(min_row=11, values_only=True)

    wanted = {"00000": "全国"}
    wanted.update({code: name for code, name in PREFECTURES})
    by_region = {code: {sex: {age: {m: 0 for m in MARITAL_KEYS} for age, _, _ in AGE_CLASSES}
                        for sex in ("male", "female")} for code in wanted}

    sex_map = {"1_男": "male", "2_女": "female"}
    marital_map = {v: k for k, v in CENSUS_MARITAL.items()}

    for row in rows:
        # 列: 1 地域識別コード, 2 地域名, 3 男女, 4 配偶関係, 5 階層レベル, 6 世帯の種類, 7-34 データ
        region_code = row[0]
        if region_code != "a":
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
            total = sum(to_int(row[c]) for c in cols)
            by_region[code][sex][age_key][marital] += total
    wb.close()
    return by_region


def build_income() -> dict:
    """性別 × 年齢 × 配偶関係 の有業者数と所得階級別人数（令和4年就業構造基本調査）。"""
    wb, ws = load_sheet(RAW / "estat_2022_income_by_marital_age.xlsx")
    result: dict = {}

    income_code_to_index = {code: i for i, (code, *_rest) in enumerate(INCOME_CLASSES)}
    sex_map = {"1_男": "male", "2_女": "female"}

    def blank() -> dict:
        return {"total": 0, "byClass": [0] * len(INCOME_CLASSES)}

    for row in ws.iter_rows(min_row=10, values_only=True):
        if row[0] is None:
            continue
        # 列: 1 地域, 2 地域区分, 3 lvl, 4 男女, 5 lvl, 6 配偶関係, 7 lvl, 8 年齢,
        #     9 lvl, 10 従業上の地位, 11 lvl, 12 所得階級, 13-27 教育別データ
        if str(row[1]).strip() != "00_全国":
            continue
        sex = sex_map.get(str(row[3]))
        marital = {v: k for k, v in ESTAT_MARITAL.items()}.get(str(row[5]))
        if sex is None or marital is None:
            continue
        status = str(row[9])
        if status != "0_総数":
            continue
        age_key = ESTAT_AGE.get(str(row[7]).split("_")[0])
        if age_key is None:
            continue
        income_raw = str(row[11])
        value = to_int(row[12])  # 教育「0_総数」列

        cell = result.setdefault(sex, {}).setdefault(age_key, {}).setdefault(marital, {})
        cell.setdefault("total", blank())

        if income_raw.startswith("00_"):
            cell["total"]["total"] += value
        elif income_raw.split("_")[0] in income_code_to_index:
            idx = income_code_to_index[income_raw.split("_")[0]]
            cell["total"]["byClass"][idx] += value
    wb.close()
    return result


def build_nonworker() -> dict:
    """性別 × 年齢 × 配偶関係 の無業者数（令和4年就業構造基本調査 第118表）。"""
    wb, ws = load_sheet(RAW / "estat_2022_nonworker_by_marital_age.xlsx")
    result: dict = {}
    sex_map = {"1_男": "male", "2_女": "female"}

    for row in ws.iter_rows(min_row=10, values_only=True):
        if row[0] is None:
            continue
        # 列: 1 lvl, 2 地域区分, 3 lvl, 4 男女, 5 lvl, 6 配偶関係, 7 lvl, 8 年齢,
        #     9 lvl, 10 教育, 11 lvl, 12 就業希望, 13 lvl, 14 前職, 15-18 就業状態別
        if str(row[1]).strip() != "00_全国":
            continue
        sex = sex_map.get(str(row[3]))
        marital = {v: k for k, v in ESTAT_MARITAL.items()}.get(str(row[5]))
        if sex is None or marital is None:
            continue
        if str(row[9]) != "0_総数" or str(row[11]) != "0_総数" or str(row[13]) != "0_総数":
            continue
        age_key = ESTAT_AGE.get(str(row[7]).split("_")[0])
        if age_key is None:
            continue
        value = to_int(row[14])  # 就業状態「0_総数」列
        cell = result.setdefault(sex, {}).setdefault(age_key, {})
        cell[marital] = cell.get(marital, 0) + value
    wb.close()
    return result


def main() -> int:
    for name in ("census_5.xlsx", "estat_2022_income_by_marital_age.xlsx", "estat_2022_nonworker_by_marital_age.xlsx"):
        if not (RAW / name).exists():
            print(f"missing {RAW / name}", file=sys.stderr)
            return 1

    census = build_census()
    income = build_income()
    nonworker = build_nonworker()

    errors: list[str] = []
    warnings: list[str] = []

    # 検証1: 国勢調査の合計が公表総人口と一致するか
    national_total = sum(
        census["00000"][sex][age]["any"]
        for sex in ("male", "female")
        for age, _, _ in AGE_CLASSES
    )
    population_15plus = sum(
        census["00000"][sex][age]["any"] for sex in ("male", "female") for age, _, _ in AGE_CLASSES
    )
    if not (100_000_000 < national_total < 120_000_000):
        errors.append(f"census 15+ total out of range: {national_total}")

    # 検証2: 都道府県の合計と全国の差
    pref_sum = sum(
        census[code][sex][age]["any"]
        for code, _ in PREFECTURES
        for sex in ("male", "female")
        for age, _, _ in AGE_CLASSES
    )
    if abs(pref_sum - national_total) / max(national_total, 1) > 0.002:
        warnings.append(f"prefecture sum {pref_sum} differs from national {national_total}")

    # 検証3: 所得階級の合計 vs 有業者総数、無業者との整合
    # 第40表の所得階級は「不詳」を独立行で公表していないため、総数との差を不詳として保持する。
    max_unknown_share = 0.0
    for sex in ("male", "female"):
        for age, _, _ in AGE_CLASSES:
            for marital in ("any", "never"):
                cell = income.get(sex, {}).get(age, {}).get(marital, {}).get("total")
                if not cell or cell["total"] <= 0:
                    errors.append(f"missing employed total: {sex}/{age}/{marital}")
                    continue
                known = sum(cell["byClass"])
                unknown = cell["total"] - known
                if unknown < 0:
                    errors.append(f"income classes exceed total: {sex}/{age}/{marital}")
                    continue
                cell["unknown"] = unknown
                max_unknown_share = max(max_unknown_share, unknown / cell["total"])
                non_emp = nonworker.get(sex, {}).get(age, {}).get(marital)
                if non_emp is None:
                    errors.append(f"missing nonworker: {sex}/{age}/{marital}")

    if max_unknown_share > 0.30:
        warnings.append(f"所得不詳の割合が最大 {max_unknown_share:.1%} に達する")

    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        return 1
    for w in warnings:
        print("WARN:", w, file=sys.stderr)

    dataset = {
        "meta": {
            "generatedAt": date.today().isoformat(),
            "ageClasses": [{"code": c, "label": l} for c, l, _ in AGE_CLASSES],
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
                "name": "令和4年就業構造基本調査 第40表",
                "publisher": "総務省統計局",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077301&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000040077301",
                "surveyYear": 2022,
                "items": "男女、配偶関係、年齢、所得（主な仕事からの年間収入）別人口（有業者）",
            },
            {
                "id": "ess2022nonworker",
                "name": "令和4年就業構造基本調査 第118表",
                "publisher": "総務省統計局",
                "url": "https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040077389&fileKind=0",
                "page": "https://www.e-stat.go.jp/stat-search/files?stat_infid=000040077389",
                "surveyYear": 2022,
                "items": "男女、配偶関係、年齢、教育、就業希望別人口（無業者）",
            },
        ],
        "census": {
            code: {
                sex: {age: {m: census[code][sex][age][m] for m in MARITAL_KEYS} for age, _, _ in AGE_CLASSES}
                for sex in ("male", "female")
            }
            for code in census
        },
        "employed": {
            sex: {
                age: {
                    m: {
                        "total": income[sex][age][m]["total"]["total"],
                        "byClass": income[sex][age][m]["total"]["byClass"],
                        "unknown": income[sex][age][m]["total"].get("unknown", 0),
                    }
                    for m in ("any", "never")
                }
                for age, _, _ in AGE_CLASSES
            }
            for sex in ("male", "female")
        },
        "nonEmployed": {
            sex: {age: {m: nonworker[sex][age][m] for m in ("any", "never")} for age, _, _ in AGE_CLASSES}
            for sex in ("male", "female")
        },
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size / 1024:.1f} KB)")
    print(f"15歳以上人口（全国・国勢調査2020）: {population_15plus:,}")
    for w in warnings:
        print("WARN:", w)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
