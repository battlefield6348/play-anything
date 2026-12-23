// The page around the game. Repository text only enters through the JSON below, with `<` escaped,
// and the game shows it with textContent or canvas text only.
const CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:#1d2b26;color:#f4efe1;font:15px/1.5 system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif}
canvas#game{position:fixed;inset:0;width:100%;height:100%}
.box{position:fixed;background:#1b2030;border:3px solid #e0b354;border-radius:6px;padding:12px 16px;box-shadow:0 6px 0 #0006}
[hidden]{display:none!important}
#hud{left:16px;top:16px;width:min(430px,calc(100vw - 32px))}
#hud h1{font-size:16px;margin:0 0 4px;color:#ffd97a}
#hud p{margin:4px 0}
#guide{color:#8ff5ff;font-weight:600}
#hearts{color:#ff7272;font-size:20px;letter-spacing:3px}
.clue{display:block;margin:6px 0;padding:8px;background:#0d1119;color:#bdf5c9;font:13px/1.4 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
#where{left:50%;top:16px;transform:translateX(-50%);font-size:13px;padding:5px 12px}
#keys{left:16px;bottom:16px;font-size:13px;padding:6px 12px}
kbd{background:#f4efe1;color:#1b2030;border-radius:3px;padding:0 6px;font:12px ui-monospace,Consolas,monospace}
#map{position:fixed;right:16px;bottom:16px;border:3px solid #e0b354;border-radius:6px;background:#23372e}
#panel{right:16px;top:16px;width:min(620px,calc(100vw - 32px));max-height:calc(100vh - 32px);display:flex;flex-direction:column;z-index:2}
#panel h2{margin:0;font-size:18px;color:#ffd97a;overflow-wrap:anywhere}
#panel p{margin:3px 0;font-size:13px;overflow-wrap:anywhere}
#code{flex:1;min-height:60px;overflow:auto;margin:8px 0;padding:8px 0;background:#0d1119;font:13px/1.5 ui-monospace,Consolas,monospace;tab-size:2}
#code div{white-space:pre;padding:0 10px;width:max-content;min-width:100%}
#code .hot{background:#6a4d12}
#code span{display:inline-block;width:44px;color:#7f8aa3}
button{font:inherit;color:#1b2030;background:#ffd97a;border:0;border-radius:4px;padding:6px 14px;cursor:pointer}
button:focus-visible{outline:3px solid #7fd4ff}
#menu{inset:0;margin:auto;width:min(720px,calc(100vw - 32px));height:fit-content;max-height:calc(100vh - 32px);overflow:auto;z-index:3}
#menu h1{margin:0;color:#ffd97a;font-size:26px}
#quests{display:grid;gap:6px;margin:12px 0}
#quests button{display:flex;gap:12px;text-align:left;background:#2c3550;color:#f4efe1}
#quests button:hover,#quests button:focus{background:#43507a}
#quests b{flex:1;overflow-wrap:anywhere}
#toast{left:50%;top:38%;transform:translate(-50%,-50%);font-size:20px;text-align:center;pointer-events:none;z-index:4;white-space:pre-line;max-width:90vw}
`;

const BODY = `
<canvas id="game"></canvas>
<div id="where" class="box" hidden></div>
<div id="hud" class="box" hidden><h1 id="title"></h1><span id="hearts"></span> <span id="progress"></span><p id="goal"></p><code id="clue" class="clue"></code><p id="guide"></p></div>
<canvas id="map" width="230" height="170"></canvas>
<div id="keys" class="box"><kbd>WASD</kbd>／<kbd>方向鍵</kbd> 移動　<kbd>Shift</kbd> 跑步　<kbd>E</kbd> 查看　<kbd>F</kbd> 交付請求　<kbd>H</kbd> 顯示答案　<kbd>Q</kbd> 任務</div>
<div id="panel" class="box" hidden><h2 id="who"></h2><p id="meta"></p><p id="says"></p><div id="code" tabindex="0"></div><p id="imports"></p><p><button id="deliver">交付請求 (F)</button> <button id="close">離開 (Esc)</button></p></div>
<div id="toast" class="box" role="status" hidden></div>
<div id="menu" class="box"><h1 id="repo"></h1>
<p>你是一個剛抵達這個系統的<b>請求</b>。每個檔案是一間房間，每個函式是住在裡面的角色。</p>
<p>看目前這位角色的程式碼，找出<b>下一個被呼叫的函式</b>，走到它所在的房間，把請求交給它。交錯人會失去一顆心，按 <kbd>H</kbd> 直接顯示答案，但會少一顆星。</p>
<p><b>跟著藍色箭頭走</b>就會到下一站的房間。前幾個短任務會連要找的人都標出來。</p>
<div id="quests"></div><button id="free">自由探索</button></div>
`;

export function page(data: unknown, script: string) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const code = script.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  return (
    '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>Play Anything</title>' +
    '<meta name="viewport" content="width=device-width">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">` +
    `<style>${CSS}</style></head><body>${BODY}` +
    `<script type="application/json" id="data">${json}</script><script>${code}</script></body></html>\n`
  );
}
