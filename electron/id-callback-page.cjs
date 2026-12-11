'use strict';
// Self-contained browser handoff. Never load external assets on an OAuth callback.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const scrub="try{history.replaceState(null,'','/id/callback')}catch{}";
const scriptHash=createHash('sha256').update(scrub).digest('base64');
const CSP="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-"+scriptHash+"'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const states={
 received:{title:'Continue in Chomp',body:'Your sign-in response has been received. Chomp will finish connecting to ID and check your access.',hint:'You can close this tab and return to the app.',kind:'received'},
 cancelled:{title:'Sign-in not completed',body:'No connection was made. Return to Chomp to try again whenever you are ready.',hint:'You can safely close this tab.',kind:'cancelled'},
 invalid:{title:'This sign-in link is invalid',body:'This response could not be matched to your sign-in request. Start a new sign-in from Chomp.',hint:'You can safely close this tab.',kind:'cancelled'}
};
function callbackPage(state){
 const s=states[state]||states.invalid;
 const logo='data:image/svg+xml;base64,'+fs.readFileSync(path.join(__dirname,'id-logo-white.svg')).toString('base64');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>'+s.title+' — ID</title><style>'+
 ':root{color-scheme:dark;--ink:#f0f4ff;--muted:#a9b8d0;--line:rgba(176,206,255,.19);--glass:rgba(25,40,76,.54);--base:#05081a;--blue:#1a7eff}*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100svh;display:grid;grid-template-rows:auto 1fr auto;background:radial-gradient(ellipse at 18% 0%,rgba(26,100,255,.16),transparent 54%),radial-gradient(ellipse at 87% 95%,rgba(0,180,255,.11),transparent 52%),var(--base);color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}header{display:flex;align-items:center;justify-content:center;padding:26px 24px}header img{width:44px;height:44px;object-fit:contain}.brand{display:flex;align-items:center;gap:9px;font-size:22px;font-weight:760;letter-spacing:-.05em}main{display:grid;place-items:center;padding:24px 20px 48px}.panel{position:relative;isolation:isolate;width:min(100%,460px);padding:clamp(30px,7vw,54px);border:1px solid var(--line);border-radius:32px;text-align:center;background:linear-gradient(150deg,rgba(129,180,255,.10),transparent 55%),var(--glass);box-shadow:0 34px 100px -36px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.12);backdrop-filter:blur(32px) saturate(1.5)}.panel:before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 1px 0 0 rgba(255,255,255,.08),inset -1px 0 0 rgba(92,192,255,.09)}.mark{width:76px;height:76px;margin:0 auto 28px;display:grid;place-items:center;border-radius:25px;color:white;background:linear-gradient(150deg,#2090ff,#0060e0);box-shadow:0 15px 36px rgba(26,126,255,.32),inset 0 1px 0 rgba(255,255,255,.28)}.mark svg{width:37px;height:37px}.cancelled .mark{color:var(--ink);background:var(--glass);box-shadow:inset 0 0 0 1px var(--line)}h1{font-size:clamp(29px,6vw,39px);letter-spacing:-.045em;line-height:1.12;margin:0 0 16px;font-weight:760}p{margin:0;color:var(--muted);line-height:1.65}.hint{margin-top:30px;padding-top:23px;border-top:1px solid var(--line);font-size:14px}footer{text-align:center;color:var(--muted);font-size:12px;padding:18px 24px 30px;letter-spacing:.025em}@media(prefers-color-scheme:light){:root{color-scheme:light;--ink:#14203b;--muted:#465b78;--base:#f2f4f8;--glass:rgba(255,255,255,.77);--line:rgba(38,83,153,.17)}.panel{box-shadow:0 30px 80px -36px rgba(42,92,166,.31),inset 0 1px 0 white}.brand img{background:#152747;border-radius:11px;padding:4px}}'+
 '</style></head><body><header><div class="brand"><img src="'+logo+'" alt=""><span>ID</span></div></header><main><section class="panel '+s.kind+'" aria-labelledby="heading"><div class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(state==='received'?'<path d="m5 12 5 5L19 7"/>':'<path d="M12 7v6m0 4h.01"/><circle cx="12" cy="12" r="10"/>')+'</svg></div><h1 id="heading">'+s.title+'</h1><p>'+s.body+'</p><p class="hint">'+s.hint+'</p></section></main><footer>Sign in with ID</footer><script>'+scrub+'</script></body></html>';
}
function sendCallback(response,state,status=200){
 response.setHeader('Content-Type','text/html; charset=utf-8');
 response.setHeader('Content-Security-Policy',CSP);
 response.setHeader('X-Frame-Options','DENY');
 response.writeHead(status);response.end(callbackPage(state));
}
module.exports={callbackPage,sendCallback,CSP};
