// Run with Node 24. No network or production credentials required.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/worker.js";
import {expireAccess} from "../src/private-access.js";
const sql=new DatabaseSync(":memory:");
const DB={prepare(query){
 const stmt=()=>sql.prepare(query);let args=[];
 return {bind(...a){args=a;return this},first:()=>stmt().get(...args),run:()=>stmt().run(...args),all:()=>({results:stmt().all(...args)})};
},batch:stmts=>stmts.map(s=>s.run())};
const origin="https://genesisintelhub.com",api="/api/admin/visitor-intelligence?access=";
const env={DB,ASSETS:{fetch:()=>new Response("site")},ACCESS_TEAM_DOMAIN:"test.cloudflareaccess.com",ACCESS_AUD_API:"test"};
const call=(path,init={},host=origin)=>worker.fetch(new Request(host+path,init),env,{waitUntil(){}});
const alg={name:"RSASSA-PKCS1-v1_5",hash:"SHA-256",modulusLength:2048,publicExponent:new Uint8Array([1,0,1])};
const key=await crypto.subtle.generateKey(alg,true,["sign","verify"]);
const jwk=await crypto.subtle.exportKey("jwk",key.publicKey);
globalThis.fetch=async()=>Response.json({keys:[{...jwk,kid:"1"}]});
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const msg=enc({alg:"RS256",kid:"1"})+"."+enc({iss:"https://"+env.ACCESS_TEAM_DOMAIN,exp:Date.now()/1000+300,aud:["test"]});
const jwt=msg+"."+Buffer.from(await crypto.subtle.sign(alg,key.privateKey,Buffer.from(msg))).toString("base64url");
const headers={"cf-access-jwt-assertion":jwt,Origin:origin,"Content-Type":"application/json"};
const admin=async body=>(await call(api+"data",{headers,method:body?"POST":"GET",body:JSON.stringify(body)})).json();
assert.equal(await (await call("/")).text(),"site");
assert.equal((await call(api+"manage")).status,403);
assert.equal((await admin()).enabled,0);
const {phrase,invitations:[{id}]}=await admin({action:"create",label:"test"});
assert.ok(phrase&&!JSON.stringify(await admin()).includes(phrase));
assert.equal((await admin({action:"mode",confirm:"RECOVERY AND FEED VERIFIED"})).enabled,1);
for(const host of [origin,"https://example.workers.dev","https://other.example"])
 for(const p of ["/","/app.js","/api/news","/briefings/example","/news-archive.json","/media/other.mp4","/api/visitor-event"])
 assert.equal((await call(p,{},host)).status,401);
assert.equal((await call("/media/genesis-intel.mp4")).status,200);
assert.equal((await call(api+"manage",{headers})).status,200);
const login=value=>call("/access/login",{method:"POST",headers:{Origin:origin},body:new URLSearchParams({phrase:value})});
// Check the HTML form policy as well as the simulated login request.
const gate=await call("/",{headers:{Accept:"text/html"}});
assert.equal(gate.headers.get("Referrer-Policy"),"same-origin");
for(const badOrigin of ["null","https://other.example"]){
 const rejected=await call("/access/login",{method:"POST",headers:{Origin:badOrigin},body:new URLSearchParams({phrase})});
 assert.equal(rejected.status,403);
 assert.equal(rejected.headers.get("Set-Cookie"),null);
 assert.match(await rejected.text(),/<meta name="referrer" content="same-origin">/);
}
const visit=Cookie=>call("/",{headers:{Cookie}});
const signIn=async()=>{
 const r=await login(phrase);assert.equal(r.status,303);
 const cookie=r.headers.get("set-cookie");assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);return cookie.split(";")[0];
};
let cookie=await signIn();
assert.equal((await visit(cookie)).status,200);
assert.equal((await admin()).invitations[0].visits,1);
sql.exec("UPDATE gi_sessions SET expires=0");
assert.equal((await visit(cookie)).status,401);
cookie=await signIn();
await admin({action:"disable",id});
assert.equal((await visit(cookie)).status,401);
await admin({action:"activate",id});
assert.equal((await visit(cookie)).status,401);
cookie=await signIn();
await admin({action:"revoke",id});
assert.equal((await visit(cookie)).status,401);
const declined=await login(phrase);
assert.equal(declined.status,401);
assert.equal(declined.headers.get("Referrer-Policy"),"same-origin");
for(let i=0;i<7;i++)await login("bad");
assert.equal((await login("bad")).status,429);
await admin({action:"mode",confirm:"no"});
assert.equal((await admin()).enabled,1);
assert.equal((await admin({action:"mode",confirm:"MAKE PUBLIC"})).enabled,0);
await expireAccess(DB);
assert.equal((await call("/")).status,200);
console.log("Private access checks passed");

// Test with a disposable keyword, never the production credential.
sql.exec("DELETE FROM gi_attempts");
const create=(kind,value)=>admin({action:"create",label:kind,kind,value});
const shared=await create("shared","Orchid");
assert.equal(shared.enabled,0);
const sharedId=shared.invitations[0].id;
assert.ok((await create("shared","Another")).error);
assert.ok((await create("custom","blueorchid")).error);
const custom=await create("custom","Blue sky #7");
const customId=custom.invitations[0].id;
assert.ok(!JSON.stringify(custom).includes("Blue sky"));
assert.ok((await create("custom","Blue sky #7")).error);
await admin({action:"mode",confirm:"RECOVERY AND FEED VERIFIED"});
const enter=async value=>{
 const res=await login(value);
 assert.equal(res.status,303);
 assert.match(res.headers.get("set-cookie"),/Max-Age=2592000/);
 return res.headers.get("set-cookie").split(";")[0];
};
const a=await enter("myORcHid123"), b=await enter("Blue sky #7");
await enter("orchid");
assert.equal((await login("blue sky #7")).status,401);
assert.equal((await login("Orchi")).status,401);
for(const c of [a,b,b])assert.equal((await visit(c)).status,200);
const stats=(await admin()).invitations;
assert.equal(stats.find(i=>i.id===sharedId).visits,1);
assert.equal(stats.find(i=>i.id===customId).visits,2);
await admin({action:"disable",id:sharedId});
assert.equal((await visit(a)).status,401);
assert.equal((await login("myorchid")).status,401);
assert.equal((await visit(b)).status,200);
await admin({action:"revoke",id:customId});
assert.equal((await visit(b)).status,401);
assert.equal((await login("Blue sky #7")).status,401);
const {readFileSync}=await import("node:fs");
const archive=readFileSync(new URL("../dist/news-archive.json",import.meta.url),"utf8");
env.ASSETS.fetch=req=>{assert.equal(new URL(req.url).pathname,"/news-archive.json");return new Response(archive)};
const feed=await (await call("/api/signals")).json();
assert.equal(feed.items.length,5);
for(const item of feed.items){
 assert.ok(item.title&&item.url.startsWith("https://"));
 assert.ok(Object.keys(item).every(k=>["title","url","source","date","gih_added_at","gih_added_date"].includes(k)));
}
assert.equal((await call("/api/news")).status,401);
assert.equal((await admin({action:"mode",confirm:"MAKE PUBLIC"})).enabled,0);
console.log("Keyword, custom phrase, isolated tracking and public headlines passed");
