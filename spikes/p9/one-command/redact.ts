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
  /\beyJ[\w-]{8,1000}\.[\w-]{8,4000}\.[\w-]*/g,
];
// Every repetition is bounded: the text is hostile, and an open one takes quadratic time (rule 7).
const NAME =
  '(?:passw(?:or)?d|passphrase|_pass(?![a-z])|secret|token|api_?key|access_?key|private_?key|credential|connection_?string|pwd)';
const VALUE = String.raw`(["'\`])((?:(?!\2)[^\\\n]|\\.){4,500})\2`;
const QUOTED = [
  // password: "…", secret = '…', const token: string = "…"
  String.raw`(${NAME}\w{0,40}["'\`]?\s{0,20}(?::\s{0,5}\w{1,40}\s{0,5})?[:=]{1,3}\s{0,20})`,
  // process.env.JWT_SECRET || "…"
  String.raw`(${NAME}\w{0,40}["'\`]?\]?\s{0,20}(?:\|\||\?\?)\s{0,20})`,
  // os.environ.get("DB_PASSWORD", "…")
  String.raw`((?:env|environ|config)\w{0,10}(?:\.get)?\(\s{0,5}["'\`]\w{0,40}${NAME}\w{0,40}["'\`]\s{0,5},\s{0,5})`,
].map((before) => new RegExp(before + VALUE, 'gi'));
const PLAIN = [
  // DB_PASSWORD=…
  /^([ \t]{0,40}(?:export[ \t]{1,5})?[A-Z][A-Z0-9_]{0,60}(?:PASSWORD|PASS|SECRET|TOKEN|KEY|PWD)[ \t]{0,5}=[ \t]{0,5})([^\s"'`;(]{4,500})(?=[ \t]{0,40}$)/gm,
  // "Server=db;Password=…;" with no spaces around the sign, unlike an assignment in code
  /([;"'`][ \t]{0,3}(?:password|pwd)=)([^;"'`\s()]{3,200})(?=[;"'`])/gi,
  // password: hunter22 in prose; a digit tells it from a type
  /(\b(?:password|passwd|secret|token)[ \t]{0,3}:[ \t]{0,3})(?=\S{0,60}\d)([^\s"'`,;(){}<>[\]]{6,200})(?=[ \t]{0,40}$)/gim,
];
const IN_URL = /(\b[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:/@"'`]{0,200}:)([^\s@/"'`]{1,500})(@)/gi;
const LONG = /[A-Za-z0-9+/_=-]{24,}/g;
const PEM =
  /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g;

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
  out = out.replace(IN_URL, `$1${MASK}$3`);
  for (const pattern of PLAIN) out = out.replace(pattern, `$1${MASK}`);
  for (const pattern of QUOTED) out = out.replace(pattern, `$1$2${MASK}$2`);
  return out.replace(LONG, (m) => (random(m) ? MASK : m));
}
