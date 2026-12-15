const start=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Genesis Intel — Private Access</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#040d12;color:#edf9ff;font:16px/1.5 system-ui}
main{width:min(94%,920px);margin:4vh auto;position:relative}
video{position:fixed;width:100%;height:65svh;pointer-events:none;object-fit:contain;inset:0;opacity:.55}
article,section{padding:clamp(16px,4vw,32px);margin:16px 0;border:1px solid #386372;border-radius:18px;background:#07151def;overflow-wrap:anywhere}
h1{font-size:clamp(21px,4vw,30px);line-height:1.2;margin:0 0 20px}small,p{color:#bdd2df}a{color:#8deaff}
input,button,select{border-radius:8px;padding:12px;font:inherit;max-width:100%;margin:6px 6px 6px 0;border:1px solid #56798b}
input,select{background:#03121d;color:white}button{cursor:pointer;background:#8befcb;color:#05231d;font-weight:650}
#gate{width:min(92%,490px);margin:0 auto;padding:40svh 0 3vh}#gate input,#gate button{width:100%}
#notice{color:#ffd19a}code{display:block;user-select:all;font-size:17px}
@media(prefers-reduced-motion:reduce){video{display:none}}
</style>`;
export const entrance=message=>start+`<meta name="referrer" content="same-origin"><video autoplay muted playsinline loop src="/media/genesis-intel.mp4"></video>
<main id="gate"><article><h1>Genesis Intel — Private Access</h1>
<form action="/access/login" method="post"><label>Access Passphrase<input type="password" name="phrase" required maxlength="160" autocomplete="current-password"></label>
<div role="alert" id="notice">${message}</div><button>Enter Genesis Intel</button></form>
<p>Access lasts up to 30 days on this device. We record visits and sections by invitation. <a href="/privacy">Privacy</a></p>
<small>Independent public-source research. Not affiliated with or endorsed by the U.S. Department of Energy or any government agency.</small></article></main></html>`;

export const manager=start+`<main><a href="/api/admin/visitor-intelligence?access=dashboard">Visitor Intelligence</a>
<h1>Genesis Intel — Private Access</h1><section><b id="mode">Checking status…</b>
<p>This switch controls this site's Worker. The public GitHub repository, older deployments and cached copies may expose material. Before enabling, verify this recovery page, all domains, collector access and the TrevHall Signals feed. Remove any public copies that must be private.</p>
<div id="switch"></div></section>
<section><h2>Invitations</h2><form id="issue"><label>Invitation label <input id="label" required maxlength="60" placeholder="Research group"></label><br><label>Access type <select id="kind"><option value="generated">Generated code</option><option value="shared">Shared keyword</option><option value="custom">Custom phrase</option></select></label>
<div id="manual" hidden><label>Secret <input type="password" autocomplete="new-password" id="value" maxlength="160"></label><p id="help"></p></div>
<button>Create invitation</button></form>
<div id="secret"></div><p id="notice" role="alert"></p><small>Activity covers the past 30 days. Visits count dashboard loads. A shared invitation cannot identify a person. Disabling ends all sessions. Revocation is permanent.</small></section>
<div id="list"></div></main><script>
const el=id=>document.getElementById(id), endpoint="/api/admin/visitor-intelligence?access=data";
function add(parent,tag,value,fn){
 const node=document.createElement(tag);node.textContent=value;if(fn)node.onclick=fn;parent.append(node);return node;
}
const date=t=>t?new Date(t*1000).toLocaleString():"—";
let pending=false;
async function update(body){
 if(pending)return;
 pending=true;el("notice").textContent="";el("secret").replaceChildren();
 try{
 const r=await fetch(endpoint,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{});
 if(r.status===422)throw Error("Choose a distinct phrase without the shared keyword, or revoke the existing shared keyword before replacing it.");
 if(!r.ok)throw Error(r.status===409?"Create an active invitation first.":"Request failed. Check administrator access and reload.");
 const data=await r.json();
 el("mode").textContent=data.enabled?"Private Access ON":"Private Access OFF · Public site";
 el("switch").replaceChildren();
 add(el("switch"),"button",data.enabled?"Turn off":"Turn on",()=>{
 const expected=data.enabled?"MAKE PUBLIC":"RECOVERY AND FEED VERIFIED";
 if(prompt("Type "+expected+" to confirm. All existing guest sessions will end.")===expected)update({action:"mode",confirm:expected});
 });
 if(body?.action==="create"){el("issue").reset();el("kind").onchange()}
 if(data.phrase){
 const box=el("secret");add(box,"p","Copy this passphrase now. It will only appear once.");
 add(box,"code",data.phrase);add(box,"button","Dismiss",()=>box.replaceChildren());
 setTimeout(()=>box.replaceChildren(),120000);el("issue").reset();
 }
 el("list").replaceChildren();
 for(const row of data.invitations){
 const card=add(el("list"),"article","");
 add(card,"h2",row.label+" · "+(row.revoked?"Revoked":row.active?"Active":"Disabled"));
 add(card,"small",row.kind+" · "+row.id);
 add(card,"p","First access "+date(row.first_seen)+" · Latest "+date(row.latest)+" · Visits "+row.visits);
 add(card,"p","Sections visited — "+(row.sections||"None"));
 if(!row.revoked){
 add(card,"button",row.active?"Disable":"Activate",()=>update({id:row.id,action:row.active?"disable":"activate"}));
 add(card,"button","Revoke",()=>{if(confirm("Permanently revoke "+row.label+"?"))update({id:row.id,action:"revoke"})});
 }
 }
 }catch(e){el("notice").textContent=e.message}finally{pending=false}
}
el("kind").onchange=()=>{
 const kind=el("kind").value, secret=el("value");
 el("manual").hidden=kind==="generated";
 secret.required=kind!=="generated";secret.value="";
 secret.pattern=kind==="shared"?"[A-Za-z]{5,32}":".*";
 el("help").textContent=kind==="shared"?"Enter 5–32 letters. Any phrase containing this keyword works, regardless of case. Use a separate label. A shared keyword is easy to guess.":"Use a long, unique phrase without the shared keyword. Case matters. Outer spaces are ignored. Keep the secret out of the label.";
};
el("issue").onsubmit=e=>{
 e.preventDefault();
 update({action:"create",label:el("label").value,kind:el("kind").value,value:el("value").value});
};
update();
</script></html>`;
