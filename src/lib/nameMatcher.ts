import type { Customer, NameMatchResult } from "../types";

const HONORIFICS = new Set([
  "bhai",
  "bhae",
  "sahab",
  "saab",
  "sahib",
  "ji",
  "jee",
  "janab",
  "mr",
  "mrs",
  "ms",
  "seth",
  "ustad",
  "chacha",
  "baji",
  "apa",
]);

const SPELLING_VARIANTS: Array<[RegExp, string]> = [
  [/\bmohammad\b|\bmohammed\b|\bmuhammed\b|\bmohd\b|\bmd\b/g, "muhammad"],
  [/\btarik\b/g, "tariq"],
  [/\brasheed\b/g, "rashid"],
  [/\bfaruk\b|\bfarooque\b|\bfaruq\b/g, "farooq"],
  [/\bkasim\b|\bqasem\b/g, "qasim"],
  [/\bemran\b/g, "imran"],
  [/\bshabir\b/g, "shabbir"],
  [/\brezwan\b/g, "rizwan"],
  [/\bosman\b/g, "usman"],
  [/\bzayn\b/g, "zain"],
  [/\bazeem\b/g, "azim"],
  [/\bwaqar\b|\bvakar\b/g, "waqar"],
  [/\bsaleem\b/g, "salim"],
  [/\bnadeem\b/g, "nadim"],
  [/\bwasim\b|\bwaseem\b/g, "wasim"],
  [/\bhakeem\b/g, "hakim"],
  [/\bbilaal\b/g, "bilal"],
];

export function normalizeName(raw: string): string {
  if (!raw) return "";
  let s = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [pattern, replacement] of SPELLING_VARIANTS) {
    s = s.replace(pattern, replacement);
  }

  const tokens = s
    .split(" ")
    .filter((token) => token.length > 0 && !HONORIFICS.has(token));

  // Normalize phonetic Roman Urdu vowel/double-letter differences
  const cleanedTokens = tokens.map((token) =>
    token
      .replace(/ee/g, "i")
      .replace(/oo/g, "u")
      .replace(/(.)\1+/g, "$1")
  );

  return cleanedTokens.join(" ").trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function nameSimilarity(rawA: string, rawB: string): number {
  const a = normalizeName(rawA);
  const b = normalizeName(rawB);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const tokensA = a.split(" ");
  const tokensB = b.split(" ");

  // Check if single-word name matches first name of a multi-word customer (e.g. "Aslam bhai" -> "Aslam Khan")
  if (tokensA.length === 1 && tokensB.length > 1 && tokensA[0] === tokensB[0]) {
    return 0.86;
  }
  if (tokensB.length === 1 && tokensA.length > 1 && tokensA[0] === tokensB[0]) {
    return 0.86;
  }

  // Token overlap bonus
  const overlap = tokensA.filter((t) => tokensB.includes(t)).length;
  const maxTokens = Math.max(tokensA.length, tokensB.length);
  const tokenScore = overlap / maxTokens;

  const maxLen = Math.max(a.length, b.length);
  const editScore = 1 - levenshteinDistance(a, b) / maxLen;

  return Math.max(editScore, tokenScore * 0.9);
}

export function matchCustomerName(
  rawName: string,
  customers: Customer[]
): NameMatchResult {
  const trimmed = rawName.trim();
  const normalizedInput = normalizeName(trimmed);

  if (!normalizedInput) {
    return {
      status: "new",
      matchedCustomerId: null,
      matchedCustomerName: null,
      confidence: 0,
      reason: "Customer name missing",
      candidates: [],
      userConfirmed: false,
    };
  }

  const scored = customers
    .map((c) => ({
      customer: c,
      exactNormalized: normalizeName(c.name) === normalizedInput,
      score: nameSimilarity(trimmed, c.name),
    }))
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  const candidates = scored
    .filter((s) => s.score >= 0.55)
    .slice(0, 4)
    .map((s) => ({
      id: s.customer.id,
      name: s.customer.name,
      score: s.score,
    }));

  if (top && top.exactNormalized) {
    return {
      status: "exact",
      matchedCustomerId: top.customer.id,
      matchedCustomerName: top.customer.name,
      confidence: 1,
      reason: `Matched existing customer "${top.customer.name}"`,
      candidates,
      userConfirmed: true,
    };
  }

  if (top && top.score >= 0.68) {
    return {
      status: "ambiguous",
      matchedCustomerId: top.customer.id,
      matchedCustomerName: top.customer.name,
      confidence: top.score,
      reason: `"${trimmed}" = "${top.customer.name}"?`,
      candidates,
      userConfirmed: false,
    };
  }

  return {
    status: "new",
    matchedCustomerId: null,
    matchedCustomerName: null,
    confidence: top ? top.score : 0,
    reason: `Will add "${trimmed}" as a new customer`,
    candidates,
    userConfirmed: true,
  };
}
