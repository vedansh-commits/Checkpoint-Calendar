(function(){
'use strict';
/* ================= motion (kept quiet on purpose) ================= */
const hasG = typeof gsap !== 'undefined';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const noop = () => {};
const G = hasG ? gsap : { to: noop, from: noop, fromTo: noop, set: noop, killTweensOf: noop };
if (hasG) { if (typeof Flip !== 'undefined') gsap.registerPlugin(Flip); if (RM) gsap.globalTimeline.timeScale(50); }
const hasFlip = hasG && typeof Flip !== 'undefined' && !RM;
const show = (els, from, extra={}) => G.fromTo(els, Object.assign({opacity:0}, from), Object.assign({opacity:1,x:0,y:0,duration:.35,ease:'power2.out',clearProps:'transform,opacity'}, extra));

/* ================= utilities ================= */
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DOWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const pad=n=>String(n).padStart(2,'0');
const iso=(y,m,d)=>{const t=new Date(y,m,d);return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`};
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const fmt=s=>{if(!s)return '';const d=parse(s);return `${DOW[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`};
const fmtShort=s=>{if(!s)return '';const d=parse(s);return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`};
const days=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const localToday=()=>{const d=new Date();return iso(d.getFullYear(),d.getMonth(),d.getDate())};
let TODAY=localToday();
const COLORS=['c1','c2','c3','c4','c5','c6'];
const initials=n=>String(n||'?').split(/\s+/).filter(Boolean).map(w=>w[0]).join('').slice(0,2).toUpperCase();
const ICON_DONE='<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const ICON_LATE='<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.8M8 11v.2" stroke-linecap="round"/></svg>';
const ICON_EDIT='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10.5 3.5l2 2L6 12H4v-2z"/></svg>';
document.querySelectorAll('.logoSlot').forEach(s=>s.replaceWith($('#logoTpl').content.cloneNode(true)));

const CHECKS={
 'Script writing':['Brief agreed with lead','First draft','Review round','Final script locked'],
 'Video shooting':['Shot list ready','Location and props booked','Footage backed up'],
 'Editing':['Rough cut','Colour and sound','Subtitles','Final export'],
 'Caption & posting':['Caption written','Hashtags and tags','Scheduled','Posted and link logged'],
 'Development':['Tasks broken down','Feature complete','Code review','Merged'],
 'Testing':['Test plan','Device testing','Bugs logged','Fixes verified','Sign-off'],
 'Live':['Release notes','Deployed','Smoke check after launch'],
 'Design':['Moodboard','Homepage mock','Product page mock','Client approval'],
 'Site build':['Theme set up','Pages built','Products imported','Payments tested'],
 'Launch':['Domain connected','Final QA','Launched'],
 'Keyword research':['Pull search data','Shortlist keywords','Map keywords to pages'],
 'On-page fixes':['Titles and meta','Internal links','Image alt text','Page speed fixes'],
 'Backlinks':['Outreach list','Emails sent','Links secured'],
 'Monthly report':['Rankings','Traffic','Summary for admin']
};

/* ================= server calls ================= */
async function api(path, body){
  const opt = body ? { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {};
  let r;
  try { r = await fetch(path, Object.assign({ credentials:'same-origin', cache:'no-store' }, opt)); }
  catch (e) { throw new Error('No connection. Check your internet and try again.'); }
  let data = {};
  try { data = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== '/api/auth') { showAuth('login', 'Your session ended. Please sign in again.'); throw new Error('Please sign in again.'); }
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
let queue = Promise.resolve();
function write(path, body){
  const p = queue.then(() => { setSync('busy'); return api(path, body); });
  queue = p.catch(()=>{});
  return p.then(d => { setSync('ok'); return d; }, e => { setSync('err'); throw e; });
}

/* ================= state ================= */
const state={y:0,m:0,view:'month',off:new Set(),status:'all'};
let data={me:null,teams:[],users:[],items:[],sheetUrl:''};
let lastSync=0, loading=false;
const isAdmin=()=>data.me&&data.me.role==='admin';
const iLead=t=>!!(data.me&&t&&t.lead===data.me.id);
const leadsAny=()=>data.teams.some(iLead);
const canAdd=()=>isAdmin()||leadsAny();
const addableTeams=()=>isAdmin()?data.teams:data.teams.filter(iLead);
const team=id=>data.teams.find(t=>t.id===id)||{id:'',name:'Team',lead:'',leadName:'',color:'c6',stages:[]};
const leadName=t=>{const u=data.users.find(x=>x.id===t.lead);return u?u.name:(t.leadName||'Unassigned')};
const isLate=it=>it.status!=='done'&&it.date<TODAY;
const stateOf=it=>it.status==='done'?'done':isLate(it)?'late':it.status;
const STATUS_LABEL={todo:'Not started',doing:'In progress',done:'Done',late:'Overdue'};
const badge=it=>{const s=stateOf(it);return `<span class="badge ${s}">${STATUS_LABEL[s]}</span>`};
const pct=it=>it.checklist.length?Math.round(100*it.checklist.filter(c=>c.done).length/it.checklist.length):(it.status==='done'?100:0);
const monthKey=()=>`${state.y}-${pad(state.m+1)}`;
const prevMonthKey=()=>{const d=new Date(state.y,state.m-1,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const inMonth=it=>it.date.slice(0,7)===monthKey();
const order=t=>data.teams.findIndex(x=>x.id===t);
const shownTeams=()=>data.teams.filter(t=>!state.off.has(t.id));
const byTeam=()=>{const ids=new Set(shownTeams().map(t=>t.id));return data.items.filter(i=>ids.has(i.team))};
const visible=()=>byTeam().filter(i=>state.status==='all'||stateOf(i)===state.status);

/* ================= sign in ================= */
function showAuth(mode, msg){
  stopPolling();
  $('#app').hidden=true; $('#auth').hidden=false;
  closeDrawer(true); if(!$('#modal').hidden){ $('#modal').hidden=true; $('#modal').innerHTML=''; }
  const card=$('#authCard');
  const demo=window.CHECKPOINT_DEMO?`<p class="demo-note">${window.CHECKPOINT_DEMO.loginNote}</p>`:'';
  if(mode==='setup'){
    card.innerHTML=`<h1>Set up the admin profile</h1><p class="sub">This is the first visit, so there are no profiles yet. Create yours to start.</p>
    <form id="setupForm" autocomplete="on">
      <label class="f" for="sKey">Set-up key<input class="inp" id="sKey" required autocomplete="off"><span class="hint">The ADMIN_SETUP_KEY value you saved in Vercel.</span></label>
      <label class="f" for="sName">Your name<input class="inp" id="sName" required autocomplete="name"></label>
      <label class="f" for="sEmail">Email<input class="inp" id="sEmail" type="email" required autocomplete="email"></label>
      <label class="f" for="sPw">Password<input class="inp" id="sPw" type="password" minlength="8" required autocomplete="new-password"><span class="hint">At least 8 characters.</span></label>
      <p class="err" id="authErr">${esc(msg||'')}</p>
      <button class="btn primary" type="submit">Create admin profile</button>
    </form>`;
  }else{
    card.innerHTML=`<h1>Sign in</h1><p class="sub">Use the email and password your admin gave you.</p>${demo}
    <form id="loginForm" autocomplete="on">
      <label class="f" for="lEmail">Email<input class="inp" id="lEmail" type="email" required autocomplete="username"></label>
      <label class="f" for="lPw">Password<input class="inp" id="lPw" type="password" required autocomplete="current-password"></label>
      <p class="err" id="authErr">${esc(msg||'')}</p>
      <button class="btn primary" type="submit">Sign in</button>
    </form>`;
  }
  card.prepend($('#logoTpl').content.cloneNode(true));
  show(card,{y:12});
  const f=card.querySelector('input'); f&&setTimeout(()=>f.focus(),80);
  const form=card.querySelector('form');
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type=submit]'); btn.disabled=true; $('#authErr').textContent='';
    try{
      const body = mode==='setup'
        ? {action:'setup',setupKey:$('#sKey').value.trim(),name:$('#sName').value,email:$('#sEmail').value,password:$('#sPw').value}
        : {action:'login',email:$('#lEmail').value,password:$('#lPw').value};
      const d=await api('/api/auth',body);
      data.me=d.user; await startApp();
    }catch(err){ $('#authErr').textContent=err.message; btn.disabled=false; }
  };
}
async function boot(){
  try{
    const d=await api('/api/auth');
    if(d.user){ data.me=d.user; await startApp(); }
    else showAuth(d.needsSetup?'setup':'login');
  }catch(e){
    $('#authCard').innerHTML=`<h1>Can't reach the calendar</h1><p class="sub">${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Try again</button>`;
  }
}
async function startApp(){
  const t=parse(TODAY); state.y=t.getFullYear(); state.m=t.getMonth(); state.view='month'; state.status='all'; state.off.clear();
  await loadMonth();
  $('#auth').hidden=true; $('#app').hidden=false;
  renderAll(); animateViewIn(); show('.sidebar .nav button, .team-row',{x:-6},{stagger:.03});
  startPolling();
}

/* ================= loading + live sync ================= */
async function loadMonth(){
  loading=true;
  try{
    const d=await api(`/api/data?month=${monthKey()}`);
    data=Object.assign(data,d); TODAY=localToday(); lastSync=Date.now(); setSync('ok');
    return true;
  }catch(e){ setSync('err'); toast(e.message); return false; }
  finally{ loading=false; }
}
function setSync(kind){
  const el=$('#sync'); if(!el) return;
  el.classList.toggle('busy',kind==='busy'); el.classList.toggle('err',kind==='err');
  el.querySelector('span').textContent = kind==='busy'?'Saving…':kind==='err'?'Last change not saved':(window.CHECKPOINT_DEMO?'Demo data, not saved to a sheet':'Saved to Google Sheet');
}
let pollTimer=null;
function startPolling(){
  stopPolling();
  pollTimer=setInterval(async()=>{
    if(document.hidden||loading||!$('#modal').hidden||dragId) return;
    const before=JSON.stringify([data.items,data.teams,data.users]);
    const ok=await loadMonth();
    if(ok&&JSON.stringify([data.items,data.teams,data.users])!==before){
      refresh();
      if(openId && !drawer.contains(document.activeElement)) openItem(openId,true);
    }
  },20000);
}
function stopPolling(){ if(pollTimer) clearInterval(pollTimer); pollTimer=null; }
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&data.me&&Date.now()-lastSync>15000) loadMonth().then(ok=>ok&&refresh()); });

/* ================= chrome: sidebar, header, toolbar ================= */
function renderChrome(){
  $('#meAvatar').textContent=initials(data.me.name);
  $('#meName').textContent=data.me.name;
  $('#meRole').textContent=isAdmin()?'Admin':'Member';
  $('#addBtn').hidden=!canAdd()||state.view==='people';
  $('#newTeamBtn').hidden=!isAdmin();
  const sl=$('#sheetLink'); sl.hidden=!(isAdmin()&&data.sheetUrl); if(data.sheetUrl) sl.href=data.sheetUrl;
  document.querySelectorAll('.nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.view===state.view?'page':'false'));
  const titles={month:['Calendar','Every team\'s checkpoints for the month.'],teams:['Teams','Each project and how far along its checkpoints are.'],people:['People',isAdmin()?'Profiles, roles and how each coordinator is doing.':'Your team and how it is doing.']};
  $('#pageTitle').textContent=titles[state.view][0]; $('#pageSub').textContent=titles[state.view][1];
  $('#mtitle').textContent=`${MONTHS[state.m]} ${state.y}`;
  const admin=isAdmin();
  $('#teamList').innerHTML=data.teams.length?data.teams.map(t=>`<li><label class="team-row" style="--tc:var(--${t.color})" for="tf-${t.id}">
     <input type="checkbox" id="tf-${t.id}" data-team="${t.id}" ${state.off.has(t.id)?'':'checked'}>
     <span class="tn">${esc(t.name)}<small>${esc(leadName(t))}</small></span>
     ${admin?`<button class="edit" data-editteam="${t.id}" aria-label="Edit ${esc(t.name)}" title="Edit team">${ICON_EDIT}</button>`:'<span></span>'}</label></li>`).join('')
   :`<li><p class="empty-note">${admin?'No teams yet.':'You are not on a team yet.'}</p></li>`;
  const list=byTeam(), mo=list.filter(inMonth);
  const n={all:mo.length,todo:mo.filter(i=>stateOf(i)==='todo').length,doing:mo.filter(i=>stateOf(i)==='doing').length,done:mo.filter(i=>stateOf(i)==='done').length,late:list.filter(isLate).length};
  $('#filters').innerHTML=['all','todo','doing','done','late'].map(k=>`<button data-status="${k}" class="${k}" aria-pressed="${state.status===k}">${k==='all'?'All':STATUS_LABEL[k]} <b>${n[k]}</b></button>`).join('');
  $('#filters').hidden=state.view==='people';
  const late=list.filter(isLate);
  $('#alert').innerHTML = late.length&&state.status!=='late'&&state.view!=='people'
    ? `<div class="alert" role="status"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7.5"/><path d="M10 6v4.5M10 13.5v.3" stroke-linecap="round"/></svg><span><b>${late.length} checkpoint${late.length>1?'s are':' is'} overdue.</b> ${esc(late.slice(0,2).map(i=>`${i.stage} (${team(i.team).name})`).join(', '))}${late.length>2?' and more':''}.</span><button class="link" id="showLate">See the list</button></div>`:'';
}
const meBtn=$('#meBtn'), meMenu=$('#meMenu');
meBtn.onclick=e=>{
  e.stopPropagation();
  if(!meMenu.hidden){ meMenu.hidden=true; meBtn.setAttribute('aria-expanded','false'); return; }
  meMenu.innerHTML=`${isAdmin()?'<button data-m="people">Manage profiles</button>':''}<button data-m="password">Change password</button><button data-m="logout">Sign out</button>`;
  meMenu.hidden=false; meBtn.setAttribute('aria-expanded','true'); show(meMenu,{y:4},{duration:.2});
};
document.addEventListener('click',e=>{ if(!meMenu.hidden&&!meMenu.contains(e.target)){ meMenu.hidden=true; meBtn.setAttribute('aria-expanded','false'); } });
meMenu.addEventListener('click',async e=>{
  const b=e.target.closest('[data-m]'); if(!b) return; meMenu.hidden=true;
  if(b.dataset.m==='logout'){ try{ await api('/api/auth',{action:'logout'}); }catch(x){} data={me:null,teams:[],users:[],items:[],sheetUrl:''}; showAuth('login'); }
  if(b.dataset.m==='password') openPasswordModal();
  if(b.dataset.m==='people') switchView('people');
});

/* ================= month view ================= */
function ev(i){
  const t=team(i.team),s=stateOf(i);
  return `<button class="ev ${s}" data-id="${i.id}" data-flip-id="${i.id}" draggable="${isAdmin()}" style="--tc:var(--${t.color})" title="${esc(i.stage)}: ${esc(i.project)} (${esc(t.name)}, ${STATUS_LABEL[s]})">
   <span class="dot"></span><span class="t">${esc(i.stage)} <span>· ${esc(i.project)}</span></span>${s==='done'?ICON_DONE:s==='late'?ICON_LATE:''}</button>`;
}
function emptyTeamsHTML(){
  return `<div class="card empty-big">${isAdmin()
   ? `<h3>Start with your teams</h3><p>Add people first so you can pick each team's coordinator, then add a team. Each team gets its own tab in the Google Sheet.</p><div class="row-btns"><button class="btn" data-act="person">Add a person</button><button class="btn primary" data-act="team">Add a team</button></div>`
   : `<h3>No teams yet</h3><p>Your admin hasn't added you to a team. Once they do, your checkpoints appear here.</p>`}</div>`;
}
function renderMonth(){
  if(!data.teams.length) return emptyTeamsHTML();
  const {y,m}=state;
  const off=(new Date(y,m,1).getDay()+6)%7, dim=new Date(y,m+1,0).getDate();
  const cells=Math.ceil((off+dim)/7)*7;
  const by={};visible().forEach(i=>{(by[i.date]=by[i.date]||[]).push(i)});
  let h=`<div class="card cal"><div class="ghead">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span>${d}</span>`).join('')}</div><div class="grid">`;
  for(let k=0;k<cells;k++){
    const d=new Date(y,m,1-off+k), s=iso(d.getFullYear(),d.getMonth(),d.getDate());
    const list=(by[s]||[]).sort((a,b)=>order(a.team)-order(b.team));
    h+=`<div class="day${d.getMonth()!==m?' out':''}${s===TODAY?' today':''}" data-date="${s}" tabindex="0" role="button" aria-label="${fmt(s)}, ${list.length} checkpoint${list.length===1?'':'s'}">
     <span class="dnum">${d.getDate()}</span><div class="evs">${list.slice(0,4).map(ev).join('')}${list.length>4?`<span class="more">${list.length-4} more</span>`:''}</div></div>`;
  }
  h+='</div>';
  if(!data.items.some(inMonth)){
    h+=`<div class="blank"><div class="blank-card"><h3>${MONTHS[m]} ${y} is not set up yet</h3>
     ${isAdmin()?`<p>This adds each team's usual checkpoints to the calendar and creates their ${MONTHS[m]} tabs in the sheet. You can change the dates afterwards.</p><button class="btn primary" id="setupBtn">Set up ${MONTHS[m]}</button>`
     :`<p>Your admin hasn't set up ${MONTHS[m]} yet. Your checkpoints will appear here once they do.</p>`}</div></div>`;
  }
  return h+'</div>';
}

/* ================= teams view: one table per team ================= */
function renderTeams(){
  if(!data.teams.length) return emptyTeamsHTML();
  const ts=shownTeams();
  if(!ts.length)return `<div class="card empty-big"><p>All teams are hidden. Tick a team in the menu to show it.</p></div>`;
  return `<div class="stack-list">${ts.map(t=>{
    const all=data.items.filter(i=>i.team===t.id&&inMonth(i));
    const its=all.filter(i=>state.status==='all'||stateOf(i)===state.status);
    const done=all.filter(i=>i.status==='done').length, p=all.length?Math.round(100*done/all.length):0;
    const projects=[];its.forEach(i=>{let pr=projects.find(x=>x.name===i.project);if(!pr){pr={name:i.project,items:[]};projects.push(pr)}pr.items.push(i)});
    const cols=[...t.stages];its.forEach(i=>{if(!cols.includes(i.stage))cols.push(i.stage)});
    return `<section class="card" style="--tc:var(--${t.color})"><div class="sec-h"><span class="dot"></span><h2>${esc(t.name)}</h2><span class="meta">Coordinator: ${esc(leadName(t))}</span>
     <span class="right"><span class="bar"><i style="width:${p}%"></i></span>${done} of ${all.length} done</span></div>
     ${projects.length?`<div class="tablewrap"><table class="t"><thead><tr><th>Project</th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>
      ${projects.map(pr=>`<tr><td><b>${esc(pr.name)}</b></td>${cols.map(c=>{const i=pr.items.find(x=>x.stage===c);
        return `<td>${i?`<button class="cellbtn" data-id="${i.id}">${badge(i)}<small>Due ${fmtShort(i.date)}</small></button>`:'<span class="muted">–</span>'}</td>`}).join('')}</tr>`).join('')}
     </tbody></table></div>`:`<p class="empty-note" style="padding:14px 16px">No checkpoints${state.status!=='all'?' with this status':''} for ${esc(t.name)} in ${MONTHS[state.m]}.</p>`}
    </section>`}).join('')}</div>`;
}

/* ================= people view: two plain tables ================= */
function renderPeople(){
  const ts=shownTeams();
  const coord=`<section class="card"><div class="sec-h"><h2>Coordinators</h2><span class="meta">${MONTHS[state.m]} ${state.y}</span></div>
   ${ts.length?`<div class="tablewrap"><table class="t"><thead><tr><th>Coordinator</th><th>Team</th><th>Done</th><th>In progress</th><th>Not started</th><th>Overdue</th><th>Next deadline</th></tr></thead><tbody>
   ${ts.map(t=>{const its=data.items.filter(i=>i.team===t.id),mo=its.filter(inMonth),ln=leadName(t);
     const c=k=>mo.filter(i=>stateOf(i)===k).length,late=its.filter(isLate).length;
     const next=its.filter(i=>i.status!=='done'&&i.date>=TODAY).sort((a,b)=>a.date.localeCompare(b.date))[0];
     return `<tr><td><span class="nm"><span class="avatar" style="background:color-mix(in srgb,var(--${t.color}) 14%,#fff);color:var(--${t.color})">${esc(initials(ln))}</span>${esc(ln)}</span></td>
      <td><span class="nm" style="font-weight:500"><span class="dot" style="--tc:var(--${t.color})"></span>${esc(t.name)}</span></td>
      <td>${c('done')}</td><td>${c('doing')}</td><td>${c('todo')}</td><td class="${late?'num-late':''}">${late}</td>
      <td>${next?`<button class="cellbtn" data-id="${next.id}"><span>${esc(next.stage)}</span><small>${fmt(next.date)}</small></button>`:'<span class="muted">Nothing scheduled</span>'}</td></tr>`}).join('')}
   </tbody></table></div>`:'<p class="empty-note" style="padding:14px 16px">No teams to show.</p>'}</section>`;
  if(!isAdmin()) return data.teams.length?`<div class="stack-list">${coord}</div>`:emptyTeamsHTML();
  const rows=data.users.slice().sort((a,b)=>(b.role==='admin')-(a.role==='admin')||a.name.localeCompare(b.name));
  const prof=`<section class="card"><div class="sec-h"><h2>Profiles</h2><span class="meta">Everyone who can sign in. Members only see their own teams.</span><span class="right"><button class="btn primary" data-act="person">Add person</button></span></div>
   <div class="tablewrap"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Teams</th><th></th></tr></thead><tbody>
   ${rows.map(u=>{const tsu=data.teams.filter(t=>u.teams.includes(t.id)||t.lead===u.id);
    return `<tr><td><span class="nm"><span class="avatar">${esc(initials(u.name))}</span>${esc(u.name)}</span></td><td class="muted">${esc(u.email)}</td>
     <td>${u.active?(u.role==='admin'?'Admin':'Member'):'<span class="muted">Switched off</span>'}</td>
     <td><span class="tchips">${tsu.map(t=>`<span><span class="dot" style="--tc:var(--${t.color})"></span>${esc(t.name)}${t.lead===u.id?' (coordinator)':''}</span>`).join('')||'<span class="muted" style="border:0;padding:0">None</span>'}</span></td>
     <td style="text-align:right"><button class="link" data-editperson="${u.id}">Edit</button></td></tr>`}).join('')}
   </tbody></table></div></section>`;
  return `<div class="stack-list">${prof}${data.teams.length?coord:emptyTeamsHTML()}</div>`;
}

/* ================= render orchestration ================= */
function viewHTML(){return state.view==='month'?renderMonth():state.view==='teams'?renderTeams():renderPeople()}
function animateViewIn(){
  const v=$('#view');
  if(state.view==='month'){ show(v.querySelectorAll('.ev'),{y:3},{stagger:.004,duration:.25}); const b=v.querySelector('.blank-card'); if(b) show(b,{y:10}); }
  else show(v.querySelectorAll('.stack-list > .card, .empty-big'),{y:8},{stagger:.05});
}
function renderAll(){ renderChrome(); $('#view').innerHTML=viewHTML(); }
function refresh(){
  const st=(hasFlip&&state.view==='month')?Flip.getState('#view .ev'):null;
  renderAll();
  if(st)Flip.from(st,{targets:'#view .ev',duration:.4,ease:'power2.inOut',absolute:true,onEnter:els=>show(els,{},{duration:.25})});
}

/* ================= navigation ================= */
let navBusy=false;
async function goMonth(dir,target){
  if(navBusy) return; navBusy=true;
  const v=$('#view');
  if(target){state.y=target[0];state.m=target[1]}else{const d=new Date(state.y,state.m+dir,1);state.y=d.getFullYear();state.m=d.getMonth()}
  $('#mtitle').textContent=`${MONTHS[state.m]} ${state.y}`;
  if(hasG) gsap.to(v,{opacity:.4,duration:.15});
  await loadMonth();
  renderAll();
  G.fromTo(v,{opacity:.4,x:dir*12},{opacity:1,x:0,duration:.3,ease:'power2.out',clearProps:'transform,opacity'});
  navBusy=false;
}
$('#prev').onclick=()=>goMonth(-1);
$('#next').onclick=()=>goMonth(1);
$('#todayBtn').onclick=()=>{TODAY=localToday();const[y,m]=TODAY.split('-').map(Number);
  if(y===state.y&&m-1===state.m){const td=document.querySelector('.day.today');if(td)G.fromTo(td,{backgroundColor:'#f5f3ff'},{backgroundColor:'rgba(255,255,255,0)',duration:1,clearProps:'backgroundColor'});return}
  goMonth((y*12+m-1)>(state.y*12+state.m)?1:-1,[y,m-1])};
function switchView(v){
  if(v===state.view) return; state.view=v;
  renderAll(); animateViewIn();
}
document.querySelector('.nav').addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)switchView(b.dataset.view)});
$('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-status]');if(!b)return;state.status=b.dataset.status===state.status?'all':b.dataset.status;refresh()});
$('#alert').addEventListener('click',e=>{if(e.target.id==='showLate')openLateList()});
$('#teamList').addEventListener('click',e=>{const b=e.target.closest('[data-editteam]');if(b){e.preventDefault();openTeamModal(b.dataset.editteam)}});
$('#teamList').addEventListener('change',e=>{
  const id=e.target.dataset.team;if(!id)return;
  e.target.checked?state.off.delete(id):state.off.add(id);
  if(state.view==='month')refresh();else renderAll();
});
$('#newTeamBtn').onclick=()=>openTeamModal();
$('#addBtn').onclick=()=>openAddModal();

/* ================= view clicks + drag to reschedule ================= */
const V=$('#view');
V.addEventListener('click',e=>{
  if(e.target.closest('#setupBtn'))return setupMonth();
  const a=e.target.closest('[data-act]');if(a)return a.dataset.act==='team'?openTeamModal():openPersonModal();
  const p=e.target.closest('[data-editperson]');if(p)return openPersonModal(p.dataset.editperson);
  const c=e.target.closest('[data-id]');if(c){e.stopPropagation();return openItem(c.dataset.id)}
  const d=e.target.closest('.day');if(d)openDay(d.dataset.date);
});
V.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('day')){e.preventDefault();openDay(e.target.dataset.date)}});
let dragId=null;
V.addEventListener('dragstart',e=>{const c=e.target.closest('.ev');if(!c||!isAdmin())return;dragId=c.dataset.id;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',dragId)}catch(_){};c.style.opacity=.4});
V.addEventListener('dragend',e=>{const c=e.target.closest('.ev');if(c)c.style.opacity='';V.querySelectorAll('.drop').forEach(x=>x.classList.remove('drop'));dragId=null});
V.addEventListener('dragover',e=>{const d=e.target.closest('.day');if(!d||!dragId)return;e.preventDefault();V.querySelectorAll('.drop').forEach(x=>x!==d&&x.classList.remove('drop'));d.classList.add('drop')});
V.addEventListener('drop',e=>{const d=e.target.closest('.day');if(!d||!dragId)return;e.preventDefault();
  const it=data.items.find(i=>i.id===dragId);dragId=null;if(!it||it.date===d.dataset.date){refresh();return}
  patchItem(it,{date:d.dataset.date},`moved the deadline from ${fmtShort(it.date)} to ${fmtShort(d.dataset.date)}`);
  toast(`${it.stage} moved to ${fmt(d.dataset.date)}`)});

/* ================= saving a checkpoint ================= */
function patchItem(it,patch,note){
  const from=it.date;
  Object.assign(it,patch);
  if(it.status==='done'&&!it.completed)it.completed=TODAY;
  if(it.status!=='done')it.completed='';
  if(note)it.log.push({when:TODAY,who:data.me.name,what:note});
  refresh();
  return write('/api/items',{action:'update',id:it.id,from,patch,note}).then(d=>{
    const i=data.items.findIndex(x=>x.id===it.id); if(i>=0&&d.item){ data.items[i]=Object.assign(it,d.item); }
    if(d.item&&d.item.date.slice(0,7)!==monthKey()&&d.item.date.slice(0,7)!==prevMonthKey()) data.items=data.items.filter(x=>x.id!==it.id);
  }).catch(e=>{ toast(e.message); loadMonth().then(()=>{ refresh(); if(openId===it.id) openItem(it.id,true); }); });
}

/* ================= side panel ================= */
const drawer=$('#drawer'),scrim=$('#scrim');
let openId=null,lastFocus=null;
function showDrawer(html,quiet){
  const wasOpen=!drawer.hidden;
  drawer.innerHTML=html;
  if(!wasOpen){lastFocus=document.activeElement;drawer.hidden=false;scrim.hidden=false;
    G.fromTo(drawer,{xPercent:100},{xPercent:0,duration:.35,ease:'power3.out'});
    G.fromTo(scrim,{opacity:0},{opacity:1,duration:.25});
  }
  if(!quiet){const f=drawer.querySelector('.dr-close');f&&f.focus({preventScroll:true});}
}
function closeDrawer(instant){
  if(drawer.hidden)return;openId=null;
  const end=()=>{drawer.hidden=true;scrim.hidden=true;drawer.innerHTML='';if(lastFocus&&lastFocus.focus&&document.body.contains(lastFocus))lastFocus.focus({preventScroll:true})};
  if(instant||!hasG)return end();
  gsap.to(drawer,{xPercent:100,duration:.25,ease:'power2.in',onComplete:end});gsap.to(scrim,{opacity:0,duration:.25});
}
scrim.onclick=()=>closeDrawer();
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modal').hidden)closeModal();else if(!meMenu.hidden)meMenu.hidden=true;else closeDrawer()}});
const CLOSE='<button class="icon-btn dr-close" data-close aria-label="Close"><svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>';
const itemRows=list=>list.map(i=>{const t=team(i.team);
  return `<button class="dayitem" data-open="${i.id}"><span class="dot" style="--tc:var(--${t.color})"></span><span><b>${esc(i.stage)}</b><small>${esc(i.project)} · ${esc(t.name)} · due ${fmtShort(i.date)}</small></span>${badge(i)}</button>`}).join('');

function openDay(s){
  openId=null;
  const d=parse(s);
  const list=visible().filter(i=>i.date===s).sort((a,b)=>order(a.team)-order(b.team));
  showDrawer(`<div class="dr-h">${CLOSE}<div class="crumb">${s===TODAY?'Today':DOWL[d.getDay()]}</div>
   <h2>${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}</h2><p>${list.length?`${list.length} checkpoint${list.length>1?'s':''} due`:'Nothing due on this day'}</p></div>
   <div class="dr-b">${list.length?`<div class="daylist">${itemRows(list)}</div>`:''}
   ${canAdd()&&addableTeams().length?`<div><button class="btn primary" data-add="${s}">Add a checkpoint on ${fmtShort(s)}</button></div>`:''}</div>`);
}
function openLateList(){
  openId=null;
  const list=byTeam().filter(isLate).sort((a,b)=>a.date.localeCompare(b.date));
  showDrawer(`<div class="dr-h">${CLOSE}<div class="crumb">Needs attention</div><h2>Overdue checkpoints</h2><p>Past their deadline and not marked done.</p></div>
   <div class="dr-b"><div class="daylist">${itemRows(list)}</div></div>`);
}
const ckHTML=(c,n)=>`<li><label for="ck${n}"><input type="checkbox" id="ck${n}" data-n="${n}" ${c.done?'checked':''}><span class="txt">${esc(c.t)}</span></label></li>`;
const logHTML=it=>it.log.slice().reverse().slice(0,30).map(l=>`<li><b>${esc(l.who)}</b> ${esc(l.what)}<time>${fmtShort(l.when)}</time></li>`).join('')||'<li>No activity yet.</li>';
function openItem(id,quiet){
  const it=data.items.find(i=>i.id===id);if(!it){ if(quiet) closeDrawer(); return; }openId=id;
  const t=team(it.team),admin=isAdmin(),done=it.checklist.filter(c=>c.done).length,st=it.status;
  showDrawer(`<div class="dr-h">${CLOSE}<div class="crumb"><span class="dot" style="--tc:var(--${t.color})"></span>${esc(t.name)}</div>
   <h2>${esc(it.stage)}</h2><p>${esc(it.project)}</p>
   <dl class="dl"><dt>Status</dt><dd id="stBadge">${badge(it)}${isLate(it)?`<span class="muted" style="font-weight:500">${days(it.date,TODAY)} day${days(it.date,TODAY)>1?'s':''} late</span>`:''}</dd>
    <dt>Deadline</dt><dd>${fmt(it.date)}</dd><dt>Coordinator</dt><dd>${esc(leadName(t))}</dd>
    ${it.completed?`<dt>Completed</dt><dd>${fmt(it.completed)}${it.completed>it.date?` <span class="muted" style="font-weight:500">(${days(it.date,it.completed)}d after deadline)</span>`:''}</dd>`:''}</dl></div>
   <div class="dr-b">
    <div class="fld"><span class="lbl">Progress status</span>
     <div class="btngroup" id="stSeg">${[['todo','Not started'],['doing','In progress'],['done','Done']].map(([k,l])=>`<button data-st="${k}" aria-pressed="${st===k}">${l}</button>`).join('')}</div></div>
    <div class="fld"><span class="lbl">Checklist <span id="ckCount">${done} of ${it.checklist.length} done</span></span>
     <div class="pbar"><i id="pbar" style="width:${pct(it)}%"></i></div>
     <ul class="checks" id="checks" ${it.checklist.length?'':'hidden'}>${it.checklist.map((c,n)=>ckHTML(c,n)).join('')}</ul>
     <form class="addck" id="addCk"><input class="inp" id="newCk" placeholder="Add a checklist item" aria-label="New checklist item" maxlength="160"><button class="btn" type="submit">Add</button></form></div>
    <div class="two">
     <label class="f" for="fDue">Deadline<input class="inp" type="date" id="fDue" value="${it.date}" ${admin?'':'disabled title="Only an admin can move deadlines"'}></label>
     <label class="f" for="fDone">Completed on<input class="inp" type="date" id="fDone" value="${it.completed||''}"></label></div>
    <label class="f" for="fNotes">Notes<textarea class="inp" id="fNotes" maxlength="2000" placeholder="What happened, what's blocking, links to files">${esc(it.notes)}</textarea></label>
    <div class="fld"><span class="lbl">Activity</span><ul class="log" id="log">${logHTML(it)}</ul></div>
   </div>
   ${admin?`<div class="dr-f" id="rmWrap"><span class="hint">Changes save automatically</span><button class="btn danger" id="rmBtn">Remove</button></div>`:'<div class="dr-f"><span class="hint">Changes save automatically</span></div>'}`,quiet);
}
const cur=()=>data.items.find(i=>i.id===openId);
function afterItemChange(it){
  const done=it.checklist.filter(c=>c.done).length;
  $('#ckCount').textContent=`${done} of ${it.checklist.length} done`;
  if(hasG)G.to('#pbar',{width:pct(it)+'%',duration:.35,ease:'power2.out'});else $('#pbar').style.width=pct(it)+'%';
  $('#stSeg').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.st===it.status));
  $('#stBadge').innerHTML=badge(it);
  $('#fDone').value=it.completed||'';
  $('#log').innerHTML=logHTML(it);
}
drawer.addEventListener('click',e=>{
  if(e.target.closest('[data-close]'))return closeDrawer();
  const o=e.target.closest('[data-open]');if(o)return openItem(o.dataset.open);
  const a=e.target.closest('[data-add]');if(a)return openAddModal(a.dataset.add);
  const sb=e.target.closest('[data-st]');
  if(sb){const it=cur();const s=sb.dataset.st;if(it.status===s)return;
    const patch={status:s};
    if(s==='done'){patch.checklist=it.checklist.map(c=>({t:c.t,done:true}));patch.completed=it.completed||TODAY;drawer.querySelectorAll('#checks input').forEach(i=>i.checked=true)}
    else patch.completed='';
    patchItem(it,patch,s==='done'?'marked it done':`set status to ${s==='doing'?'in progress':'not started'}`);
    afterItemChange(it); if(s==='done')toast(`${it.stage} marked done`); return}
  if(e.target.closest('#rmBtn')){$('#rmWrap').innerHTML=`<div class="confirm">Remove this checkpoint from the sheet? <button class="btn danger" id="rmYes">Yes, remove</button><button class="btn" id="rmNo">Cancel</button></div>`;return}
  if(e.target.closest('#rmNo')){$('#rmWrap').innerHTML='<span class="hint">Changes save automatically</span><button class="btn danger" id="rmBtn">Remove</button>';return}
  if(e.target.closest('#rmYes')){const it=cur();data.items=data.items.filter(i=>i!==it);closeDrawer();refresh();
    write('/api/items',{action:'delete',id:it.id,from:it.date}).then(()=>toast('Checkpoint removed'),err=>{toast(err.message);loadMonth().then(refresh)});return}
});
drawer.addEventListener('change',e=>{
  const it=cur();if(!it)return;
  if(e.target.matches('#checks input')){
    const n=+e.target.dataset.n;const list=it.checklist.map(c=>({t:c.t,done:c.done}));list[n].done=e.target.checked;
    const all=list.every(c=>c.done), any=list.some(c=>c.done), prev=it.status;
    const patch={checklist:list};
    if(all&&prev!=='done'){patch.status='done';patch.completed=it.completed||TODAY}
    else if(!all&&prev==='done')patch.status='doing';
    else if(any&&prev==='todo')patch.status='doing';
    patchItem(it,patch,`${e.target.checked?'ticked':'unticked'} “${list[n].t}”`);
    afterItemChange(it); if(patch.status==='done')toast(`${it.stage} marked done`); return;
  }
  if(e.target.id==='fDone'){
    const v=e.target.value,prev=it.status;const patch={completed:v};
    if(v&&prev!=='done'){patch.status='done';patch.checklist=it.checklist.map(c=>({t:c.t,done:true}));drawer.querySelectorAll('#checks input').forEach(i=>i.checked=true)}
    else if(!v&&prev==='done')patch.status='doing';
    patchItem(it,patch,v?`set completed date to ${fmtShort(v)}`:'cleared the completed date');
    afterItemChange(it);return;
  }
  if(e.target.id==='fDue'&&e.target.value&&e.target.value!==it.date){
    const nd=e.target.value;patchItem(it,{date:nd},`moved the deadline from ${fmtShort(it.date)} to ${fmtShort(nd)}`);
    openItem(it.id,true);toast(`Deadline moved to ${fmt(nd)}`);return;
  }
  if(e.target.id==='fNotes'&&e.target.value!==it.notes){patchItem(it,{notes:e.target.value},'updated the notes');$('#log').innerHTML=logHTML(it)}
});
drawer.addEventListener('submit',e=>{
  if(e.target.id!=='addCk')return;e.preventDefault();
  const it=cur(),v=$('#newCk').value.trim();if(!v)return;
  const list=it.checklist.map(c=>({t:c.t,done:c.done}));list.push({t:v,done:false});
  const patch={checklist:list};if(it.status==='done')patch.status='doing';
  const ul=$('#checks');ul.hidden=false;ul.insertAdjacentHTML('beforeend',ckHTML(list[list.length-1],list.length-1));
  show(ul.lastElementChild,{y:-4});
  $('#newCk').value='';
  patchItem(it,patch,`added “${v}” to the checklist`);
  afterItemChange(it);
});

/* ================= modals ================= */
const modal=$('#modal');
function openModal(title,sub,body){
  modal.innerHTML=`<div class="scrim" data-mclose></div><div class="mcard"><div class="mhead"><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${body}</div>`;
  modal.hidden=false;
  G.fromTo(modal.querySelector('.scrim'),{opacity:0},{opacity:1,duration:.2});
  show(modal.querySelector('.mcard'),{y:10},{duration:.25});
  const f=modal.querySelector('input:not([type=hidden]):not([disabled]):not([type=radio]):not([type=checkbox]),select');f&&setTimeout(()=>f.focus(),60);
}
function closeModal(){
  const end=()=>{modal.hidden=true;modal.innerHTML=''};
  if(!hasG||modal.hidden)return end();
  gsap.to(modal,{opacity:0,duration:.15,onComplete:()=>{end();gsap.set(modal,{clearProps:'opacity'})}});
}
modal.addEventListener('click',e=>{if(e.target.closest('[data-mclose]'))closeModal()});
async function submitting(form,fn){
  const btn=form.querySelector('button[type=submit]'),err=form.querySelector('.err');
  btn.disabled=true; if(err) err.textContent='';
  try{ await fn(); }catch(e){ if(err) err.textContent=e.message; else toast(e.message); btn.disabled=false; }
}
const ACT=label=>`<div class="mact"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">${label}</button></div>`;
const randomPassword=()=>{const w='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';const a=new Uint32Array(12);crypto.getRandomValues(a);return Array.from(a,n=>w[n%w.length]).join('').replace(/(.{4})(?!$)/g,'$1-')};

function openAddModal(dateStr){
  if(isAdmin()&&!data.teams.length){ openTeamModal(); return; }
  const mine=addableTeams();
  if(!mine.length){ toast('You can only add checkpoints to a team you coordinate.'); return; }
  const def=dateStr||(monthKey()===TODAY.slice(0,7)?TODAY:monthKey()+'-01');
  openModal('New checkpoint','It goes on the calendar, into the team\'s tab in the sheet, and to the team\'s coordinator.',`
  <form id="addForm">
   <label class="f" for="aTeam">Team<select class="inp" id="aTeam">${mine.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><span class="hint" id="aLead"></span></label>
   <label class="f" for="aProj">Project<input class="inp" id="aProj" list="projList" placeholder="e.g. Customer story: Bloom Bakery" required maxlength="120"><datalist id="projList"></datalist></label>
   <div class="two"><label class="f" for="aStage">Checkpoint<input class="inp" id="aStage" list="stageList" required placeholder="e.g. Editing" maxlength="80"><datalist id="stageList"></datalist></label>
   <label class="f" for="aDate">Deadline<input class="inp" type="date" id="aDate" value="${def}" required></label></div>
   <label class="f" for="aChecks">Checklist<textarea class="inp" id="aChecks" placeholder="One item per line"></textarea><span class="hint">Pick a checkpoint above and its usual checklist fills in.</span></label>
   <p class="err"></p>${ACT('Add to calendar')}
  </form>`);
  const fill=()=>{const t=team($('#aTeam').value);$('#aLead').textContent='Assigned to '+leadName(t);
    $('#stageList').innerHTML=t.stages.map(s=>`<option value="${esc(s)}">`).join('');
    $('#projList').innerHTML=[...new Set(data.items.filter(i=>i.team===t.id).map(i=>i.project))].map(p=>`<option value="${esc(p)}">`).join('')};
  fill();$('#aTeam').onchange=fill;
  $('#aStage').oninput=()=>{const c=CHECKS[$('#aStage').value];if(c&&!$('#aChecks').dataset.touched)$('#aChecks').value=c.join('\n')};
  $('#aChecks').oninput=()=>$('#aChecks').dataset.touched=1;
  const form=$('#addForm');
  form.onsubmit=e=>{e.preventDefault();submitting(form,async()=>{
    const body={action:'create',team:$('#aTeam').value,project:$('#aProj').value,stage:$('#aStage').value,date:$('#aDate').value,
      checklist:$('#aChecks').value.split('\n').map(s=>s.trim()).filter(Boolean).map(t=>({t,done:false}))};
    const d=await write('/api/items',body);
    const it=d.item; state.off.delete(it.team); state.status='all'; closeModal(); closeDrawer(true);
    state.view='month';
    const [y,m]=it.date.split('-').map(Number);
    if(y!==state.y||m-1!==state.m) await goMonth((y*12+m)>(state.y*12+state.m+1)?1:-1,[y,m-1]);
    else { data.items.push(it); renderAll(); }
    const c=document.querySelector(`.ev[data-id="${it.id}"]`);
    if(c) G.fromTo(c,{backgroundColor:'#ede9fe'},{backgroundColor:'rgba(255,255,255,0)',duration:1.4,clearProps:'backgroundColor'});
    toast(`Added for ${leadName(team(it.team))} on ${fmt(it.date)}`);
  })};
}

function openTeamModal(id){
  const t=id?team(id):null;
  const free=t?t.color:(COLORS.find(c=>!data.teams.some(x=>x.color===c))||'c6');
  const people=data.users.filter(u=>u.active);
  const memberPeople=data.users.filter(u=>u.active&&u.role==='member');
  const isMember=u=>t&&u.teams.includes(t.id)&&t.lead!==u.id;
  openModal(t?'Edit team':'New team',t?'Change who coordinates it, its usual checkpoints or its colour.':`This also creates the team's ${MONTHS[state.m]} ${state.y} tab in the Google Sheet.`,`
  <form id="teamForm">
   <label class="f" for="tName">Team name<input class="inp" id="tName" required maxlength="60" placeholder="e.g. Paid Ads" ${t?`value="${esc(t.name)}" disabled`:''}>${t?'<span class="hint">Team names stay fixed because each month\'s tab in the sheet is named after the team.</span>':''}</label>
   <label class="f" for="tLead">Task coordinator<select class="inp" id="tLead"><option value="">Choose later</option>${people.map(u=>`<option value="${u.id}" ${t&&t.lead===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}</select>
    <span class="hint">Pick from the profiles you've added. <button type="button" class="link" data-newperson>Add a person</button></span></label>
   <fieldset><legend>Team members</legend><div class="checkgrid">${memberPeople.length?memberPeople.map(u=>`<label><input type="checkbox" name="tMembers" value="${u.id}" ${isMember(u)?'checked':''}>${esc(u.name)}</label>`).join(''):'<span class="hint">No member profiles yet. Add people first.</span>'}</div><span class="hint">They see the team's checkpoints but can't add new ones. The coordinator is added automatically.</span></fieldset>
   <label class="f" for="tStages">Usual checkpoints<input class="inp" id="tStages" placeholder="Brief, Creatives, Launch, Report" value="${t?esc(t.stages.join(', ')):''}"><span class="hint">Separate with commas. These are added when you set up a new month.</span></label>
   <fieldset><legend>Colour</legend><div class="swatches">${COLORS.map(c=>`<label><input type="radio" name="tColor" value="${c}" ${c===free?'checked':''} aria-label="Colour ${c.slice(1)}"><span style="--tc:var(--${c})"></span></label>`).join('')}</div></fieldset>
   <p class="err"></p>${ACT(t?'Save team':'Add team')}
  </form>`);
  modal.querySelector('[data-newperson]').onclick=()=>openPersonModal();
  const form=$('#teamForm');
  form.onsubmit=e=>{e.preventDefault();submitting(form,async()=>{
    const members=[...modal.querySelectorAll('input[name=tMembers]:checked')].map(i=>i.value);
    const body={action:t?'update':'create',id:t?t.id:undefined,name:$('#tName').value,lead:$('#tLead').value,stages:$('#tStages').value,
      members,color:(modal.querySelector('input[name=tColor]:checked')||{}).value,month:monthKey()};
    const d=await write('/api/teams',body);
    closeModal(); await loadMonth(); renderAll(); animateViewIn();
    toast(t?`${d.team.name} saved`:`${d.team.name} added, with its own tab in the sheet`);
  })};
}

function openPersonModal(id){
  const u=id?data.users.find(x=>x.id===id):null;
  const self=u&&u.id===data.me.id;
  openModal(u?'Edit profile':'Add a person',u?'Change their details, teams or access.':'They sign in with this email and the starting password, and can change the password later.',`
  <form id="personForm" autocomplete="off">
   <div class="two"><label class="f" for="pName">Name<input class="inp" id="pName" required maxlength="80" value="${u?esc(u.name):''}"></label>
   <label class="f" for="pEmail">Email<input class="inp" id="pEmail" type="email" required value="${u?esc(u.email):''}"></label></div>
   <label class="f" for="pRole">Role<select class="inp" id="pRole" ${self?'disabled':''}><option value="member" ${u&&u.role==='member'?'selected':''}>Member: sees and updates their own teams</option><option value="admin" ${u&&u.role==='admin'?'selected':''}>Admin: sees everything, adds teams and people</option></select></label>
   <fieldset><legend>Teams</legend><div class="checkgrid">${data.teams.length?data.teams.map(t=>`<label><input type="checkbox" name="pTeams" value="${t.id}" ${u&&u.teams.includes(t.id)?'checked':''}>${esc(t.name)}</label>`).join(''):'<span class="hint">No teams yet. You can add them to a team later.</span>'}</div></fieldset>
   ${u?`<label class="f" for="pPw">New password<input class="inp" id="pPw" placeholder="Leave empty to keep their password" autocomplete="new-password"><span class="hint">Only fill this in to reset it.</span></label>
     ${self?'':`<label class="toggle" for="pActive"><input type="checkbox" id="pActive" ${u.active?'checked':''}> Can sign in</label>`}`
    :`<label class="f" for="pPw">Starting password<input class="inp" id="pPw" required minlength="8" value="${randomPassword()}"><span class="hint">Made up for you. Change it if you like.</span></label>`}
   <p class="err"></p>${ACT(u?'Save profile':'Create profile')}
  </form>`);
  const form=$('#personForm');
  form.onsubmit=e=>{e.preventDefault();submitting(form,async()=>{
    const teams=[...modal.querySelectorAll('input[name=pTeams]:checked')].map(i=>i.value);
    const password=$('#pPw').value.trim(), name=$('#pName').value, email=$('#pEmail').value;
    if(u){
      const body={action:'update',id:u.id,name,email,teams};
      if(!self){body.role=$('#pRole').value;body.active=$('#pActive').checked}
      await write('/api/users',body);
      if(password) await write('/api/users',{action:'reset',id:u.id,password});
      await loadMonth(); if(self){data.me=Object.assign(data.me,data.users.find(x=>x.id===u.id)||{})} renderAll();
      if(password) showCreds(name,email,password,true); else { closeModal(); toast('Profile saved'); }
    }else{
      const d=await write('/api/users',{action:'create',name,email,role:$('#pRole').value,teams,password});
      await loadMonth(); renderAll();
      showCreds(d.user.name,d.user.email,password,false);
    }
  })};
}
function showCreds(name,email,password,reset){
  const text=`Checkpoint Calendar\n${location.origin}\nEmail: ${email}\nPassword: ${password}`;
  openModal(reset?'Password reset':'Profile created',`Send these details to ${esc(name)}. The password is only shown this once.`,
   `<div class="mbody"><div class="creds" id="credText">${esc(text)}</div></div><div class="mact"><button class="btn" id="copyCreds">Copy</button><button class="btn primary" data-mclose>Done</button></div>`);
  $('#copyCreds').onclick=()=>{
    const done=()=>{$('#copyCreds').textContent='Copied'};
    const selectText=()=>{const r=document.createRange();r.selectNodeContents($('#credText'));const s=getSelection();s.removeAllRanges();s.addRange(r)};
    if(navigator.clipboard)navigator.clipboard.writeText(text).then(done,selectText);else selectText();
  };
}
function openPasswordModal(){
  openModal('Change password','Use at least 8 characters.',`
  <form id="pwForm"><label class="f" for="cpOld">Current password<input class="inp" id="cpOld" type="password" required autocomplete="current-password"></label>
   <label class="f" for="cpNew">New password<input class="inp" id="cpNew" type="password" minlength="8" required autocomplete="new-password"></label>
   <p class="err"></p>${ACT('Change password')}</form>`);
  const form=$('#pwForm');
  form.onsubmit=e=>{e.preventDefault();submitting(form,async()=>{await write('/api/auth',{action:'password',current:$('#cpOld').value,next:$('#cpNew').value});closeModal();toast('Password changed')})};
}

/* ================= month set-up ================= */
async function setupMonth(){
  const btn=$('#setupBtn'); if(btn){btn.disabled=true;btn.textContent='Setting up…';}
  try{
    const d=await write('/api/month',{month:monthKey()});
    data.items.push(...d.items); renderAll(); animateViewIn();
    toast(`${MONTHS[state.m]} is set up. Drag checkpoints to change their dates.`);
  }catch(e){ toast(e.message); if(btn){btn.disabled=false;btn.textContent=`Set up ${MONTHS[state.m]}`;} }
}

/* ================= toast ================= */
let tt;function toast(msg){const t=$('#toast');t.textContent=msg;G.killTweensOf(t);
  if(!hasG){t.style.opacity=1;clearTimeout(tt);tt=setTimeout(()=>t.style.opacity=0,3000);return}
  gsap.fromTo(t,{y:10,opacity:0},{y:0,opacity:1,duration:.25});gsap.to(t,{opacity:0,duration:.25,delay:3})}

boot();
})();
