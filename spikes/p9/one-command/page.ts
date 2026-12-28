// The page. Everything from the AI or the repository enters through the JSON below, with `<`
// escaped, and is shown with textContent only.
import type { Shown } from './quiz.ts';

export interface PageData extends Shown {
  made: { ai: string; model: string; when: string };
}
const CSS = `
:root{color-scheme:light;--ink:#22302b;--soft:#5d6b65;--line:#d8d3c4;--paper:#fffdf6;--ok:#1f7a4d;--bad:#b3392f;--go:#1d5fbf}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:#efe9da;color:var(--ink);font:17px/1.65 system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif;display:flex;flex-direction:column}
main{flex:1;width:min(880px,100% - 32px);margin:28px auto;display:flex;flex-direction:column;gap:16px}
h1,h2{margin:0;line-height:1.35;overflow-wrap:anywhere}
h1{font-size:30px}h2{font-size:26px}
p{margin:0;overflow-wrap:anywhere}
button{font:inherit;color:inherit;cursor:pointer;border-radius:12px;border:2px solid var(--line);background:var(--paper);padding:12px 16px;text-align:left;overflow-wrap:anywhere}
button:hover{border-color:var(--go)}
button:focus-visible,summary:focus-visible,pre:focus-visible{outline:3px solid var(--go);outline-offset:2px}
.main{background:var(--go);border-color:var(--go);color:#fff;font-weight:700;align-self:flex-start;padding:12px 26px}
.soft{color:var(--soft);font-size:15px}
.dots{display:flex;gap:8px;align-items:center}
.dots i{width:12px;height:12px;border-radius:50%;background:var(--line)}
.dots i.past{background:var(--ok)}.dots i.now{background:var(--go)}
#items{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.item{display:flex;flex-direction:column;gap:4px;border-left-width:8px}
.item b{font-size:18px}
.item.ok{border-left-color:var(--ok)}.item.bad{border-left-color:var(--bad)}
.item.ok span{color:var(--ok)}.item.bad span{color:var(--bad)}
.item[aria-expanded=true]{border-block-color:var(--go);border-right-color:var(--go)}
#detail{background:var(--paper);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px}
#actions{display:flex;flex-wrap:wrap;gap:10px}
#say{min-height:58px;padding:14px 16px;border-radius:12px;background:#e3ecf8}
#say.no{background:#f8e2de}#say.yes{background:#dcefe3}
.hot{animation:hot 1.1s infinite alternate;border-color:#d98a00!important}
@keyframes hot{to{box-shadow:0 0 0 6px #f2b84480}}
@media (prefers-reduced-motion:reduce){.hot{animation:none;box-shadow:0 0 0 5px #f2b844}}
details{background:var(--paper);border-radius:12px;padding:12px 16px}
summary{cursor:pointer;font-weight:600}
pre{margin:8px 0 14px;padding:10px 0;overflow:auto;background:#1c2523;color:#e7ece9;border-radius:8px;font:13px/1.6 ui-monospace,Consolas,monospace;tab-size:2}
pre div{padding:0 12px;width:max-content;min-width:100%}
pre .hit{background:#665013}
pre i{display:inline-block;width:46px;color:#92a19b;font-style:normal;user-select:none}
ul{margin:0;padding-left:24px}
footer{padding:12px 16px;text-align:center;font-size:14px;color:var(--soft);overflow-wrap:anywhere}
`;

export function page(data: object, script: string, css = CSS) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const code = script.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  return (
    '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>Play Anything</title>' +
    '<meta name="viewport" content="width=device-width">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">` +
    `<style>${css}</style></head><body><main id="app"></main><footer id="foot"></footer>` +
    `<script type="application/json" id="data">${json}</script><script>${code}</script></body></html>\n`
  );
}
