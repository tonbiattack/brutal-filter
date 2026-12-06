/**
 * プロフィール信頼性の感度分析（#19）。
 *
 * 条件に合うと「申告」した人のうち、実際に条件を満たす人の割合を推定する。
 * 特定の個人が嘘をついているかを判定するモデルではない。
 *
 *   q: 対象母集団の真正適合率
 *   f: 条件に合わない人が「合う」と申告する確率（偽陽性率）
 *   s: 条件に合う人が「合う」と申告する確率（感度。初期値は100%）
 *   r = q*s / (q*s + (1-q)*f)
 */

export interface CredibilityInputs {
  enabled: boolean;
  /** 対象母集団の真正適合率（0〜1）。null は未設定。 */
  q: number | null;
  /** 条件非適合の申告率 f（0〜1）。null は未設定。 */
  falsePositive: number | null;
  /** 真正適合者の申告率 s（0〜1）。null は未設定。 */
  sensitivity: number | null;
}

export const DEFAULT_CREDIBILITY: CredibilityInputs = {
  enabled: false,
  q: null,
  falsePositive: null,
  sensitivity: 1,
};

/** 感度分析に使う偽陽性率の例。実測値ではない。 */
export const FALSE_POSITIVE_SENSITIVITY = [0, 0.01, 0.03, 0.05, 0.1];

export interface CredibilityResult {
  available: boolean;
  q: number | null;
  f: number | null;
  s: number | null;
  /** 自称適合者のうち真正に適合する人の割合。 */
  r: number | null;
  /** 自称適合者のうち条件非適合の申告の割合（1-r）。 */
  nonMatchShare: number | null;
  reason?: string;
}

export function computeCredibility(inputs: CredibilityInputs): CredibilityResult {
  const { q, falsePositive: f, sensitivity: s } = inputs;
  const empty: CredibilityResult = {
    available: false,
    q,
    f,
    s,
    r: null,
    nonMatchShare: null,
  };

  if (q === null || f === null || s === null) {
    return {
      ...empty,
      reason: "真正適合率・偽陽性率・感度のうち、未設定の項目があります。",
    };
  }

  const valid = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;
  if (!valid(q) || !valid(f) || !valid(s)) {
    return { ...empty, reason: "値は0〜100%の範囲で入力してください。" };
  }

  const numerator = q * s;
  const denominator = numerator + (1 - q) * f;
  if (denominator <= 0) {
    return {
      ...empty,
      reason: "条件を満たす人の割合と申告率がともに0のため、割合を計算できません。",
    };
  }

  const r = numerator / denominator;
  return {
    available: true,
    q,
    f,
    s,
    r,
    nonMatchShare: 1 - r,
  };
}

/** 自称適合者 n 人のうち、真正に適合する人の期待値。 */
export function expectedGenuine(n: number, r: number | null): number | null {
  if (r === null || !Number.isFinite(n) || n < 0) return null;
  return n * r;
}

/**
 * 補正前後の成立シナリオを比べる。
 * 補正前 = 1-(1-p)^n、補正後 = 1-(1-r*p)^n。
 * どちらも単純化モデルの仮定値で、実際の結婚確率ではない。
 */
export interface CredibilityComparison {
  available: boolean;
  n: number;
  p: number | null;
  r: number | null;
  /** 自称適合者 n 人のうち真正候補者の期待値。 */
  genuineCandidates: number | null;
  /** 補正前の成立シナリオ。 */
  base: number | null;
  /** 補正後の成立シナリオ。 */
  corrected: number | null;
  reason?: string;
}

export function compareScenarios(
  n: number,
  probability: number | null,
  r: number | null,
): CredibilityComparison {
  const empty: CredibilityComparison = {
    available: false,
    n,
    p: probability,
    r,
    genuineCandidates: null,
    base: null,
    corrected: null,
  };
  if (probability === null) {
    return { ...empty, reason: "候補者1人あたりの成立確率が未設定です。" };
  }
  if (r === null) {
    return { ...empty, reason: "真正適合率が算出できません。" };
  }
  if (n <= 0) {
    return {
      ...empty,
      available: true,
      base: 0,
      corrected: 0,
      genuineCandidates: 0,
    };
  }
  const base = 1 - Math.pow(1 - probability, n);
  const corrected = 1 - Math.pow(1 - r * probability, n);
  return {
    available: true,
    n,
    p: probability,
    r,
    genuineCandidates: n * r,
    base,
    corrected,
  };
}

export interface CredibilitySensitivityRow {
  f: number;
  r: number | null;
  corrected: number | null;
}

/** f を 0〜10% で動かしたときの r と補正後のシナリオ。例示であり実測値ではない。 */
export function credibilitySensitivity(
  inputs: CredibilityInputs,
  n: number,
  probability: number | null,
): CredibilitySensitivityRow[] {
  return FALSE_POSITIVE_SENSITIVITY.map((f) => {
    const result = computeCredibility({ ...inputs, falsePositive: f });
    const comparison = compareScenarios(n, probability, result.r);
    return {
      f,
      r: result.available ? result.r : null,
      corrected: comparison.available ? comparison.corrected : null,
    };
  });
}
