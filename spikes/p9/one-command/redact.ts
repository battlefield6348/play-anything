// Masks secrets before a file is sent or shown (T13). Line count and all other text stay the same.
// shortcut: patterns and entropy, so it cannot find every secret; the consent screen says so. Use a
// maintained rule set (gitleaks) before this leaves the spike.
const MASK = '[REDACTED]';
const KNOWN = [
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bgh[pousr]_\w{30,}/g,
  /\bgithub_pat_\w{30,}/g,
  /\bglpat-[\w-]{20,}/g,
  /\bsk-[\w-]{20,}/g,
  /\b[rs]k_(?:live|test)_\w{16,}/g,
  /\bxox[abeoprs]-[\w-]{10,}/g,
  /\bAIza[\w-]{35}/g,
  /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g,
];
// `password: "…"`, `API_KEY=…`; a value that is code (a call, a property) is not a literal.
const ASSIGNED =
  /((?:passw(?:or)?d|passphrase|secret|token|api_?key|access_?key|private_?key|credential|connection_?string|pwd)\w*["'`]?\s*(?::\s*\w+\s*)?[:=]{1,3}\s*)(["'`])((?:(?!\2)[^\\\n]|\\.){4,})\2/gi;
const BARE =
  /^(\s*(?:export\s+)?[A-Z][A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|KEY|PWD)\s*=\s*)([^\s"'`;(]{4,})\s*$/gm;
const IN_URL = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"'`]*:)([^\s@/"'`]+)(@)/gi;
const LONG = /[A-Za-z0-9+/_=-]{24,}/g;
const PEM = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;

function entropy(s: string) {
  const counts = new Map<string, number>();
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
  let bits = 0;
  for (const n of counts.values()) bits -= (n / s.length) * Math.log2(n / s.length);
  return bits;
}
// Keys and hashes, not identifiers or paths: camelCase splits into words, random text into scraps.
const random = (s: string) =>
  /^[0-9a-f]{32,}$/i.test(s) ||
  (/\d/.test(s) &&
    /[a-z]/.test(s) &&
    /[A-Z]/.test(s) &&
    entropy(s) > 3.8 &&
    s.length / s.match(/[A-Z]?[a-z]+|[A-Z]+|\d+/g)!.length < 3.5);

export function redact(text: string): string {
  let out = text.replace(PEM, (m) => m.replace(/[^\n]+/g, MASK));
  for (const pattern of KNOWN) out = out.replace(pattern, MASK);
  return out
    .replace(IN_URL, `$1${MASK}$3`)
    .replace(ASSIGNED, (_, before: string, quote: string) => `${before}${quote}${MASK}${quote}`)
    .replace(BARE, `$1${MASK}`)
    .replace(LONG, (m) => (random(m) ? MASK : m));
}
