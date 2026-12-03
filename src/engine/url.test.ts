import { describe, expect, it } from "vitest";
import { ageClasses } from "./dataset";
import { DEFAULT_CONDITIONS, parseConditions, parseScenarioList, serializeConditions } from "./url";

describe("URL の条件", () => {
  it("条件をクエリにして戻すと同じ条件になる", () => {
    const conditions = { ...DEFAULT_CONDITIONS, sex: "female" as const, ageFrom: 3, ageTo: 6 };
    const parsed = parseConditions(`?${serializeConditions(conditions)}`);
    expect(parsed).toEqual(conditions);
  });

  it("複数の都道府県・婚姻歴・年収範囲を往復できる", () => {
    const conditions = {
      ...DEFAULT_CONDITIONS,
      prefectures: ["13000", "14000"],
      maritals: ["never", "divorced"] as const,
      incomeMin: 500,
      incomeMax: 800,
    };
    const parsed = parseConditions(`?${serializeConditions({ ...conditions, maritals: [...conditions.maritals] })}`);
    expect(parsed.prefectures).toEqual(["13000", "14000"]);
    expect(parsed.maritals).toEqual(["never", "divorced"]);
    expect(parsed.incomeMin).toBe(500);
    expect(parsed.incomeMax).toBe(800);
  });

  it("旧形式（単一の都道府県・婚姻歴・下限のみ）を読める", () => {
    const parsed = parseConditions("?s=female&a=3-6&p=13000&m=never&i=500");
    expect(parsed.prefectures).toEqual(["13000"]);
    expect(parsed.maritals).toEqual(["never"]);
    expect(parsed.incomeMin).toBe(500);
    expect(parsed.incomeMax).toBe(0);
  });

  it("重複した都道府県は1つにまとめる", () => {
    const parsed = parseConditions("?p=13000,13000,14000");
    expect(parsed.prefectures).toEqual(["13000", "14000"]);
  });

  it("全国と個別都道府県が混ざったら全国だけにする", () => {
    const parsed = parseConditions("?p=00000,13000");
    expect(parsed.prefectures).toEqual(["00000"]);
  });

  it("婚姻歴「こだわらない」は他の選択を打ち消す", () => {
    const parsed = parseConditions("?m=any,never");
    expect(parsed.maritals).toEqual(["any"]);
  });

  it("空の選択は「すべて」ではなく既定値に戻す", () => {
    expect(parseConditions("?p=&m=").prefectures).toEqual(DEFAULT_CONDITIONS.prefectures);
    expect(parseConditions("?p=&m=").maritals).toEqual(DEFAULT_CONDITIONS.maritals);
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

  it("年収の下限・上限が逆転していたら入れ替える", () => {
    const parsed = parseConditions("?i=800-500");
    expect(parsed.incomeMin).toBe(500);
    expect(parsed.incomeMax).toBe(800);
  });

  it("年収の上下が同じなら下限のみとして扱う", () => {
    const parsed = parseConditions("?i=500-500");
    expect(parsed.incomeMin).toBe(500);
    expect(parsed.incomeMax).toBe(0);
  });

  it("身長の下限を往復でき、候補外の値は無視する", () => {
    const parsed = parseConditions("?h=170");
    expect(parsed.heightMin).toBe(170);
    expect(parseConditions("?h=163").heightMin).toBe(0);
    expect(serializeConditions({ ...DEFAULT_CONDITIONS, heightMin: 170 })).toContain("h=170");
  });

  it("クエリが無ければ既定値", () => {
    expect(parseConditions("")).toEqual(DEFAULT_CONDITIONS);
  });
});

describe("身長の範囲と比較用の条件セット", () => {
  it("旧形式の h=170 は下限だけとして読む", () => {
    const parsed = parseConditions("?h=170");
    expect(parsed.heightMin).toBe(170);
    expect(parsed.heightMax).toBe(0);
  });

  it("h=160-180 は範囲として読み、往復できる", () => {
    const conditions = { ...DEFAULT_CONDITIONS, heightMin: 160, heightMax: 180 };
    const query = serializeConditions(conditions);
    expect(query).toContain("h=160-180");
    const parsed = parseConditions(`?${query}`);
    expect(parsed.heightMin).toBe(160);
    expect(parsed.heightMax).toBe(180);
  });

  it("h=-180 は上限だけとして読む", () => {
    const parsed = parseConditions("?h=-180");
    expect(parsed.heightMin).toBe(0);
    expect(parsed.heightMax).toBe(180);
  });

  it("上下限が逆転したら入れ替え、選択肢にない値は無視する", () => {
    expect(parseConditions("?h=180-160").heightMin).toBe(160);
    expect(parseConditions("?h=180-160").heightMax).toBe(180);
    expect(parseConditions("?h=163").heightMin).toBe(0);
    expect(parseConditions("?h=abc").heightMax).toBe(0);
  });

  it("比較用の条件セットをURLから復元する", () => {
    const first = { ...DEFAULT_CONDITIONS, sex: "female" as const, incomeMin: 300 };
    const second = { ...DEFAULT_CONDITIONS, prefectures: ["13000"], heightMin: 170 };
    const params = new URLSearchParams(
      `sc=${encodeURIComponent(serializeConditions(first))}&sc=${encodeURIComponent(serializeConditions(second))}`,
    );
    const list = parseScenarioList(params);
    expect(list).toHaveLength(2);
    expect(list[0].conditions.sex).toBe("female");
    expect(list[0].conditions.incomeMin).toBe(300);
    expect(list[1].conditions.prefectures).toEqual(["13000"]);
    expect(list[1].conditions.heightMin).toBe(170);
  });
});
