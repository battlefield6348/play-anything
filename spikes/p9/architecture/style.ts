export const CSS = `
:root{color-scheme:dark;--sky:#141b33;--wall:#26325a;--lit:#ffd66b;--ink:#eef1fb;--soft:#aab4d6;--ok:#5fd39a;--bad:#ff7b6b;--paper:#fff8e6}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:var(--sky);color:var(--ink);font:17px/1.6 system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif}
main{width:min(1240px,100% - 32px);margin:20px auto;display:flex;flex-direction:column;gap:14px}
h1,h2,p,ul{margin:0}h1{font-size:32px}h2{font-size:23px}
button{font:inherit;color:inherit;cursor:pointer}
.go{align-self:flex-start;background:var(--lit);color:#2b2204;border:0;border-radius:12px;padding:12px 28px;font-weight:700}
.quiet{background:none;border:1px solid #55628f;border-radius:10px;padding:4px 12px;font-size:15px}
button:focus-visible,summary:focus-visible,pre:focus-visible{outline:3px solid #7fb2ff;outline-offset:2px}
.soft{color:var(--soft);font-size:15px}
.bar{display:flex;align-items:center;gap:18px;min-height:40px}.bar h2{flex:1}
.hearts{font-size:22px;color:var(--bad);letter-spacing:3px}
.combo{color:var(--lit);font-weight:700;min-width:96px}
kbd{border:1px solid #55628f;border-radius:6px;padding:1px 8px;font:inherit;font-size:15px}
.scene{position:relative;display:grid;grid-template-columns:repeat(6,1fr);min-width:940px;height:430px}
.out{display:flex;align-items:flex-start;justify-content:center;padding-top:14px;color:var(--soft)}
.room{position:relative;display:flex;flex-direction:column;align-items:center;gap:0;border:3px solid #3b4a80;border-radius:14px 14px 0 0;background:var(--wall);padding:8px 4px;text-align:center;margin:0 3px;transition:background .15s}
.room b{font-size:20px}.room small{color:var(--soft);font-size:13px;line-height:1.35}
.room code{font:12px/1.35 ui-monospace,Consolas,monospace;color:#bcd0ff;overflow-wrap:anywhere}
.room.here{background:#55502f;border-color:var(--lit)}
.room.hint{border-color:var(--ok);box-shadow:0 0 0 4px #5fd39a66}
.scene.tall{height:504px;padding-top:74px}
.bridge{position:absolute;top:0;left:25%;width:33.4%;height:74px;border:3px dashed #7fb2ff;border-bottom:0;border-radius:16px 16px 0 0;text-align:center;font-size:13px;line-height:20px;color:#bcd0ff}
.tool{position:absolute;bottom:88px;transform:translateX(-50%);background:var(--lit);color:#2b2204;border-radius:8px;padding:2px 10px;font-size:14px;font-weight:700;pointer-events:none}
.card.trial{height:auto;overflow:visible}.card.trial span{display:block;font-weight:700}
.card.fine{outline:4px solid var(--ok)}.card.wrong{outline:4px solid var(--bad)}.card.fine span{color:#176b43}.card.wrong span{color:#a62c1f}
.plain{list-style:none;padding:0}.row{display:flex;gap:12px;align-items:center}
.go:disabled{opacity:.4}
.you{position:absolute;bottom:4px;width:64px;margin-left:-32px;pointer-events:none}
.card{position:absolute;width:15.4%;margin-left:-7.7%;height:58px;border-radius:9px;background:var(--paper);color:#2a2a2a;padding:3px 8px;font-size:14px;line-height:1.3;box-shadow:0 3px 9px #0007;pointer-events:none;overflow:hidden;text-align:left}
.card b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card.leaked{background:#ffc5bc;outline:3px solid var(--bad)}
.card.caught{outline:4px solid var(--ok);animation:up .55s forwards}
.card.passed{outline:4px solid #7fb2ff;animation:fade .55s forwards}
@keyframes up{40%{transform:rotate(-5deg) scale(1.12)}to{transform:translateY(-70px) rotate(-9deg);opacity:0}}
@keyframes fade{to{opacity:0}}
.shake{animation:shake .3s}
@keyframes shake{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
@media (prefers-reduced-motion:reduce){.shake,.card.caught,.card.passed{animation:none}}
.book{display:grid;grid-template-columns:repeat(6,1fr);min-width:940px;font-size:14px;line-height:1.4}
.book div{padding:0 8px;display:flex;flex-direction:column;gap:5px}
.chip{background:#1f2a4d;border-left:4px solid var(--lit);border-radius:6px;padding:4px 7px}
#say{min-height:52px;border-radius:12px;background:#1f2a4d;padding:12px 16px}
#say.no{background:#5b2730}#say.yes{background:#1f4a3a}
.panel{background:#1f2a4d;border:2px solid var(--lit);border-radius:14px;padding:16px 20px;display:flex;flex-direction:column;gap:10px}
.below{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);width:min(900px,100% - 32px);max-height:75vh;overflow:auto;border-radius:14px;box-shadow:0 8px 40px #000a}
summary{cursor:pointer}
pre{margin:6px 0 12px;padding:8px 0;overflow:auto;background:#0b1020;border-radius:8px;font:13px/1.6 ui-monospace,Consolas,monospace;tab-size:2}
pre div{padding:0 12px;width:max-content;min-width:100%}pre .hit{background:#665013}
pre i{display:inline-block;width:42px;color:#8d99bf;font-style:normal;user-select:none}
.map{display:flex;flex-direction:column;gap:10px}.map section{background:var(--wall);border-radius:12px;padding:12px 16px}
.map code{color:#bcd0ff}
ul{padding-left:22px}
`;
