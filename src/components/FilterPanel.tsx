import { ageClasses, INCOME_OPTIONS, incomeOptionLabel, maritalStatuses, prefectures } from "../engine/dataset";
import type { Conditions, Marital, Sex } from "../engine/types";

interface Props {
  conditions: Conditions;
  onChange: (next: Conditions) => void;
  onReset: () => void;
}

export function FilterPanel({ conditions, onChange, onReset }: Props) {
  const update = (patch: Partial<Conditions>) => onChange({ ...conditions, ...patch });

  const changeAgeFrom = (index: number) => {
    update({ ageFrom: Math.min(index, conditions.ageTo) });
  };
  const changeAgeTo = (index: number) => {
    update({ ageTo: Math.max(index, conditions.ageFrom) });
  };

  return (
    <section className="panel filters" aria-labelledby="filters-heading">
      <div className="panel-head">
        <h2 id="filters-heading">希望条件</h2>
        <button type="button" className="link-button" onClick={onReset}>
          リセット
        </button>
      </div>

      <fieldset className="field">
        <legend>相手の性別</legend>
        <div className="segmented" role="radiogroup" aria-label="相手の性別">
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
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="age-from">年齢</label>
        <div className="age-range">
          <select
            id="age-from"
            value={conditions.ageFrom}
            onChange={(event) => changeAgeFrom(Number(event.target.value))}
          >
            {ageClasses.map((age, index) => (
              <option key={age.code} value={index}>
                {age.label}
              </option>
            ))}
          </select>
          <span aria-hidden="true">〜</span>
          <select
            aria-label="年齢の上限"
            value={conditions.ageTo}
            onChange={(event) => changeAgeTo(Number(event.target.value))}
          >
            {ageClasses.map((age, index) => (
              <option key={age.code} value={index}>
                {age.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <label htmlFor="prefecture">都道府県</label>
        <select
          id="prefecture"
          value={conditions.prefecture}
          onChange={(event) => update({ prefecture: event.target.value })}
        >
          {prefectures.map((prefecture) => (
            <option key={prefecture.code} value={prefecture.code}>
              {prefecture.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="marital">婚姻歴</label>
        <select
          id="marital"
          value={conditions.marital}
          onChange={(event) => update({ marital: event.target.value as Marital })}
        >
          {maritalStatuses.map((status) => (
            <option key={status.code} value={status.code}>
              {status.label}
            </option>
          ))}
        </select>
        {conditions.marital !== "any" && conditions.marital !== "never" && (
          <p className="field-note">
            この婚姻歴の所得分布は公表されていないため、年収条件は「婚姻歴を問わない分布」で近似します。
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="income">年収の下限</label>
        <select
          id="income"
          value={conditions.incomeMin}
          onChange={(event) => update({ incomeMin: Number(event.target.value) })}
        >
          {INCOME_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {incomeOptionLabel(value)}
            </option>
          ))}
        </select>
        <p className="field-note">所得不詳・無業の人は条件を満たさないものとして下限を推計します。</p>
      </div>
    </section>
  );
}
