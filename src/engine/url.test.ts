import { afterEach, describe, expect, it, vi } from "vitest";
import { ageClasses } from "./dataset";
import {
  DEFAULT_CONDITIONS,
  parseConditions,
  parseScenarioList,
  parseSelf,
  parseShareState,
  partnerConditionsFromSearch,
  serializeConditions,
  serializeSelf,
  currentUrl,
} from "./url";
import { DEFAULT_SELF } from "./simulator";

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

describe("モードと自分の入力の共有", () => {
  it("mode=marriage でシミュレーター、無指定なら人口推計", () => {
    expect(parseShareState("?mode=marriage").mode).toBe("simulator");
    expect(parseShareState("").mode).toBe("estimate");
    expect(parseShareState("?mode=unknown").mode).toBe("estimate");
  });

  it("自分の入力は us=1 のときだけ復元する", () => {
    expect(parseShareState("?mode=marriage").includeSelf).toBe(true);
    expect(parseShareState("?mode=marriage&us=0").includeSelf).toBe(false);
    expect(parseShareState("?mode=marriage&us=1&usx=female&usa=33").includeSelf).toBe(true);
    expect(parseShareState("?s=female&a=2-4").includeSelf).toBe(false);
    expect(parseShareState("?mode=marriage").self).toBeNull();
    expect(parseShareState("?mode=marriage&us=1&usx=female&usa=33").self).not.toBeNull();
    // シミュレーターは us 未指定でも既定で含めるため、usx/usa があれば復元する。
    expect(parseShareState("?mode=marriage&usx=male&usa=29").self?.age).toBe(29);
    expect(parseShareState("?mode=marriage&us=0&usx=male&usa=29").self).toBeNull();
  });

  it("未指定と0円を区別して復元する", () => {
    const withZero = parseShareState("?us=1&usx=male&usa=30&usi=0&ush=170").self;
    expect(withZero?.income).toBe(0);
    expect(withZero?.height).toBe(170);
    expect(withZero?.prefecture).toBeNull();
    expect(withZero?.marital).toBeNull();
    expect(withZero?.months).toBeNull();

    const unspecified = parseShareState("?us=1&usx=male&usa=30").self;
    expect(unspecified?.income).toBeNull();
    expect(unspecified?.height).toBeNull();
  });

  it("不正な自分の入力は安全に落とす", () => {
    expect(parseShareState("?us=1&usx=x&usa=30").self).toBeNull();
    expect(parseShareState("?us=1&usx=male&usa=12").self).toBeNull();
    const parsed = parseShareState("?us=1&usx=male&usa=30&usi=333&ush=300&usp=99999&usm=married&usd=7").self;
    expect(parsed?.income).toBeNull();
    expect(parsed?.height).toBeNull();
    expect(parsed?.prefecture).toBeNull();
    expect(parsed?.marital).toBeNull();
    expect(parsed?.months).toBeNull();
  });

  it("自分の入力をシリアライズして戻せる（0 と未指定を保つ）", () => {
    const self = {
      sex: "female" as const,
      age: 41,
      prefecture: "13000" as string | null,
      income: 0 as number | null,
      height: null as number | null,
      marital: "divorced" as const,
      months: 6 as number | null,
    };
    const params = serializeSelf(self);
    params.set("us", "1");
    const parsed = parseSelf(params, true);
    expect(parsed).toEqual(self);
  });

  it("婚活期間は自分の入力とシナリオで共有する", () => {
    const state = parseShareState("?mode=marriage&us=1&usx=male&usa=30&usd=24&ue=3");
    expect(state.meetup.months).toBe(24);
    expect(state.meetup.meetingsPerMonth).toBe(3);
  });

  it("人口推計の旧URLはそのまま読める", () => {
    const state = parseShareState("?s=female&a=3-6&p=13000&m=never&i=500");
    expect(state.mode).toBe("estimate");
    expect(state.self).toBeNull();
    expect(state.conditions.sex).toBe("female");
  });
});

describe("partnerConditionsFromSearch", () => {
  it("URLに相手の性別が無ければ自分の逆を既定にする", () => {
    const partner = partnerConditionsFromSearch(DEFAULT_CONDITIONS, false, "male");
    expect(partner.sex).toBe("female");
  });

  it("URLに相手の性別があればそれを尊重する", () => {
    const male = { ...DEFAULT_CONDITIONS, sex: "male" as const };
    expect(partnerConditionsFromSearch(male, true, "male").sex).toBe("male");
  });

  it("相手から有配偶者を取り除く", () => {
    const partner = partnerConditionsFromSearch(
      { ...DEFAULT_CONDITIONS, maritals: ["never", "married"] },
      true,
      "female",
    );
    expect(partner.maritals).toEqual(["never"]);
  });

  it("有配偶者しか選ばれていなければ総数に戻す", () => {
    const partner = partnerConditionsFromSearch(
      { ...DEFAULT_CONDITIONS, maritals: ["married"] },
      true,
      "female",
    );
    expect(partner.maritals).toEqual(["any"]);
  });
});

describe("信頼性分析のパラメーター", () => {
  it("感度の指定が無ければ100%として復元する", () => {
    const state = parseShareState("?mode=marriage&us=1&uc=1&uf=3");
    expect(state.credibility.enabled).toBe(true);
    expect(state.credibility.falsePositive).toBeCloseTo(0.03, 10);
    expect(state.credibility.sensitivity).toBe(1);
  });

  it("明示された感度を優先する", () => {
    const state = parseShareState("?mode=marriage&us=1&uc=1&uf=3&usen=80");
    expect(state.credibility.sensitivity).toBeCloseTo(0.8, 10);
  });
});

describe("共有用リンクの us の扱い", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("自分を含めない共有リンクは us=0 を明示し、自分の属性を書かない", () => {
    vi.stubGlobal("window", { location: { origin: "https://example.com", pathname: "/" } });
    const url = currentUrl(DEFAULT_CONDITIONS, [], {
      mode: "simulator",
      self: { ...DEFAULT_SELF },
      includeSelf: false,
    });
    const params = new URL(url, "https://example.com").searchParams;
    expect(params.get("us")).toBe("0");
    expect(params.has("usx")).toBe(false);
    expect(params.has("usa")).toBe(false);
  });

  it("us 未指定のシミュレーターURLは、既定で自分を含む扱いになる", () => {
    const state = parseShareState("?mode=marriage&s=female&a=3-4");
    expect(state.includeSelf).toBe(true);
    expect(state.self).toBeNull();
  });
});
