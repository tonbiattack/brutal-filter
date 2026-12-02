import { describe, expect, it } from "vitest";
import { ageClasses } from "./dataset";
import { DEFAULT_CONDITIONS, parseConditions, serializeConditions } from "./url";

describe("URL の条件", () => {
  it("条件をクエリにして戻すと同じ条件になる", () => {
    const conditions = { ...DEFAULT_CONDITIONS, sex: "female" as const, ageFrom: 3, ageTo: 6 };
    const parsed = parseConditions(`?${serializeConditions(conditions)}`);
    expect(parsed).toEqual(conditions);
  });

  it("壊れた値は既定値に戻す", () => {
    const parsed = parseConditions("?s=x&a=9-2&p=zzz&m=xx&i=123");
    expect(parsed).toEqual(DEFAULT_CONDITIONS);
  });

  it("年齢の順序が逆のときは既定値を使う", () => {
    const parsed = parseConditions("?a=5-1");
    expect(parsed.ageFrom).toBe(DEFAULT_CONDITIONS.ageFrom);
    expect(parsed.ageTo).toBe(DEFAULT_CONDITIONS.ageTo);
  });

  it("範囲外の年齢は受け付けない", () => {
    const parsed = parseConditions(`?a=0-${ageClasses.length}`);
    expect(parsed.ageTo).toBe(DEFAULT_CONDITIONS.ageTo);
  });

  it("クエリが無ければ既定値", () => {
    expect(parseConditions("")).toEqual(DEFAULT_CONDITIONS);
  });
});
