"use strict";
// Genesis Intelligence Hub Build 2.1 — news-first, readable and source-grounded.
const $=id=>document.getElementById(id);
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=value=>{try{let u=new URL(value,location.origin);return u.protocol==="https:"?u.href:"#"}catch{return"#"}};
const dateLabel=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}):"Date unavailable";
const newsAddedDate=item=>{
 const timestamp=Date.parse(item.gih_added_at||"");
 return Number.isFinite(timestamp)?new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(timestamp)):item.gih_added_date||"";
};
const newsDate=item=>item.gih_added_at||item.gih_added_date||item.date||item.selection_date||"";
const newsDateDetail=item=>[newsAddedDate(item)?"Added to Genesis Intel "+dateLabel(newsAddedDate(item)):dateLabel(item.date),item.source_published_at?"Published "+dateLabel(item.source_published_at):"",item.source_updated_at?"Source updated "+dateLabel(item.source_updated_at):""].filter(Boolean).join(" · ");
const isNewNewsItem=item=>{
 const timestamp=Date.parse(item.gih_added_at||"");
 if(!Number.isFinite(timestamp))return false;
 const age=Date.now()-timestamp;
 return age>=0&&age<48*60*60*1000;
};
// Keep the same one-sentence copy before and after the news feed loads.
const archiveSummaries=new Map(
 Array.from(document.querySelectorAll("#weeklyBriefings a[data-archive-summary], #weeklyBriefings .brief-archive a"),link=>[
  link.pathname.replace(/\.html$/,""),link.dataset.archiveSummary||link.querySelector("p")?.textContent
 ])
);
function renderWeeklyBriefings(){
 const target=$("weeklyBriefings");
 if(!target)return;
 // Every issue is selected from the approved Genesis News archive.
 const entries=state.news.filter(i=>i.kind==="briefing"||i.kind==="weekly-briefing"||i.briefing_issue)
   .sort((a,b)=>String(b.date||b.gih_added_date||"").localeCompare(String(a.date||a.gih_added_date||"")));
 if(!entries.length)return; // Keep the static list if loading fails.
 const links=entries.map((item,index)=>{
  const match=String(item.title||"").match(/Issue\s+(\d+)/i);
  const issue=String(item.briefing_issue||(match?match[1]:"")).padStart(3,"0");
  const coverage=item.briefing_period||("Week of "+dateLabel(item.date));
  const teaser=item.briefing_teaser||item.summary||item.title||"Read the weekly intelligence briefing.";
  const href=safeUrl(item.briefing_path||item.url);
  const path=new URL(href,location.origin).pathname.replace(/\.html$/,"");
  const summary=index===0?teaser:item.briefing_archive_summary||archiveSummaries.get(path)||teaser;
  return '<a class="weekly-issue" href="'+href+'"'+(index===0?' aria-current="true"':'')+'><strong>Issue '+safe(issue)+' · '+safe(coverage)+'</strong><p>'+safe(summary)+'</p></a>';
 });
 target.innerHTML=links[0]+(links.length>1?'<details class="brief-archive"><summary>Previous briefs</summary>'+links.slice(1).join("")+'</details>':'');
}
function applyEditorialNewsOrder(items){
 const ordered=[...items];
 for(const article of items){
  if(!article.editorial_feed_after_id)continue;
  const from=ordered.findIndex(i=>i.id===article.id);
  const anchor=ordered.findIndex(i=>i.id===article.editorial_feed_after_id);
  if(from<0||anchor<0||from===anchor||from===anchor+1)continue;
  ordered.splice(from,1);
  const newAnchor=ordered.findIndex(i=>i.id===article.editorial_feed_after_id);
  ordered.splice(newAnchor+1,0,article);
 }
 return ordered;
}
const areas=["Data","Infrastructure","AI models","National challenges"];
const areaLabels={"Data":"Data","Infrastructure":"Infrastructure","AI models":"AI Models","National challenges":"National Challenges"};
const icons={"Data":"database","Infrastructure":"server","AI models":"cpu","National challenges":"target"};
const primarySources=[
 {title:"DOE Genesis Mission",url:"https://www.energy.gov/undersecretaryforscience/genesis-mission/genesis-mission",source:"DOE"},
 {title:"Official DOE Genesis News",url:"https://www.energy.gov/undersecretaryforscience/genesis-mission/listings/genesis-mission-news",source:"DOE"},
 {title:"Genesis Mission Platform",url:"https://genesis.energy.gov/",source:"DOE"},
 {title:"DOE Genesis Project Selections",url:"https://www.energy.gov/documents/genesis-mission-rfa-awards-list",source:"DOE"}
];
const state={news:[],projects:[],challenges:[],sources:[],health:null,archiveAt:"",registryLabel:"Official DOE selection registry",section:"All",tier:"All",area:null,limit:40,activeQuery:"",context:""};
const cache=new Set();
function dedupe(rows){cache.clear();return rows.filter(row=>{const key=row.url||row.title;if(cache.has(key))return false;cache.add(key);return true})}
const labPublisherHosts=["anl.gov","ornl.gov","bnl.gov","lbl.gov","pnnl.gov","lanl.gov","llnl.gov","fnal.gov","sandia.gov","slac.stanford.edu","jlab.org","pppl.gov","nrel.gov","inl.gov","ameslab.gov","srnl.gov","netl.doe.gov","frib.msu.edu"];
function publisherGroup(item){
 let host="";
 try{host=new URL(String(item.url||"")).hostname.toLowerCase()}catch{}
 const isHost=d=>host===d||host.endsWith("."+d);
 if(labPublisherHosts.some(isHost))return"Labs";
 if(isHost("energy.gov"))return"DOE";
 if(host)return"Partners";
 const source=String(item.source||"").toLowerCase();
 if(/national laborator|oak ridge|argonne|brookhaven|berkeley lab|pnnl|llnl|sandia|los alamos|fermilab/.test(source))return"Labs";
 if(/department of energy|^doe$/.test(source))return"DOE";
 return ["DOE","Labs","Partners"].includes(item.group)?item.group:"Partners";
}
function filterType(item){return publisherGroup(item)}
function isMatch(d,q){if(!q)return true;const hay=[d.title,d.summary,d.description,d.classification,d.source,d.institution,d.principal_investigator,d.city,d.state,d.category,d.group,d.source_phase,...(d.categories||[])].join(" ").toLowerCase();return q.split(/\s+/).every(x=>hay.includes(x))}
function records(){
 const q=state.activeQuery;
 let list;
 if(state.section==="Projects")list=state.area==="National challenges"?state.challenges.map(p=>({...p,kind:"challenge"})):state.projects.map(p=>({...p,kind:"project"}));
 else if(state.section==="Sources")list=primarySources.map(p=>({...p,kind:"source"}));
 else if(state.section==="All"&&q)list=[...state.news,...state.projects.map(p=>({...p,kind:"project"})),...state.challenges.map(p=>({...p,kind:"challenge"}))];
 else list=state.news.filter(i=>(state.section!=="Labs"||filterType(i)==="Labs"));
 if(state.area)list=list.filter(i=>(i.categories||[i.category]).includes(state.area));
 if(state.context)list=list.filter(i=>(state.area==="National challenges"?i.group:i.source)===state.context);
 if(state.tier!=="All"&&state.section!=="Projects"&&state.section!=="Sources")list=list.filter(i=>!["project","challenge","source"].includes(i.kind)&&filterType(i)===state.tier);
 list=dedupe(list).filter(i=>isMatch(i,q));
 const order=$("sort").value;
 list.sort((a,b)=>order==="az"||state.section==="Projects"&&order==="new"
 ?String(a.title||"").localeCompare(String(b.title||""))
 :order==="old"?String(newsDate(a)).localeCompare(String(newsDate(b)))
 :String(newsDate(b)).localeCompare(String(newsDate(a))));
 return list;
}
function sectionTitle(){const title=state.area==="National challenges"?"OFFICIAL NATIONAL CHALLENGES":(state.section==="All"&&state.activeQuery)?"GENESIS SEARCH RESULTS":state.section==="Projects"?"GENESIS PROJECT REGISTRY":state.section==="Archive"?"GENESIS INTELLIGENCE ARCHIVE":state.section==="Sources"?"OFFICIAL SOURCES":state.section==="Labs"?"GENESIS LABORATORY NEWS":"GENESIS NEWS";$("feedTitle").textContent=title}
function render(){
 sectionTitle();
 renderContext();
 $("viewSubtitle").textContent=state.area==="National challenges"?"The Grand Pursuits":state.section==="Projects"?"The Foundation":state.section==="Labs"?"The Engines of Discovery":state.section==="Archive"?"The Institutional Memory":state.section==="Sources"?"Publisher and reference sources":"The Live Signal";
 $("challengeIntro").hidden=state.area!=="National challenges";
 const list=records();
 if(state.area==="National challenges")$("feedStatus").textContent="Official DOE challenge catalog · 33 National Science & Technology Challenges";
 else if(state.section==="Projects")$("feedStatus").textContent="Official DOE registry · "+state.projects.length+" project selections";
 else if(state.section==="Sources")$("feedStatus").textContent="Official references and monitored publishers";
 else {const stamp=state.archiveAt&&Number.isFinite(Date.parse(state.archiveAt))?new Date(state.archiveAt).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/New_York",timeZoneName:"short"}):"not available";$("feedStatus").textContent=(state.section==="Labs"?"Laboratory news":"News archive")+" · "+state.news.length+" articles · Last updated "+stamp;}
 $("recordCount").textContent=list.length;
 $("count").textContent=state.area==="National challenges"?list.length+" official challenges · DOE source list · not project awards":state.section==="Projects"?list.length+" matching projects · "+state.registryLabel:list.length+" source-linked records";
 $("rows").innerHTML=list.slice(0,state.limit).map(item=>{
  const challenge=item.kind==="challenge",project=item.kind==="project",source=item.kind==="source";
  const url=safeUrl(project||challenge?item.source_url:item.url);
  const head='<a class="compact-title" target="_blank" rel="noopener noreferrer" href="'+url+'">'+
   '<span class="article-glyph"><i data-lucide="'+(challenge?"target":project?"files":source?"link":"newspaper")+'"></i></span>'+
   '<span class="headline">'+safe(item.title)+'</span><i data-lucide="external-link" class="item-arrow"></i></a>';
  const sourceName=challenge?item.group:project?(item.institution||"Lead institution not listed"):source?item.source||"Official source":item.source||filterType(item);
  const detail=challenge?"Official DOE challenge · not a project award":project?([item.principal_investigator?"PI: "+item.principal_investigator:"",item.source_phase||"DOE project selection"].filter(Boolean).join(" · ")):source?"Official Genesis reference":newsDateDetail(item);
  const tags=project?'<span class="record-tag">'+safe((item.categories||[item.category]).filter(t=>areas.includes(t)).slice(0,2).map(t=>areaLabels[t]).join(" · "))+'</span>':"";
  const labels=[item.classification,item.suggested_visible_label].map(v=>String(v||"").trim().toUpperCase());
  const related=labels.some(v=>["GENESIS LINK NOT CONFIRMED","NOT GENESIS","NO GENESIS LINK","RELATED SCIENCE & SI"].includes(v));
  const editorialLabel=!project&&!challenge&&!source&&related?
   '<span class="news-affiliation-label" title="Related research or technology; official Genesis Mission affiliation is not established.">RELATED SCIENCE &amp; SI</span>':"";
  const newBadge=(!project&&!challenge&&!source&&isNewNewsItem(item))?'<span class="news-new-label" title="Added to Genesis Intel within the past 48 hours">NEW</span>':"";
  return '<article class="compact-item">'+head+'<div class="compact-meta"><span class="article-source">'+safe(sourceName)+'</span><span class="article-date">'+safe(detail)+'</span>'+tags+editorialLabel+newBadge+'</div>'+(challenge&&item.description?'<p class="challenge-description">'+safe(item.description)+'</p>':'')+'</article>';
 }).join("")||'<p class="empty">No records match this view. Try All, clear search, or choose another category.</p>';
 $("more").hidden=list.length<=state.limit;
 document.querySelectorAll("[data-tier]").forEach(b=>{b.classList.toggle("selected",b.dataset.tier===state.tier);b.setAttribute("aria-pressed",String(b.dataset.tier===state.tier))});
 document.querySelectorAll("[data-section]").forEach(b=>{const active=state.area?state.area===b.dataset.section:state.section===b.dataset.section;b.classList.toggle("active",active);b.setAttribute("aria-current",active?"page":"false")});
 document.querySelector(".tier-tabs").hidden=state.section==="Projects"||state.section==="Sources"||state.section==="Labs";
 const pills=document.querySelectorAll("[data-pillar]");pills.forEach(b=>b.classList.toggle("current",(b.dataset.pillar==="National challenges"?state.area==="National challenges":(b.dataset.pillar===state.section||b.dataset.pillar==="News"&&state.section==="All")&&state.area!=="National challenges")));
 renderTracker();if(window.lucide)window.lucide.createIcons();
}
function renderTracker(){
 const projects=state.projects||[];
 const countArea=area=>area==="National challenges"?state.challenges.length:projects.filter(p=>(p.categories||[p.category]).includes(area)).length;
 const max=Math.max(1,...areas.map(countArea));
 $("trackerBars").innerHTML=areas.map(area=>{
  const n=countArea(area);
  return '<button type="button" class="tracker-row tracker-button" data-track="'+safe(area)+'" title="Show '+safe(area)+(area==="National challenges"?' challenges':' projects')+'"><span class="tracker-label"><i data-lucide="'+icons[area]+'"></i>'+areaLabels[area]+'</span><span class="tracker-track"><span class="tracker-fill" style="width:'+Math.round(n/max*100)+'%"></span></span><strong class="tracker-count">'+n+'</strong></button>';
 }).join("");
 document.querySelectorAll("[data-track]").forEach(button=>button.onclick=()=>{state.section="Projects";state.context="";state.area=button.dataset.track;$("challengeThemes").open=state.area==="National challenges";state.tier="All";state.limit=40;state.activeQuery="";$("search").value="";render();document.querySelector(".feed").scrollIntoView({behavior:"smooth",block:"start"})});
}
function renderContext(){
 const challenge=state.area==="National challenges",labs=state.section==="Labs";
 const themes=[...new Set(state.challenges.map(i=>i.group).filter(Boolean))].sort();
 $("challengeThemeSelect").innerHTML='<option value="">All challenge themes</option>'+themes.map(v=>'<option value="'+safe(v)+'">'+safe(v)+'</option>').join("");
 $("challengeThemeSelect").value=challenge?state.context:"";
 $("contextFilters").hidden=!labs;
 if(!challenge&&!labs)return;
 const values=[...new Set((challenge?state.challenges:state.news.filter(i=>filterType(i)==="Labs")).map(i=>challenge?i.group:i.source).filter(Boolean))].sort();
 $("contextLabel").textContent=challenge?"Challenge themes":"Laboratory sources";
 $("contextSelect").innerHTML='<option value="">'+(challenge?"All challenge themes":"All laboratories")+'</option>'+values.map(v=>'<option value="'+safe(v)+'">'+safe(v)+'</option>').join("");
 $("contextSelect").value=state.context;
}
function setView(view){
 $("challengeThemes").open=view==="National challenges";
 state.context="";
 state.section=areas.includes(view)?"Projects":view;state.area=areas.includes(view)?view:null;
 state.tier="All";state.activeQuery="";state.limit=40;$("search").value="";
 $("sort").value=state.section==="Projects"?"az":"new";
 render();document.querySelector(".feed").scrollIntoView({behavior:"smooth",block:"start"});
}
function renderSources(){
 $("sidebarSourceLinks").innerHTML=[...primarySources,...state.sources.map(s=>({title:s.name,url:s.endpoint}))].map(s=>s.url?'<a target="_blank" rel="noopener noreferrer" href="'+safeUrl(s.url)+'">'+safe(s.title)+'</a>':'<span class="monitored-source">'+safe(s.title)+'</span>').join("");
 const list=state.sources.length?state.sources:[{name:"DOE Genesis Mission News",group:"DOE",ok:false,count:0}];
 const ok=list.filter(s=>s.ok).length;
 $("sourceState").textContent=ok+"/"+list.length+" reachable";
 $("sourceState").classList.toggle("ok",ok>0);
 $("sourceMonitor").innerHTML=list.map(s=>'<div class="monitor-row"><i data-lucide="'+(s.ok?"check-square":"alert-triangle")+'"></i><span>'+safe(s.name)+'</span><small>'+(s.ok?Number(s.count||0)+" items":"Check failed")+'</small></div>').join("");
 if(window.lucide)window.lucide.createIcons();
}
function renderHealth(){
 const h=state.health;
 const status=h?.status==="synced"?"D1 synchronized":h?.status==="pending-initial-import"?"D1 import pending":h?.databaseBound?"D1 status unavailable":"D1 connection unverified";
 const projectCount=h?.projects??state.projects.length,newsCount=h?.articles??state.news.length;
 $("collectorHealth").innerHTML='<div class="health-stat"><i data-lucide="database"></i><span>Project records</span><strong>'+Number(projectCount||0)+'</strong></div>'+
 '<div class="health-stat"><i data-lucide="newspaper"></i><span>Archived articles</span><strong>'+Number(newsCount||0)+'</strong></div>'+
 '<div class="health-stat"><i data-lucide="server"></i><span>Database</span><strong>'+safe(status)+'</strong></div>';
 if(window.lucide)window.lucide.createIcons();
}
async function readJson(path){const res=await fetch(path,{cache:"no-cache"});if(!res.ok)throw Error(path+": HTTP "+res.status);return res.json()}
async function fetchAll(){
 $("refresh").disabled=true;$("feedStatus").textContent="Loading Genesis records from official sources…";
 const result=await Promise.allSettled([readJson("/api/projects"),readJson("/api/news"),readJson("/api/health"),readJson("/challenges.json")]);
 if(result[0].status==="fulfilled"){
  const body=result[0].value;
  state.projects=Array.isArray(body.projects)?body.projects:[];
  state.registryLabel=body.metadata?.source||"DOE source registry";
 }else{
  try{state.projects=(await readJson("/projects.json")).projects||[]}
  catch{state.projects=[]}
 }
 if(result[1].status==="fulfilled"){
  const body=result[1].value;state.news=(Array.isArray(body.items)?body.items:[]).map(i=>({...i,group:publisherGroup(i)}));state.sources=body.sources||[];state.archiveAt=body.checkedAt||"";
 }else{
  try{const body=await readJson("/news-archive.json");state.news=(body.items||[]).map(i=>({...i,group:publisherGroup(i)}));state.sources=body.sources||[];state.archiveAt=body.updated_at||""}catch{state.news=[];state.sources=[]}
 }
 state.challenges=result[3].status==="fulfilled"?(result[3].value.challenges||[]):[];
 state.health=result[2].status==="fulfilled"?result[2].value:null;
 $("refresh").disabled=false;
 renderSources();renderHealth();renderWeeklyBriefings();render();
}
document.querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>setView(b.dataset.section));
document.querySelectorAll("[data-pillar]").forEach(b=>b.onclick=()=>setView(b.dataset.pillar));
document.querySelectorAll("[data-tier]").forEach(b=>b.onclick=()=>{state.tier=b.dataset.tier;state.limit=40;render()});
$("challengeThemeSelect").onchange=()=>{const theme=$("challengeThemeSelect").value;setView("National challenges");state.context=theme;render()};
$("contextSelect").onchange=()=>{state.context=$("contextSelect").value;state.limit=40;render()};
$("search").oninput=()=>{state.activeQuery=$("search").value.toLowerCase().trim();state.limit=40;render()};
$("searchBtn").onclick=()=>{$("search").focus();state.activeQuery=$("search").value.toLowerCase().trim();render()};
$("sort").onchange=render;$("more").onclick=()=>{state.limit+=40;render()};$("refresh").onclick=fetchAll;
$("researchToggle").onclick=()=>{const el=$("researchSub");el.hidden=!el.hidden;$("researchToggle").setAttribute("aria-expanded",String(!el.hidden))};
$("viewProjects").onclick=()=>setView("Projects");$("resources").onclick=()=>setView("Sources");
function comingSoon(){$("dialogBody").innerHTML="<h2>Ask Genesis SI</h2><p>Coming Soon. Genesis Intel is currently publishing verified research and editorial intelligence briefings. A conversational assistant may be added in a future release.</p>";$("dialog").showModal()}
$("askAI").onclick=comingSoon;$("pillarAI").onclick=comingSoon;
function playDialogLogo(name) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const still = $("dialogBody").firstElementChild;
  const video = document.createElement("video");
  video.className = "office-monogram";
  video.setAttribute("aria-hidden", "true");
  video.muted = true;
  video.playsInline = true;
  video.src = "/media/" + name + ".mp4";
  video.style.display = "none";
  still.before(video);
  video.addEventListener("playing", () => {
    still.style.display = "none";
    video.style.display = "block";
  }, { once: true });
  function restoreStill() {
    video.remove();
    still.style.display = "";
  }
  video.addEventListener("error", restoreStill, { once: true });
  video.play().catch(restoreStill);
}
$("dialog").addEventListener("close", () => {
  $("dialogBody").querySelector("video")?.pause();
});
function showGenesisAbout(){
  $("dialogBody").innerHTML=`
    <div class="about-genesis-mark" aria-hidden="true"><span class="orbit"><img src="/genesis-orbits.png" alt=""></span><img class="wordmark" src="/genesis-wordmark.png" alt=""></div>
    <h2>About Genesis Intel (SI)</h2>
    <button class="dna-preview" aria-haspopup="dialog" aria-label="Enlarge The DNA of Genesis Intel (SI)">
      <img src="/genesis-dna-si.png" width="1024" height="1536" alt="">
      Click to enlarge
    </button>
    <p>Genesis Intel is an independent scientific intelligence platform designed to save time, connect information, and provide perspective on the rapidly evolving landscape of scientific discovery.</p>
    <p>While anchored in the Genesis Mission, its coverage extends to significant advancements in artificial intelligence, superintelligence, quantum computing, and emerging technologies that are transforming scientific research and decision-making.</p>
    <p>Through curated news, project tracking, and the Weekly Genesis Intelligence Briefing, Genesis Intel helps readers see the bigger picture without having to navigate hundreds of individual sources. Our purpose is not simply to collect information, but to connect the dots and make it meaningful.</p>
    <p>Announced project funding does not necessarily reflect money awarded or paid. Research tags are provisional classifications developed by Genesis Intel. News links open original publisher pages in new tabs.</p>`;
  $("dialog").showModal();
  $("dialogBody").querySelector(".dna-preview").onclick = () => {
    $("dnaZoom").setAttribute("aria-pressed", "false");
    $("dnaZoom").textContent = "Zoom in";
    $("dnaViewer").showModal();
    $("dnaViewer").querySelector(".dna-scroll").scrollTo(0, 0);
  };
  playDialogLogo("genesis-intel");
}
$("dnaZoom").onclick = () => {
  const zoom = $("dnaZoom").getAttribute("aria-pressed") !== "true";
  $("dnaZoom").setAttribute("aria-pressed", String(zoom));
  $("dnaZoom").textContent = zoom ? "Zoom out" : "Zoom in";
};
$("about").onclick=showGenesisAbout;
$("genesisLogo").onclick=showGenesisAbout;
$("officeLogo").onclick=()=>{
  $("dialogBody").innerHTML=`
    <img class="office-monogram" src="/synergy-monogram.webp" alt="SI monogram">
    <h2>Office of Synergy</h2>
    <p>The Office of Synergy is an independent initiative exploring the convergence of human ingenuity, emerging intelligence, and collective potential.</p>
    <p>Its premise is simple: intelligence amplified through synergy can achieve what neither humanity nor technology can accomplish alone. It explores new possibilities for collaboration, problem-solving, and the integration of SI into the way we work, think, and create.</p>
    <p>Genesis Intel is its first public endeavor. The rest is yet to unfold.</p>`;
  $("dialog").showModal();
  playDialogLogo("office-of-synergy");
};
$("close").onclick=()=>$("dialog").close();
render();renderSources();renderHealth();fetchAll();

function setupTextSize(){
 const down=$("smallerText"),up=$("largerText");
 if(!down?.parentElement || !up)return;
 const key="genesis.textSize";
 let size=100;
 try{
  const saved=Number(localStorage.getItem(key));
  if(saved>=80 && saved<=150 && saved%10===0)size=saved;
 }catch{}
 function applySize(delta){
  size=Math.min(150,Math.max(80,size+delta));
  document.documentElement.style.fontSize=size+"%";
  down.disabled=size===80;
  up.disabled=size===150;
  if(delta){
   try{localStorage.setItem(key,String(size))}catch{}
  }
 }
 down.onclick=()=>applySize(-10);
 up.onclick=()=>applySize(10);
 applySize(0);
 down.parentElement.hidden=false;
}
setupTextSize();
