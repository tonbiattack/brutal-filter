import { useMemo, useState } from "react";
import {
  ageClasses,
  HEIGHT_MAX_OPTIONS,
  HEIGHT_OPTIONS,
  heightMaxOptionLabel,
  heightOptionLabel,
  INCOME_MAX_OPTIONS,
  INCOME_OPTIONS,
  incomeMaxLabel,
  incomeOptionLabel,
  prefectures,
  REGIONS,
} from "../engine/dataset";
import { useI18n } from "../i18n";
import type { Conditions, Marital, Sex } from "../engine/types";

interface Props {
  conditions: Conditions;
  onChange: (next: Conditions) => void;
  onReset: () => void;
  /** 見出し。婚活シミュレーターでは「相手の希望条件」として使う。 */
  title?: string;
  /** 見出しの id。同じ画面に複数置く場合に重複を避ける。 */
  headingId?: string;
  /** 婚活の相手としては有配偶者を選べないため、選択肢から外す。 */
  excludeMarried?: boolean;
}

const MARITAL_CHOICES: { value: Marital; label: string }[] = [
  { value: "never", label: "未婚" },
  { value: "married", label: "有配偶（既婚）" },
  { value: "widowed", label: "死別" },
  { value: "divorced", label: "離別" },
];

const REGION_EN: Record<string, string> = {
  "北海道": "Hokkaido",
  "東北": "Tohoku",
  "関東": "Kanto",
  "中部": "Chubu",
  "近畿": "Kansai",
  "中国": "Chugoku",
  "四国": "Shikoku",
  "九州・沖縄": "Kyushu & Okinawa",
};

export function FilterPanel({
  conditions,
  onChange,
  onReset,
  title = "条件",
  headingId = "filters-heading",
  excludeMarried = false,
}: Props) {
  const { lang, tr, age, incomeRange, heightRange, pref } = useI18n();
  const [query, setQuery] = useState("");
  const update = (patch: Partial<Conditions>) => onChange({ ...conditions, ...patch });

  const changeAgeFrom = (index: number) => {
    update({ ageFrom: Math.min(index, conditions.ageTo) });
  };
  const changeAgeTo = (index: number) => {
    update({ ageTo: Math.max(index, conditions.ageFrom) });
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return prefectures;
    return prefectures.filter(
      (p) =>
        p.label.includes(needle) ||
        p.code.includes(needle) ||
        (pref(p.code) ?? "").toLowerCase().includes(needle),
    );
  }, [query, pref]);

  const togglePrefecture = (code: string) => {
    if (code === "00000") {
      update({ prefectures: ["00000"] });
      return;
    }
    const current = conditions.prefectures.filter((c) => c !== "00000");
    const next = current.includes(code) ? current.filter((c) => c !== code) : [...current, code];
    update({ prefectures: next.length > 0 ? next : ["00000"] });
  };

  const applyRegion = (codes: string[]) => {
    const current = conditions.prefectures.filter((c) => c !== "00000");
    const allSelected = codes.every((code) => current.includes(code));
    const next = allSelected
      ? current.filter((code) => !codes.includes(code))
      : [...new Set([...current, ...codes])];
    update({ prefectures: next.length > 0 ? next : ["00000"] });
  };

  const toggleMarital = (value: Marital) => {
    if (value === "any") {
      update({ maritals: ["any"] });
      return;
    }
    const current = conditions.maritals.includes("any") ? [] : conditions.maritals;
    const next = current.includes(value) ? current.filter((m) => m !== value) : [...current, value];
    update({ maritals: next.length > 0 ? next : ["any"] });
  };

  const selectNoSpouse = () => {
    const next: Marital[] = ["never", "widowed", "divorced"];
    const current = conditions.maritals.includes("any") ? [] : conditions.maritals;
    const same = next.length === current.length && next.every((m) => current.includes(m));
    update({ maritals: same ? ["any"] : next });
  };

  const prefectureSummary = () => {
    if (conditions.prefectures.includes("00000")) return tr("全国");
    if (lang !== "en") {
      return conditions.prefectures
        .map((code) => prefectures.find((p) => p.code === code)?.label ?? code)
        .join("、");
    }
    if (conditions.prefectures.length === 47) return "All 47 prefectures";
    if (conditions.prefectures.length <= 3) {
      return conditions.prefectures.map((code) => pref(code)).join(", ");
    }
    return `${conditions.prefectures.length} prefectures`;
  };

  const incomeApplied = conditions.incomeMin > 0 || conditions.incomeMax > 0;
  const anyMarital = conditions.maritals.includes("any");
  const noSpouseSelected =
    !anyMarital &&
    ["never", "widowed", "divorced"].every((m) => conditions.maritals.includes(m as Marital)) &&
    conditions.maritals.length === 3;

  return (
    <section className="filters" aria-labelledby={headingId}>
      <div className="filters-head">
        <h2 id={headingId}>{tr(title)}</h2>
        <button type="button" className="text-button" onClick={onReset}>
          {tr("リセット")}
        </button>
      </div>

      <fieldset className="field field-sex">
        <legend>{tr("相手の性別")}</legend>
        <div className="segmented" role="radiogroup" aria-label={tr("相手の性別")}>
          {(
            [
              { value: "male", label: "男性" },
              { value: "female", label: "女性" },
            ] as { value: Sex; label: string }[]
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={conditions.sex === option.value}
              className={conditions.sex === option.value ? "segment is-active" : "segment"}
              onClick={() => update({ sex: option.value })}
            >
              {tr(option.label)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <span className="field-label" id="age-label">
          {tr("年齢")}
        </span>
        <div className="age-range" role="group" aria-labelledby="age-label">
          <select
            aria-label={tr("年齢（下限）")}
            value={conditions.ageFrom}
            onChange={(event) => changeAgeFrom(Number(event.target.value))}
          >
            {ageClasses.map((item, index) => (
              <option key={item.code} value={index}>
                {lang === "en" ? age(index) : item.label}
              </option>
            ))}
          </select>
          <span className="range-sep" aria-hidden="true">
            –
          </span>
          <select
            aria-label={tr("年齢（上限）")}
            value={conditions.ageTo}
            onChange={(event) => changeAgeTo(Number(event.target.value))}
          >
            {ageClasses.map((item, index) => (
              <option key={item.code} value={index}>
                {lang === "en" ? age(index) : item.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field field-prefectures">
        <span className="field-label" id="pref-label">
          {tr("都道府県")}
        </span>
        <div className="pref-summary" aria-live="polite">
          {prefectureSummary()}
        </div>
        <details className="pref-picker">
          <summary>{tr("都道府県を選ぶ")}</summary>
          <div className="pref-quick">
            <button type="button" className="chip" aria-pressed={conditions.prefectures[0] === "00000"} onClick={() => update({ prefectures: ["00000"] })}>
              {tr("全国")}
            </button>
            {REGIONS.map((region) => {
              const active = region.codes.every((c) => conditions.prefectures.includes(c));
              return (
                <button
                  key={region.label}
                  type="button"
                  className={active ? "chip is-active" : "chip"}
                  aria-pressed={active}
                  onClick={() => applyRegion(region.codes)}
                >
                  {lang === "en" ? (REGION_EN[region.label] ?? region.label) : region.label}
                </button>
              );
            })}
          </div>
          <input
            type="search"
            className="pref-search"
            placeholder={lang === "en" ? "Filter by prefecture name" : "都道府県名で絞り込む"}
            aria-label={lang === "en" ? "Filter by prefecture name" : "都道府県名で絞り込む"}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className="pref-list" aria-labelledby="pref-label">
            {filtered.map((prefecture) => {
              const checked = conditions.prefectures.includes(prefecture.code);
              return (
                <li key={prefecture.code}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePrefecture(prefecture.code)}
                    />
                    <span>{lang === "en" ? pref(prefecture.code) : prefecture.label}</span>
                  </label>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="pref-empty">{lang === "en" ? "No matching prefecture." : "該当する都道府県がありません。"}</li>
            )}
          </ul>
        </details>
      </div>

      <fieldset className="field field-marital">
        <legend>{tr("婚姻歴")}</legend>
        <label className="check">
          <input type="checkbox" checked={anyMarital} onChange={() => toggleMarital("any")} />
          <span>{tr("こだわらない（総数）")}</span>
        </label>
        <div className="check-grid">
          {MARITAL_CHOICES.filter((choice) => !excludeMarried || choice.value !== "married").map((choice) => (
            <label key={choice.value} className="check">
              <input
                type="checkbox"
                checked={!anyMarital && conditions.maritals.includes(choice.value)}
                disabled={anyMarital}
                onChange={() => toggleMarital(choice.value)}
              />
              <span>{tr(choice.label)}</span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className={noSpouseSelected ? "chip is-active" : "chip"}
          aria-pressed={noSpouseSelected}
          onClick={selectNoSpouse}
        >
          {lang === "en" ? "No spouse (never + widowed + divorced)" : "配偶者なし（未婚＋死別＋離別）"}
        </button>
        {!anyMarital && conditions.maritals.some((m) => m !== "never" && m !== "any") && (
          <p className="field-note">
            {lang === "en"
              ? "Income distributions for this marital status are not published, so the income filter uses the distribution for all marital statuses."
              : "この婚姻歴の所得分布は公表されていないため、年収条件は「婚姻歴を問わない分布」で近似します。"}
          </p>
        )}
      </fieldset>

      <fieldset className="field field-income">
        <legend>{tr("年収")}</legend>
        <div className="age-range">
          <select
            aria-label={tr("年収の下限")}
            value={conditions.incomeMin}
            onChange={(event) => {
              const incomeMin = Number(event.target.value);
              update({ incomeMin, incomeMax: incomeMin > 0 && incomeMin >= conditions.incomeMax && conditions.incomeMax > 0 ? 0 : conditions.incomeMax });
            }}
          >
            {INCOME_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {lang === "en" ? incomeRange(value, 0) : incomeOptionLabel(value)}
              </option>
            ))}
          </select>
          <span className="range-sep" aria-hidden="true">
            –
          </span>
          <select
            aria-label={tr("年収の上限")}
            value={conditions.incomeMax}
            onChange={(event) => {
              const incomeMax = Number(event.target.value);
              update({ incomeMax, incomeMin: incomeMax > 0 && conditions.incomeMin >= incomeMax ? 0 : conditions.incomeMin });
            }}
          >
            {INCOME_MAX_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {lang === "en" ? (value === 0 ? "No upper limit" : `up to ¥${value / 100}M`) : incomeMaxLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <p className="field-note">
          {incomeApplied
            ? lang === "en"
              ? "People with unknown income or no job are treated as not matching, so this is a lower bound."
              : "所得不詳・無業の人は条件を満たさないものとして下限を推計します。"
            : lang === "en"
              ? "No income filter: the count up to marital status is returned."
              : "所得では絞り込まず、婚姻歴までの人数を返します。"}
        </p>
      </fieldset>

      <fieldset className="field field-height">
        <legend>{lang === "en" ? "Height (optional)" : "身長（参考）"}</legend>
        <div className="age-range">
          <select
            aria-label={tr("身長（下限）")}
            value={conditions.heightMin ?? 0}
            onChange={(event) => {
              const next = Number(event.target.value);
              const max = conditions.heightMax ?? 0;
              // 下限が上限以上になったら、上限を外す（入力途中で破綻させない）。
              update({ heightMin: next, heightMax: max > 0 && next >= max ? 0 : max });
            }}
          >
            {HEIGHT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {lang === "en" ? heightRange(value, 0) : heightOptionLabel(value)}
              </option>
            ))}
          </select>
          <span className="range-sep">–</span>
          <select
            aria-label={tr("身長（上限）")}
            value={conditions.heightMax ?? 0}
            onChange={(event) => {
              const next = Number(event.target.value);
              const min = conditions.heightMin ?? 0;
              update({ heightMax: next, heightMin: min > 0 && next > 0 && next <= min ? 0 : min });
            }}
          >
            {HEIGHT_MAX_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {lang === "en" ? (value === 0 ? "No upper limit" : `under ${value}cm`) : heightMaxOptionLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <p className="field-note">
          {lang === "en"
            ? "Height uses a normal distribution with the 2024 mean and standard deviation. It is a rough assumption, not an observed distribution, and ignores correlation with income."
            : "身長は2024年の平均値と標準偏差から正規分布を仮定して範囲に入る割合を出した参考値です。実測の分布ではなく、年収との相関も考えていません。"}
        </p>
      </fieldset>
    </section>
  );
}
