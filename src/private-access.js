import {accessAuthorized} from "./visitor-intelligence.js";
import {entrance, manager} from "./private-pages.js";

const admin="/api/admin/visitor-intelligence", cookie="__Host-genesis";
const ddl=[
 "CREATE TABLE IF NOT EXISTS gi_mode(id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0)",
 "INSERT OR IGNORE INTO gi_mode(id) VALUES(1)",
 "CREATE TABLE IF NOT EXISTS gi_invites(id TEXT PRIMARY KEY,label TEXT NOT NULL, verifier TEXT UNIQUE, active INTEGER DEFAULT 1, revoked INTEGER)",
 "CREATE TABLE IF NOT EXISTS gi_sessions(token TEXT PRIMARY KEY, invitation TEXT, expires INTEGER)",
 "CREATE INDEX IF NOT EXISTS gi_session_invite ON gi_sessions(invitation)",
 "CREATE TABLE IF NOT EXISTS gi_activity(invitation TEXT, stamp INTEGER, section TEXT, visit INTEGER)",
 "CREATE INDEX IF NOT EXISTS gi_activity_time ON gi_activity(stamp)",
 "CREATE TABLE IF NOT EXISTS gi_attempts(bucket TEXT PRIMARY KEY, stamp INTEGER, hits INTEGER)"
];
const now=()=>Math.floor(Date.now()/1000);
async function mode(db){
 const read=()=>db.prepare("SELECT enabled FROM gi_mode WHERE id=1").first();
 try{
  const row=await read();
  if(row)return row.enabled;
 }catch(e){if(!/no such table: (?:main\.)?gi_mode/i.test(e.message))throw e}
 await db.batch(ddl.map(sql=>db.prepare(sql)));
 return (await read()).enabled;
}
export async function expireAccess(db){
 await mode(db);
 await db.batch(["DELETE FROM gi_activity WHERE stamp<unixepoch()-2592000",
 "DELETE FROM gi_sessions WHERE expires<=unixepoch()",
 "DELETE FROM gi_attempts WHERE stamp<unixepoch()-900",
 "DELETE FROM gi_invites WHERE revoked<unixepoch()-2592000"].map(sql=>db.prepare(sql)));
}
function hex(bytes){return Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("")}
async function hash(input){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input))))}
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"};
// Form POSTs need the browser's Origin for the strict same-origin login check.
function entrancePage(message,status){
 const response=page(entrance(message),status);
 response.headers.set("Referrer-Policy","same-origin");
 return response;
}
function page(body,status=200){
 return new Response(body,{status,headers:{...headers,"Content-Type":"text/html; charset=utf-8",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})
}
const error=status=>Response.json({error:"Access unavailable"},{status,headers});
// Keep matching material in D1 only. Generated invitations retain their original format.
async function customKey(db,value){
 await db.prepare("CREATE TABLE IF NOT EXISTS gi_config(id INTEGER PRIMARY KEY,salt TEXT NOT NULL)").run();
 await db.prepare("INSERT OR IGNORE INTO gi_config VALUES(1,?)").bind(random(32)).run();
 const {salt}=await db.prepare("SELECT salt FROM gi_config WHERE id=1").first();
 const enc=new TextEncoder();
 const key=await crypto.subtle.importKey("raw",enc.encode(value),"PBKDF2",false,["deriveBits"]);
 return "exact:"+hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:enc.encode(salt),iterations:100000},key,256)));
}
async function sharedMatch(db,value){
 const rule=await db.prepare("SELECT id,verifier,active FROM gi_invites WHERE verifier LIKE 'contains:%'").first();
 if(!rule)return null;
 const [,size,digest]=rule.verifier.split(":");
 const lower=value.toLowerCase(), n=Number(size);
 for(let i=0;i+n<=lower.length;i++){
  if(await hash(rule.id+"|"+lower.slice(i,i+n))===digest)return rule;
 }
 return null;
}
async function manage(req,env,url){
 if(!await accessAuthorized(req,env))return error(403);
 const db=env.DB, enabled=await mode(db);
 if(req.method==="GET"&&url.searchParams.get("access")==="manage")return page(manager);
 if(req.method==="GET"&&url.searchParams.get("access")==="dashboard"){
  const dashboard=await env.ASSETS.fetch(new Request(new URL("/visitor-intelligence-admin",url)));
  if(!dashboard.ok)return error(503);
  return page(await dashboard.text());
 }
 let phrase;
 if(req.method==="POST"){
  if(req.headers.get("Origin")!==url.origin||req.headers.get("content-type")!=="application/json")return error(403);
  const {action,label,id,confirm,kind="generated",value}=await req.json();
  if(action==="create"&&typeof label==="string"&&label.trim()&&label.length<=60){
   if(kind==="custom"||kind==="shared"){
    if(typeof value!=="string"||!value.trim()||value.length>160)return error(400);
    const secret=value.trim(), uid=crypto.randomUUID();
    let verifier;
    if(kind==="shared"){
     if(!/^[a-zA-Z]{5,32}$/.test(secret))return error(400);
     verifier="contains:"+secret.length+":"+await hash(uid+"|"+secret.toLowerCase());
    }else{
     if(await sharedMatch(db,secret))return error(422);
     verifier=await customKey(db,secret);
    }
    const inserted=await db.prepare(`INSERT OR IGNORE INTO gi_invites(id,label,verifier)
     SELECT ?,?,? WHERE ?!='shared' OR NOT EXISTS(SELECT 1 FROM gi_invites WHERE verifier LIKE 'contains:%') RETURNING id`)
     .bind(uid,label.trim(),verifier,kind).first();
    if(!inserted)return error(422);
   }else if(kind==="generated"){
   // Each generated bearer secret has a unique public salt and 192 independent random bits.
   const salt=crypto.randomUUID();
   phrase=salt+" "+random(24).match(/.{8}/g).join("-");
   await db.prepare("INSERT INTO gi_invites(id,label,verifier) VALUES(?,?,?)").bind(salt,label.trim(),await hash(phrase)).run();
   }else return error(400);
  }else if(["activate","disable","revoke"].includes(action)&&typeof id==="string"){
   const update=action==="revoke"?"active=0,verifier=NULL,revoked=unixepoch()":action==="activate"?"active=1":"active=0";
   await db.batch([db.prepare("UPDATE gi_invites SET "+update+" WHERE id=? AND revoked IS NULL").bind(id),
    db.prepare("DELETE FROM gi_sessions WHERE invitation=?").bind(id)]);
  }else if(action==="mode"&&confirm===(enabled?"MAKE PUBLIC":"RECOVERY AND FEED VERIFIED")){
   if(!enabled&&!await db.prepare("SELECT id FROM gi_invites WHERE active=1 LIMIT 1").first())return error(409);
   await db.batch([db.prepare("UPDATE gi_mode SET enabled=? WHERE id=1").bind(enabled?0:1),db.prepare("DELETE FROM gi_sessions")]);
  }else return error(400);
 }else if(req.method!=="GET")return error(405);
 const rows=await db.prepare(`SELECT i.id,i.label,CASE WHEN i.verifier LIKE 'contains:%' THEN 'Shared keyword' WHEN i.verifier LIKE 'exact:%' THEN 'Custom phrase' ELSE 'Invitation' END AS kind,i.active,i.revoked,min(a.stamp) AS first_seen,max(a.stamp) AS latest,
 coalesce(sum(a.visit),0) AS visits, group_concat(DISTINCT a.section) AS sections FROM gi_invites i
 LEFT JOIN gi_activity a ON a.invitation=i.id AND a.stamp>=unixepoch()-2592000 GROUP BY i.id ORDER BY i.rowid DESC`).all();
 return Response.json({enabled:await mode(db),invitations:rows.results,phrase},{headers});
}
async function login(req,url,db){
 if(req.method!=="POST"||req.headers.get("Origin")!==url.origin||!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
  return entrancePage("Your browser could not verify the sign-in page. Please try again from this form.",403);
 const stamp=now(), bucket=await hash((req.headers.get("CF-Connecting-IP")||"unknown")+"|"+Math.floor(stamp/900));
 const result=await db.prepare("INSERT INTO gi_attempts VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(bucket,stamp).first();
 if(result.hits>10)return entrancePage("Too many attempts. Try again in 15 minutes.",429);
 if(Number(req.headers.get("content-length")||0)>2048)return error(400);
 const phrase=new URLSearchParams(await req.text()).get("phrase")?.trim()||"";
 if(!phrase||phrase.length>160)return entrancePage("Passphrase declined.",401);
 const lookup=key=>db.prepare("SELECT id,active FROM gi_invites WHERE verifier=?").bind(key).first();
 let invite=await lookup(await hash(phrase));
 if(!invite&&await db.prepare("SELECT id FROM gi_invites WHERE verifier LIKE 'exact:%' LIMIT 1").first())
  invite=await lookup(await customKey(db,phrase));
 if(!invite)invite=await sharedMatch(db,phrase);
 if(!invite?.active)return entrancePage("Passphrase declined. Check it and try again.",401);
 const token=random(32);
 await db.prepare("INSERT INTO gi_sessions SELECT ?,id,unixepoch()+2592000 FROM gi_invites WHERE id=? AND active=1").bind(await hash(token),invite.id).run();
 return new Response(null,{status:303,headers:{...headers,Location:"/","Set-Cookie":cookie+"="+token+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000"}});
}
export async function protect(req,env,ctx,serve){
 const url=new URL(req.url), path=url.pathname, db=env.DB;
 try{
  if(path===admin){
   if(url.searchParams.has("access"))return await manage(req,env,url);
   return await serve();
  }
  if(path==="/media/genesis-intel.mp4"||path==="/privacy"||path==="/privacy.html")return await serve();
  const enabled=await mode(db);
  if(enabled){
   if(path==="/access/login")return await login(req,url,db);
   const token=req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-genesis=([a-f0-9]{64})(?:;|$)/)?.[1];
   const guest=token&&await db.prepare("SELECT i.id FROM gi_sessions s JOIN gi_invites i ON i.id=s.invitation WHERE token=? AND expires>unixepoch() AND active=1").bind(await hash(token)).first();
   if(!guest){
    if(path.startsWith("/api/")||!req.headers.get("Accept")?.includes("text/html"))return error(401);
    return entrancePage("",401);
   }
   let section=path==="/"?"Dashboard":path.startsWith("/briefings/")?"Weekly Briefing":null;
   if(path==="/api/visitor-event"&&req.method==="POST"){
    const data=await req.clone().json().catch(()=>null);
    if(data?.type==="section_view"&&typeof data.section==="string")section=data.section.slice(0,50);
   }
   if(section)ctx.waitUntil(db.prepare("INSERT INTO gi_activity VALUES(?,unixepoch(),?,?)").bind(guest.id,section,path==="/"?1:0).run());
  }
  const res=await serve();
  const h=new Headers(res.headers);
  h.set("Cache-Control","private, no-store");
  return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
 }catch{return error(503)}
}
