/* State lives in three places, the same shape online (db) and on one shared phone (local):
   game/main  = whose turn, which phase, which issue
   seats/pN   = a manager: name n, caricature c, on
   ranks/<gid>-<round>-<pid> = one ranking. Scores are always computed from these, never stored. */
if(!window.DEMO_SHELL){
const NAMES=['עודד','עמית','עמית סגוש','אור','סיגל','שחר'];
/* demo mode: demo.html runs this page in frames named #demo-host / #demo-p0..p5 and keeps one shared store for them */
const DEMO=(location.hash.match(/^#demo-(host|p\d)$/)||[])[1]||null;
/* The game's data lives under rooms/<key>. The key comes only in the link (#k=...), never in the code, so only people with the link can reach the game. */
const ROOM=(()=>{if(DEMO)return null;const m=location.hash.match(/[#&]k=([A-Za-z0-9]{20,})/);try{if(m){localStorage.setItem('naana-room',m[1]);return m[1]}return localStorage.getItem('naana-room')}catch(e){return m?m[1]:null}})();
function demoDb(){
  let store={};const subs=[];
  addEventListener('message',e=>{const m=e.data;if(!m||m.demo!==1)return;
    if(m.t==='s'){store=m.store||{};subs.forEach(f=>f())}
    if(m.t==='auto')demoAuto();
    if(m.t==='click'){const el=document.querySelector(m.sel);if(el){try{el.scrollIntoView({block:'center',behavior:'smooth'})}catch(x){}el.classList.add('tap');setTimeout(()=>{el.classList.remove('tap');el.click()},500)}}
    if(m.t==='top')scrollTo({top:0,behavior:'smooth'});
    if(m.t==='reveal'){const g=D.game;if(g&&g.phase==='guess'&&U.me===g.active&&guessers().length&&!missing().length)toCheck()}});
  const send=(op,path,data)=>{parent.postMessage({demo:1,t:'w',op,path,data:data==null?null:JSON.parse(JSON.stringify(data))},'*');return Promise.resolve()};
  parent.postMessage({demo:1,t:'hello'},'*');
  return{doc:path=>({set:x=>send('set',path,x),update:x=>send('upd',path,x),delete:()=>send('del',path),
    onSnapshot(fn){const f=()=>fn({exists:!!store[path],data:()=>store[path]});subs.push(f);f()}}),
    collection:c=>({onSnapshot(fn){const f=()=>fn({docs:Object.keys(store).filter(k=>k.startsWith(c+'/')).map(k=>({id:k.slice(c.length+1),data:()=>store[k]}))});subs.push(f);f()}})};
}
function demoSetup(){
  setMode('online');
  if(DEMO==='host'){U.watch=true;write('set','seats/host',{at:Date.now()})}
  else{U.me=DEMO;U.watch=false;write('set','seats/'+DEMO,{n:NAMES[+DEMO.slice(1)],c:null,on:true})}
  render();
}
function demoAuto(){
  const g=D.game,m=U.me;if(!g||!m||!g.order||!g.order.includes(m))return;
  const i=iss(g.issue);
  if((g.phase==='rank'&&m===g.active&&!rk(m))||(g.phase==='guess'&&m!==g.active&&!rk(m))){U.pick=shuffle(i.o.map((_,x)=>x));lock()}
}
const LS='naana-top5-v2',CHECK_ROW=900,CHECK_MS=5200;
const $=id=>document.getElementById(id),app=$('app'),dlg=$('dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HAND=5;const grow=t=>{t.style.height='auto';t.style.height=Math.max(72,t.scrollHeight+4)+'px'};
function mkDeal(order){const ws=shuffle(WORDS.map((_,k)=>k)),deal={};order.forEach((p,n)=>{deal[p]=[...Array(HAND).keys()].map(j=>ws[(n*HAND+j)%ws.length])});return deal}
const iss=id=>{const g=D.game||{},n=Math.max(0,(g.order||[]).indexOf(id)),ws=(g.deal&&g.deal[id])||[...Array(HAND).keys()].map(j=>(n*HAND+j)%WORDS.length);
  return{id,t:'הקלפים של '+seat(id).n,s:'מה הכי חשוב לך בעבודה, בעדיפות עליונה? ומה הכי פחות?',a:'1 = הכי חשוב לי',b:HAND+' = הכי פחות חשוב לי',o:ws.map(k=>WORDS[k%WORDS.length]),
  d:'איזו מילה מהקלפים האלה הכי חסרה אצלנו היום, ומה אפשר לעשות כבר מחר כדי שתקרה?',r:[]}};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const TIMES={rank:4,discuss:3,guess:10};

/* ---------- storage ---------- */
let D={game:null,seats:{},ranks:{}},db=null,dbState='wait',err='';
/* U: this device only */
let hostW=0;const H=()=>U.mode==='local'||U.watch;const HOSTLINK=/[?&]host(=|&|$)/.test(location.search);
let U={mode:null,me:null,watch:false,pick:[],pickKey:'',dbl:false,sel:[],own:['','',''],cover:''};
let L={game:null,seats:{},ranks:{}};
const persist=()=>{if(DEMO)return;try{localStorage.setItem(LS,JSON.stringify({U,L}))}catch(e){}};
let chain=Promise.resolve();
function write(kind,path,data){
  if(U.mode==='local'){
    const [c,id]=path.split('/'),box=c==='game'?null:L[c];
    if(c==='game')L.game=kind==='del'?null:kind==='upd'?{...L.game,...data}:data;
    else if(kind==='del')delete box[id];else box[id]=kind==='upd'?{...box[id],...data}:data;
    D=L;persist();render();return Promise.resolve();
  }
  const run=()=>{const r=db.doc(path);return kind==='del'?r.delete():kind==='upd'?r.update(data):r.set(data)};
  chain=chain.then(()=>run().catch(e=>e.code==='unavailable'?new Promise(r=>setTimeout(r,600+Math.random()*600)).then(run):Promise.reject(e)))
   .then(()=>{if(err){err='';render()}},e=>{
     err=e.code==='invalid_argument'||e.code==='permission-denied'?'המשחק לא מצליח לשמור. כנראה שתקופת הניסיון של מסד הנתונים נגמרה, וצריך לעדכן את הכללים בפיירבייס. בינתיים אפשר לשחק בטלפון אחד משותף.':'השמירה לא עברה. כדאי לבדוק את החיבור ולנסות שוב.';render()});
  return chain;
}
const patch=d=>write('upd','game/main',d);
let subbed=false;
function subscribe(){
  if(subbed||!db)return;subbed=true;
  const got={},t=setTimeout(()=>{if(!got.game){dbState='slow';render()}},10000);
  const bad=e=>{clearTimeout(t);dbState='none';subbed=false;render()};
  const ok=k=>{got[k]=1;if(got.game&&got.seats&&got.ranks){clearTimeout(t);dbState='ok'}render()};
  const coll=k=>s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());N[k]=o;sync();ok(k)};
  db.doc('game/main').onSnapshot(s=>{N.game=s.exists?s.data():null;sync();ok('game')},bad);
  db.collection('seats').onSnapshot(coll('seats'),bad);
  db.collection('ranks').onSnapshot(coll('ranks'),bad);
}
const N={game:null,seats:{},ranks:{}};
const sync=()=>{if(U.mode==='online')D=N};

/* ---------- derived ---------- */
/* each manager's own caricature, matched by name */
const CHAR_OF={'עודד':0,'סיגל':1,'אור':2,'שחר':3,'עמית':4,'עמית סגוש':5};
const seat=p=>{const s=D.seats[p]||{n:NAMES[+p.slice(1)]||'משתתף '+(+p.slice(1)+1),c:null,on:false},m=CHAR_OF[String(s.n||'').trim()];return m!=null?{...s,c:m}:s};
/* עודד ועמית: לשון זכר. כל השאר: לשון נקבה */
const MALE=['עודד','עמית'];
const gx=(p,m,f)=>MALE.includes(String(seat(p).n||'').trim())?m:f;
const nm=p=>esc(seat(p).n);
function seatIds(){const s=new Set(NAMES.map((_,i)=>'p'+i));Object.keys(D.seats).forEach(k=>/^p\d$/.test(k)&&s.add(k));return[...s].sort()}
const isOn=p=>U.mode==='local'?D.seats[p]?.on!==false:!!D.seats[p]?.on;
const rk=(p,round=D.game.round)=>D.ranks[`${D.game.gid}-${round}-${p}`];
const guessers=()=>D.game.order.filter(p=>p!==D.game.active);
const missing=()=>guessers().filter(p=>!rk(p));
function me(){const g=D.game;if(U.mode==='local')return g?.phase==='guess'?missing()[0]:g?.active;return U.watch?null:U.me}
/* every word in its exact place = 1 point */
function score(sec,gs){let base=0,dist=0;sec.forEach((o,i)=>{const d=Math.abs(gs.indexOf(o)-i);dist+=d;if(d===0)base++});return{base,dist,total:base}}
function roundRes(h){
  const s=rk(h.active,h.round);if(!s)return null;
  const list=D.game.order.filter(p=>p!==h.active&&rk(p,h.round)).map(p=>{const r=rk(p,h.round),x=score(s.o,r.o);return{p,...x,dbl:!!r.dbl,pts:x.total*(r.dbl?2:1),pct:Math.round(x.base/s.o.length*100),o:r.o}})
   .sort((a,b)=>b.base-a.base||a.dist-b.dist);
  const avg=list.length?list.reduce((t,x)=>t+x.base,0)/list.length:0;
  return{...h,sec:s.o,list,known:Math.round(avg/s.o.length*100),apts:0,win:list.filter(x=>x.base===list[0].base&&x.dist===list[0].dist)};
}
const allRes=()=>(D.game?.hist||[]).map(roundRes).filter(Boolean);
function totals(){
  const t={};(D.game?.order||[]).forEach(p=>t[p]={p,pts:0,guess:0,wins:0,known:null});
  const rs=allRes();if(U.checking)rs.pop();
  rs.forEach(r=>{if(t[r.active]){t[r.active].pts+=r.apts;t[r.active].known=r.known}r.list.forEach(x=>{t[x.p].pts+=x.pts;t[x.p].guess+=x.pts});r.win.forEach(x=>t[x.p].wins++)});
  return Object.values(t);
}
const usedDbl=p=>Object.entries(D.ranks).some(([k,r])=>k.startsWith(D.game.gid+'-')&&r.pid===p&&r.dbl);
const timeUp=()=>D.game.ends&&Date.now()>D.game.ends;

/* ---------- pictures ---------- */
const svg=(c,cls='ch',vb='0 0 240 250',lab='')=>`<svg class="${cls}" viewBox="${vb}" ${lab?`role="img" aria-label="${lab}"`:'aria-hidden="true"'}>${CHARS[c]}</svg>`;
const has=p=>seat(p).c!=null&&CHARS[seat(p).c];
const av=p=>`<span class="av">${has(p)?svg(seat(p).c,'','34 14 172 172'):`<i>${esc(seat(p).n.trim()[0]||'?')}</i>`}</span>`;
const big=p=>has(p)?svg(seat(p).c,'ch','0 0 240 250','קריקטורה של '+nm(p)):`<span class="ph">${esc(seat(p).n.trim()[0]||'?')}</span>`;
const bubble=(p,fresh)=>`<div class="bubble giggle ${fresh?'pop':''}">${big(p)}<span class="ha h1">חי חי</span><span class="ha h2">חחח</span><span class="nm">${nm(p)}</span></div>`;
const draw=g=>`<div class="draw">${g.order.map(p=>{const done=(g.hist||[]).some(h=>h.active===p);return `<span class="${p===g.active?'pick':done?'done':''}">${av(p)}<small>${nm(p)}${done&&p!==g.active?' ✓':''}</small></span>`}).join('')}</div>`;
const cube=(n,cls)=>`<div class="dice" aria-hidden="true"><div class="cube ${cls}">${[n||'?',...[1,2,3,4,5,6].filter(x=>x!==n)].slice(0,6).map((x,i)=>`<div class="face f${i+1}">${x}</div>`).join('')}</div></div>`;
const timer=()=>{const g=D.game,tot=(g.times||TIMES)[g.phase]*60000;return `<div class="timer" data-tot="${tot}" role="timer"><b></b><div><i></i></div></div>`};
const hint=(img,html,cls='')=>`<div class="hint"><img src="img/${img}" alt="" class="${cls}"><div>${html}</div></div>`;

/* ---------- views ---------- */
let html='',lastKey='';
function render(){
  if(window.DEMO_SHELL||!$('app'))return;
  const g=D.game,key=[U.mode,g?.gid,g?.round,g?.phase].join();
  const fresh=key!==lastKey;
  if(fresh&&g){onPhase(g);lastKey=key;scrollTo({top:0})}else if(fresh)lastKey=key;
  if(fresh)U.fresh=true;
  const v=!U.mode?home():U.mode==='online'&&dbState!=='ok'?connecting():!g||g.phase==='lobby'?lobby():g.phase==='end'?end():play(g);
  const out=(err?`<div class="note" role="alert">${esc(err)}</div>`:'')+v;
  if(out!==html){
    const f=document.activeElement,id=f&&f.id,at=f&&f.selectionStart;
    app.innerHTML=html=out;[0,1,2].forEach(k=>{const e=$('own'+k);if(e){e.value=U.own[k]||'';grow(e)}});
    if(id&&$(id)&&app.contains($(id))){$(id).focus({preventScroll:true});try{$(id).setSelectionRange(at,at)}catch(e){}}
  }
  tick();
}
function onPhase(g){
  U.fresh=true;clearTimeout(U.ft);U.ft=setTimeout(()=>{U.fresh=false},900);
  U.sel=[];U.own=['','',''];U.checking=false;
  if(g.phase==='check'){const seen=Date.now()-(g.at||0)>20000;if(!seen){U.checking=true;U.row=0;U.t0=Date.now()}}
}
function home(){
  return `<div class="home"><div><h1>טופ 5 של הקובייה</h1>
  <p class="sit">כמה טוב אתם מכירים אחד את השנייה? בכל תור נפתחים חמישה קלפים עם מילים. מי שבתור מדרג בסוד מה הכי חשוב לו, וכל השאר מנחשים את הסדר.</p>
  <div class="modes">
  <button id="mOnline"><b>כל אחד בטלפון שלו</b>כולם פותחים את אותו קישור ורואים הכל יחד</button>
  <button class="ghost" id="mLocal"><b>טלפון אחד לכולם</b>המכשיר עובר מיד ליד, בלי חיבור</button></div>
  <p class="muted" style="margin-top:10px"><button class="ghost" id="demoBtn" style="width:100%">▶ סרטון הדגמה והדמיה לבדיקה</button></p>
  </div><img src="img/house.png" alt="איור של בית, עגורן ושני אנשי צוות"></div>${howto()}`;
}
function howto(){return `<div class="card"><h3>איך משחקים</h3><ol class="steps">
  <li><span><b>בוחרים שחקן.</b> המערכת בוחרת באקראי את מי שבתור, והוא פותח חמישה קלפים עם מילים, אצל כולם. לכל מנהל יש חמש מילים משלו.</span></li>
  <li><span><b>דירוג בסוד.</b> מי שבתור מדרג את חמש המילים מהכי חשוב לו, בעדיפות עליונה, ועד הכי פחות.</span></li>
  <li><span><b>מנחשים ביחד.</b> כולם מדברים בקול, מתווכחים ומחליטים מה הוא דירג. כל אחד מסדר בטלפון שלו ולוחץ "בדוק?". יש לדיון עד 10 דקות.</span></li>
  <li><span><b>חשיפה.</b> ברגע שכולם לחצו, גם לפני שעברו 10 הדקות, מי שבתור לוחץ "חשיפה!": זיקוקים, הדירוג שלו, וכל אחד רואה את הקלפים שלו מולו.</span></li>
  <li><span><b>רגע האמת.</b> מי שבתור מסביר את המקום הראשון ואת האחרון, והשולחן כותב כלל בית.</span></li></ol>
  <p class="muted">כל מילה שנמצאת במקום הנכון שווה נקודה. מי שצבר הכי הרבה נקודות בסוף, מכיר את כולם הכי טוב.</p></div>`}
function connecting(){
  return dbState==='none'&&!ROOM&&!DEMO?`<h2>צריך את הקישור מהמנחה</h2><p>אל המשחק נכנסים רק דרך הקישור המלא שהמנחה שולחת בוואטסאפ. כדאי לפתוח שוב את הקישור מההודעה, כמו שהוא.</p>`
  :dbState==='none'?`<h2>אי אפשר להתחבר מהמכשיר הזה</h2><p>המשחק לא מצליח להתחבר למסד הנתונים. כדאי לבדוק את האינטרנט ולרענן את העמוד, ובינתיים אפשר לשחק בטלפון אחד.</p><div class="row"><button id="mLocal">לשחק בטלפון אחד</button><button class="ghost" id="back">חזרה</button></div>`
  :`<h2>מתחברים למשחק</h2><p class="muted">${dbState==='slow'?'זה לוקח יותר מהרגיל. ממשיכים לנסות, ואפשר גם לשחק בטלפון אחד.':'עוד רגע…'}</p><div class="row"><button class="ghost" id="back">חזרה</button></div>`;
}
function lobby(){
  const on=seatIds().filter(isOn),local=U.mode==='local',t=U.times||TIMES;
  return `<h1>${local?'מי משחק היום?':U.watch?'לוח המנחה: מחכים לכולם':U.me&&isOn(U.me)?'מחכים לכולם':'מי אני?'}</h1>
  <p class="sit">${local?'נוגעים בכל שם ובוחרים לו קריקטורה.':U.me&&isOn(U.me)?(H()?'כל מי שנכנס מופיע כאן. כשכולם מוכנים, מתחילים.':'כל מי שנכנס מופיע כאן.'):'נוגעים בשם שלך ובוחרים את הקריקטורה שלך.'}</p>
  <div class="seats">${seatIds().map(p=>`<button data-seat="${p}" class="${isOn(p)?'':'off'} ${!local&&U.me===p?'me':''}">${av(p)}${nm(p)}<small>${!isOn(p)?(local?gx(p,'לא משחק היום','לא משחקת היום'):'עוד לא כאן'):!has(p)?'לבחור קריקטורה':!local&&U.me===p?'זה המכשיר שלי':'כאן'}</small></button>`).join('')}</div>
  ${H()&&seatIds().length<8?'<button class="ghost" id="addSeat">להוסיף משתתף</button>':''}
  ${H()?`<div class="card"><h3>כמה זמן נותנים לכל שלב</h3><div class="set" style="margin-top:10px">${[['rank','דירוג בסוד'],['guess','ניחוש ודיון']].map(([k,l])=>`<label>${l}<select id="t-${k}" data-time="${k}">${[1,2,3,4,5,7,10].map(m=>`<option value="${m}" ${t[k]===m?'selected':''}>${m===1?'דקה':m===2?'2 דקות':m+' דקות'}</option>`).join('')}</select></label>`).join('')}</div></div>`:''}
  ${H()?`<button class="big" id="start" ${on.length<2?'disabled':''}>${on.length<2?'צריך לפחות שני משתתפים':`מתחילים, ${on.length} משתתפים`}</button>`:U.me&&isOn(U.me)?'<p class="sit">המנחה תתחיל את המשחק כשכולם יהיו כאן.</p>':''}
  ${local||!(U.watch||HOSTLINK)?'':`<div class="row"><button class="${U.watch?'':'ghost'}" id="watch">${U.watch?'המכשיר הזה הוא לוח המנחה ✓ (לבטל)':'המכשיר שלי הוא לוח המנחה, בלי לשחק'}</button></div>`}
  ${local||!H()?'':hint('agent.png','<b>איך כולם נכנסים?</b> שולחים לכולם את הקישור בוואטסאפ, וכל אחד פותח אותו בטלפון שלו. לא צריך הרשמה.')}`;
}
const PH={roll:'התור של',rank:'הדירוג בסוד של',discuss:'מה סומן אצל',guess:'הניחוש על',check:'',talk:'רגע האמת של'};
function play(g){
  const a=g.active,m=me(),mine=m===a,i=g.issue&&iss(g.issue),f=U.fresh;
  const stage=`<div class="stagecol">${bubble(a,f)}</div>`;
  const join=U.mode==='online'&&!U.watch&&!(U.me&&g.order.includes(U.me))?`<div class="note">המשחק כבר רץ. <button class="ghost" id="join">להצטרף</button></div>`:'';
  let b='';
  if(U.rolling)b=`<h2>הקלפים של ${nm(a)} נפתחים…</h2>${i?issue(i,1):''}`;
  else if(g.phase==='roll'){
    b=`<p class="muted">סבב ${g.hist.length+1}${g.bonus?', בונוס':` מתוך ${g.order.length}`}</p><h2>${mine&&U.mode==='online'?`${nm(a)}, הגיע התור שלך!`:`המערכת בחרה: ${nm(a)}!`}</h2>${draw(g)}
    ${mine||U.watch?`<button class="big" id="roll">${mine&&U.mode==='online'?'לפתוח את הקלפים שלי':'לפתוח את הקלפים של '+nm(a)}</button>`:`<p class="sit">עוד רגע ${nm(a)} ${gx(a,'פותח','פותחת')} את הקלפים, והם ייפתחו כאן אצל כולם.</p>`}${board()}`;
  }else if(g.phase==='rank'){
    const canRe=false;
    if(mine&&(U.mode==='online'||U.cover===cov()))b=ranker(i,`${nm(a)}, מה הסדר שלך?`,'אף אחד לא רואה. כדאי לדרג כמו במציאות, לא כמו שנשמע טוב.',canRe);
    else b=`<h2>${PH.rank} ${nm(a)}</h2>${timer()}${issue(i,1)}
      ${U.mode==='local'?`<button class="big" id="uncover">${nm(a)}, לדרג בסוד</button><p class="muted">מעבירים את הטלפון אל ${nm(a)}, וכל השאר לא מציצים.</p>${canRe?'<button class="ghost" id="reroll">לגלגל שוב (פעם אחת במשחק)</button>':''}`
      :hint('puzzled.jpg',`<b>עוד לא מדברים.</b> ${nm(a)} באמצע דירוג. בינתיים כדאי לחשוב לבד מה יהיה שם במקום הראשון.`,'fit')}`;
  }else if(g.phase==='discuss'){
    const can=H();
    b=`<h2>הדירוג ננעל. עכשיו דנים</h2>${timer()}
      ${hint('laptop.png',mine&&U.mode==='online'?'<b>שומרים על פוקר פייס.</b> הקבוצה מנסה להבין מה סימנת. לא מאשרים ולא מכחישים.':`<b>מה לדעתכם סומן במקום הראשון, ומה באחרון?</b> מתווכחים בקול, לפי קו החשיבה של ${nm(a)}.`)}
      ${issue(i,1)}
      ${can?`<button class="big ${timeUp()?'pulse':''}" id="toGuess">סיימנו לדון, מנחשים</button><div class="row"><button class="ghost" id="more">עוד דקה</button></div>`:`<p class="muted">כשהדיון נגמר, עוברים לניחוש מהטלפון של ${nm(a)}.</p>`}`;
  }else if(g.phase==='guess'){
    const miss=missing();
    const turnIn=m&&miss.includes(m);
    if(U.mode==='local'&&m&&U.cover!==cov(m))b=m?`<div class="cover">${av(m)}<h2>${nm(m)}</h2><p class="sit">מעבירים את הטלפון. מנחשים את הדירוג של ${nm(a)}, בלי להראות לאחרים.</p><button class="big" id="uncover">זה אני, אפשר להתחיל</button></div>`:'';
    else if(turnIn)b=ranker(i,U.mode==='local'?`${nm(m)}, מה הדירוג של ${nm(a)}?`:`מה הדירוג של ${nm(a)}?`,`לא מה הכי חשוב לך. מה הכי חשוב ל${nm(a)}. מדברים בקול ומחליטים, ואז לוחצים "בדוק?".`,false,false);
    else b=`<h2>${m&&!mine?'הניחוש שלך נקלט':mine?'הקבוצה מנחשת אותך':'הקבוצה מנחשת'}</h2>${timer()}${hint('builders.png',`<b>${miss.length?`מחכים לעוד ${miss.length}`:'כולם לחצו על בדוק'}.</b> ${miss.length?'מדברים בקול ומחליטים ביחד. כל אחד לוחץ "בדוק?" בטלפון שלו.':(mine||U.mode==='local'?'הגיע הרגע לחשוף!':U.watch?`אפשר לבקש מ${nm(a)} ללחוץ "חשיפה!".`:`עכשיו ${nm(a)} ${gx(a,'לוחץ','לוחצת')} על חשיפה.`)}`)}
      <div class="who">${guessers().map(p=>`<span class="${rk(p)?'':'wait'}">${av(p)}${nm(p)}<br>${rk(p)?gx(p,'✓ ננעל','✓ ננעלה'):gx(p,'חושב…','חושבת…')}</span>`).join('')}</div>${issue(i,1)}
      ${!miss.length&&(mine||U.mode==='local')?'<button class="big pulse" id="revealBtn">חשיפה!</button>':''}${miss.length&&miss.length<guessers().length&&H()?`<button class="ghost" id="closeGuess" style="width:100%">לחשוף בלי מי שחסר</button>`:''}`;
  }else if(g.phase==='check'){
    const r=roundRes(g.hist[g.hist.length-1]);
    if(!r)b='<h2>בודקים התאמות…</h2>';
    else if(U.checking)return join+celebrate(r);
    else return join+(HB()?`<button class="big" id="toTalk">לרגע האמת</button>${htable(r,i)}`:'')+result(g,i,r)+(HB()?panel(g):'');
  }else if(g.phase==='talk')b=talk(g,i,mine);
  return `${join}<div class="play ${g.phase==='roll'||U.rolling?'':'small'}">${stage}<div>${b}</div></div>${U.watch&&U.mode==='online'?panel(g):''}`;
}
const cov=p=>[D.game.gid,D.game.round,D.game.phase,p||D.game.active].join();
function issue(i,opts){return `<div class="card issue"><span class="num">חמישה קלפים</span><h2>${esc(i.t)}</h2><p class="sit">${esc(i.s)}</p>
  ${opts?`<div class="scale"><span>${esc(i.a)}</span><span>${esc(i.b)}</span></div><ul class="opts cards">${i.o.map(o=>`<li>${esc(o)}</li>`).join('')}</ul>`:''}</div>`}
function ranker(i,h,sub,canRe,dbl){
  const k=cov(me())+D.game.issue;if(U.pickKey!==k){U.pickKey=k;U.pick=[];U.dbl=false;U.ord=shuffle(i.o.map((_,x)=>x))}
  const pk=U.pick;
  return `<h2>${h}</h2><p class="muted">${sub}</p>${timer()}${issue(i,0)}
  <p>נוגעים לפי הסדר, מהמקום הראשון עד האחרון. נגיעה נוספת מוציאה.</p>
  <div class="scale"><span>${esc(i.a)}</span><span>${esc(i.b)}</span></div>
  <div class="rank">${U.ord.map(o=>{const r=pk.indexOf(o);return `<button id="o${o}" data-opt="${o}" class="${r>-1?'on':''}"><i>${r>-1?r+1:''}</i><span>${esc(i.o[o])}</span></button>`}).join('')}</div>
  ${dbl?`<label class="dbl"><input type="checkbox" id="dblChk" ${U.dbl?'checked':''}><span><b>בטוח בעצמי:</b> מכפיל את הנקודות שלי בסבב הזה. פעם אחת במשחק.</span></label>`:''}
  <button class="big" id="lock" ${pk.length<i.o.length?'disabled':''}>${pk.length<i.o.length?`דורגו ${pk.length} מתוך ${i.o.length}`:(me()===D.game.active?'לנעול את הדירוג':'בדוק?')}</button>
  ${pk.length||canRe?`<div class="row">${pk.length?'<button class="ghost" id="clear">להתחיל מחדש</button>':''}${canRe?'<button class="ghost" id="reroll">לגלגל שוב (פעם אחת במשחק)</button>':''}</div>`:''}`;
}
function reveal(i,r,n){
  return `<div class="rv">${r.sec.map((_,x)=>r.sec.length-1-x).map((pos,k)=>{
    if(k>=n)return `<div><b>${pos+1}</b><span class="muted">…</span></div>`;
    const hit=r.list.filter(x=>x.o[pos]===r.sec[pos]);
    return `<div class="${U.checking&&k===n-1?'new':''}"><b>${pos+1}</b><div>${esc(i.o[r.sec[pos]])}<div class="chips">${hit.length?hit.map(x=>av(x.p)).join('')+'<span>בול</span>':'אף אחד לא שם את זה כאן'}</div></div></div>`}).join('')}</div>`;
}
const andList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' ו'+a[a.length-1];
function panel(g){
  const i=g.issue?iss(g.issue):null,ph={roll:'בחירת שחקן',rank:'דירוג בסוד',discuss:'דיון',guess:'ניחוש ודיון',check:'חשיפה',talk:'רגע האמת'}[g.phase]||'';
  const t={};totals().forEach(x=>t[x.p]=x);
  const words=o=>i&&o?o.map((k,n)=>`${n+1}. ${esc(i.o[k])}`).join(' · '):'';
  const late=['guess','check','talk'].includes(g.phase);
  const rows=g.order.map(p=>{const isA=p===g.active,r=g.phase==='roll'?null:rk(p);
    const st=isA?(g.phase==='roll'?gx(p,'נבחר','נבחרה'):r?gx(p,'דירג ✓','דירגה ✓'):gx(p,'מדרג…','מדרגת…')):late?(r?gx(p,'בדק ✓','בדקה ✓'):gx(p,'חושב…','חושבת…')):gx(p,'מחכה','מחכה');
    const show=r&&(!isA||U.peek);
    return `<tr><td>${av(p)} ${nm(p)}${isA?' <span class="tag">בתור</span>':''}</td><td>${st}</td><td>${show?words(r.o):isA&&r?'<span class="muted">מוסתר</span>':''}</td><td><b>${t[p]?t[p].pts:0}</b></td></tr>`}).join('');
  const hist=allRes().map(r=>`<li>${nm(r.active)}: החדר קרא נכון ${r.known}%${r.win.length&&r.win[0].base?`, הכי קרוב: ${andList(r.win.map(x=>nm(x.p)))}`:''}</li>`).join('');
  return `<div class="card panel"><div class="top"><h2>לוח המנחה</h2><span class="tag">סבב ${g.hist.length+(['check','talk'].includes(g.phase)?0:1)} מתוך ${g.order.length} · ${ph}</span></div>
  <p class="muted">רק המכשיר שלך רואה את הלוח הזה. הדירוגים של המנחשים מופיעים ברגע שהם לוחצים "בדוק?".</p>${g.phase==='guess'&&guessers().length&&!missing().length?`<div class="note"><b>כולם לחצו "בדוק?".</b> אפשר לבקש מ${nm(g.active)} ללחוץ "חשיפה!".</div>`:''}
  ${i&&g.phase!=='roll'?`<p><b>${esc(i.t)}:</b> ${i.o.map(esc).join(' · ')}</p>`:''}
  <div class="scroll"><table><thead><tr><th>מנהל</th><th>מצב</th><th>הדירוג בסבב</th><th>נק׳</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="row"><button class="ghost" id="peek">${U.peek?'להסתיר את הדירוג של מי שבתור':'להציג את הדירוג של מי שבתור'}</button><button class="ghost" data-ask="skip">לדלג על התור</button></div>
  ${hist?`<h3 style="margin-top:14px">מה היה עד עכשיו</h3><ul class="hist">${hist}</ul>`:''}</div>`;
}
function celebrate(r){
  const cols=['#009c4e','#3fae48','#66b246','#9ac23b','#ffd84a','#ffffff'];
  const fw=[[16,24],[82,20],[50,10],[26,66],[74,62],[50,84]].map(([x,y],b)=>`<div class="fw" style="left:${x}%;top:${y}%">${Array.from({length:14},(_,k)=>`<i style="--a:${Math.round(k*360/14)}deg;background:${cols[(k+b)%cols.length]};animation-delay:${(b*.38).toFixed(2)}s"></i>`).join('')}</div>`).join('');
  return `<div class="party" role="status">${fw}<div class="party-in"><div class="party-av giggle">${big(r.active)}</div><h1>אז מי מכיר אותי הכי טוב? 😉</h1><p class="sit">${nm(r.active)} ${gx(r.active,'חושף','חושפת')} את הדירוג…</p></div></div>`;
}
function compare(r,i){
  const m=me(),mine=U.mode==='online'&&m&&m!==r.active&&r.list.find(x=>x.p===m);
  const cell=(x,pos)=>{const ok=x.o[pos]===r.sec[pos];return `<span class="${ok?'yes':'no'}">${ok?'✓':'✗'} ${esc(i.o[x.o[pos]])}</span>`};
  if(mine)return `<div class="card"><h3>הקלפים שלך מול ${nm(r.active)}</h3><table class="cmp"><thead><tr><th>מקום</th><th>${nm(r.active)}</th><th>שלך</th></tr></thead><tbody>${r.sec.map((o,pos)=>`<tr><td>${pos+1}</td><td><b>${esc(i.o[o])}</b></td><td>${cell(mine,pos)}</td></tr>`).join('')}</tbody></table><p class="muted">${mine.base} מתוך ${r.sec.length} במקום הנכון, ${mine.pts} נק׳ בסבב.</p></div>`;
  return `<div class="card"><h3>הקלפים של כולם מול ${nm(r.active)}</h3><p><b>${nm(r.active)}:</b> ${r.sec.map((o,pos)=>`${pos+1}. ${esc(i.o[o])}`).join(' · ')}</p>
  <div class="cmpl">${r.list.map(x=>`<div>${av(x.p)}<div><b>${nm(x.p)}</b> <span class="muted">${x.pts} נק׳</span><div class="chips2">${r.sec.map((_,pos)=>cell(x,pos)).join('')}</div></div></div>`).join('')}</div></div>`;
}
const HB=()=>U.watch&&U.mode==='online';
function htable(r,i){
  const hit=pos=>r.list.filter(x=>x.o[pos]===r.sec[pos]).length;
  return `<div class="card htab"><div class="hg" style="--n:${r.sec.length}"><div></div>${r.sec.map((_,pos)=>`<div class="hh">מקום ${pos+1}</div>`).join('')}
  <div class="hn"><b>${nm(r.active)}</b></div>${r.sec.map(o=>`<div class="ha">${esc(i.o[o])}</div>`).join('')}
  <div class="hl"></div>
  ${r.list.map(x=>`<div class="hn">${nm(x.p)}<small>${x.pts} נק׳</small></div>${r.sec.map((_,pos)=>{const ok=x.o[pos]===r.sec[pos];return `<div class="${ok?'hy':'hx'}">${esc(i.o[x.o[pos]])}</div>`}).join('')}`).join('')}
  <div class="hn hc">פגעו במקום</div>${r.sec.map((_,pos)=>`<div class="hc">${hit(pos)}/${r.list.length}</div>`).join('')}</div>
  <p class="muted hk"><span class="hy">&nbsp;</span> במקום הנכון &nbsp; <span class="hx">&nbsp;</span> לא במקום</p></div>`;
}
function result(g,i,r){
  const w=r.win,top=w[0],zero=!top||top.base===0;
  const conf=U.fresh2&&!zero?Array.from({length:26},(_,k)=>`<i class="conf" style="right:${(k*37)%100}%;background:${['#fff','#ffd84a','#15201a','#d8f08a'][k%4]};animation-delay:${(k%9)*.12}s"></i>`).join(''):'';
  return `<div class="home" style="align-items:start"><div>
  <div class="win">${conf}<div class="duo">${zero?big(r.active):w.slice(0,2).map(x=>big(x.p)).join('')}</div>
  <div class="in">${zero?`<h2>אף אחד לא קרא את ${nm(r.active)}</h2><p class="sit">עכשיו כולם יודעים משהו חדש.</p>`
   :`<p class="muted" style="margin:0">ההתאמה הכי טובה</p><h1>${andList(w.map(x=>nm(x.p)))}</h1><p class="sit">${top.base===r.sec.length?'דירוג מושלם!':`${top.base} מתוך ${r.sec.length} במקום הנכון`}</p>`}</div></div>
  ${compare(r,i)}
  <div class="card"><h3>כמה כל אחד הכיר את ${nm(r.active)}</h3><div class="match">${r.list.map(x=>`<div>${av(x.p)}<div>${nm(x.p)} ${x.dbl?'<span class="tag">כפול</span>':''}<div class="bar"><i style="width:${x.pct}%"></i></div></div><strong>${x.pts} נק׳</strong></div>`).join('')}</div>
  <p class="muted">כל מילה במקום הנכון שווה נקודה. הקבוצה קראה את ${nm(r.active)} ב־${r.known}%.</p></div>
  </div><div><div class="top">${av(r.active)}<h2 style="flex:1">הטופ 5 של ${nm(r.active)}</h2></div><p class="muted">${esc(i.t)}: ${esc(i.a)}</p>${reveal(i,r,5)}
  ${HB()?'':H()?'<button class="big" id="toTalk">לרגע האמת</button>':'<p class="muted">המנחה תעביר לרגע האמת.</p>'}</div></div>`;
}
function talk(g,i,mine){
  const r=roundRes(g.hist[g.hist.length-1]);if(!r)return '';
  const far=r.list[r.list.length-1],last=g.bonus||g.order.every(p=>p===g.active||g.hist.some(h=>h.active===p)),host=U.mode==='online'&&!!D.seats.host,edit=U.mode==='local'||U.watch;
  const S=`<div class="card"><ol class="steps">
  <li><span><b>${nm(r.active)}, משפט אחד:</b> ${gx(r.active,'למה בחרת','למה בחרת')} דווקא "${esc(i.o[r.sec[0]])}" במקום הראשון? ומשפט שני: למה "${esc(i.o[r.sec[r.sec.length-1]])}" במקום האחרון?</span></li>
  <li><span>${far?`הניחוש של <b>${nm(far.p)}</b> היה הכי רחוק, ולכן משם מגיעה שאלה אחת אל ${nm(r.active)}.`:''}</span></li>
  <li><span><b>שאלה לכל השולחן:</b> ${esc(i.d)}</span></li></ol>
  <p class="muted">אם מישהו מתגונן: "זה מה שהדירוג שלך אמר. זה לא פסק דין, זו מראה."</p></div>`,RU=`  <div class="card rules">${hint('sign.png','<h3>תובנות והרגלים לאימוץ</h3><p class="muted">כל שורה עוברת רק אם אפשר לומר אותה בישיבת הנהלה בלי להסביר.</p>')}
  ${edit?`<p>${i.r.length?'בוחרים עד שניים, או רושמים עד 3 תובנות והרגלים משלכם.':'רושמים עד 3 תובנות או הרגלים חדשים לאימוץ.'}</p>${i.r.map((t,k)=>`<label><input type="checkbox" id="r${k}" data-rule="${k}" ${U.sel.includes(k)?'checked':''}><span>${esc(t)}</span></label>`).join('')}<div class="own3">${[0,1,2].map(k=>`<label class="ownl"><span class="on">${k+1}</span><textarea id="own${k}" rows="2" maxlength="600" placeholder="תובנה או הרגל חדש לאימוץ" aria-label="שורה ${k+1}: תובנה או הרגל חדש לאימוץ"></textarea></label>`).join('')}</div>`
   :`<ul class="opts">${i.r.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p class="muted">${host?'מחליטים ביחד. המנחה רושמת את התובנות ומאשרת לעבור לשחקן הבא.':'כדי לעבור לשחקן הבא, המנחה צריכה לפתוח את לוח המנחה בטלפון שלה.'}</p>`}</div>`,BT=`${edit?`<button class="big" id="saveRule">${last?'לסיכום המשחק':U.watch?'לאשר ולעבור לשחקן הבא':'לשמור ולעבור לתור הבא'}</button>`:''}`;
  return HB()?`<h2>רגע האמת</h2>${RU}${BT}${htable(r,i)}${S}`:`<h2>רגע האמת</h2>${S}${RU}${BT}`;
}
function board(){
  const t=totals().sort((a,b)=>b.pts-a.pts);if(!t.some(x=>x.pts))return '';
  const max=Math.max(1,...t.map(x=>x.pts));
  return `<div class="card"><h3>הניקוד עד עכשיו</h3><div class="match">${t.map(x=>`<div>${av(x.p)}<div>${nm(x.p)}<div class="bar"><i style="width:${x.pts/max*100}%"></i></div></div><strong>${x.pts}</strong></div>`).join('')}</div></div>`;
}
function end(){
  const g=D.game,t=totals(),by=k=>{const m=Math.max(...t.map(x=>x[k]??-1));return m<=0&&k!=='known'?[]:t.filter(x=>(x[k]??-1)===m)};
  const kn=t.filter(x=>x.known!=null).sort((a,b)=>b.known-a.known);
  const aw=[];const add=(l,xs,s)=>xs.length&&aw.push([l,xs,s]);
  const p=by('pts');add('המקום הראשון',p,p[0]&&p[0].pts+' נקודות');
  const w=by('wins');add(w.length>1?'מכירים הכי טוב את כולם':w[0]?gx(w[0].p,'מכיר הכי טוב את כולם','מכירה הכי טוב את כולם'):'',w,w[0]&&`ההתאמה הכי טובה ב־${w[0].wins===1?'סבב אחד':w[0].wins+' סבבים'}`);
  if(kn.length>1&&kn[0].known>kn[kn.length-1].known){add('הספר הפתוח',[kn[0]],`הקבוצה קראה נכון ${kn[0].known}%`);const z=kn[kn.length-1];add('ההפתעה של היום',[z],`הקבוצה קראה נכון ${z.known}%. שווה להכיר יותר.`)}
  const left=0,rules=g.rules||[];
  return `<h1>מי הכי מכיר את מי</h1><div class="awards">${aw.map(([l,xs,s])=>`<div class="card"><span class="tag">${l}</span><div>${xs.slice(0,3).map(x=>av(x.p)).join('')}</div><strong>${andList(xs.map(x=>nm(x.p)))}</strong><span class="muted">${s}</span></div>`).join('')}</div>
  ${board()}<div class="card"><h3>תובנות והרגלים לאימוץ</h3>${rules.length?`<ul class="opts">${rules.map(r=>`<li><b class="rt">${esc(r.t)}</b><br><span class="muted">${esc(iss(r.id).t)}</span></li>`).join('')}</ul><p class="muted">בישיבת ההנהלה הבאה בוחרים שניים ומתחילים מהם.</p><button class="ghost" id="copy">להעתיק את הרשימה</button> <span class="muted" id="copied" role="status"></span>`:'<p class="muted">לא נרשמו תובנות הפעם.</p>'}</div>
  ${left&&H()?`<div class="card"><h3>סבב בונוס</h3><p class="muted">נשארו ${left} חפיסות בקובייה. מי עולה?</p><div class="who">${g.order.map(p=>`<button class="ghost" data-bonus="${p}">${nm(p)}</button>`).join('')}</div></div>`:''}
  ${H()?'<button class="big" id="newGame">משחק חדש</button>':''}`;
}

/* ---------- moves ---------- */
const mins=k=>(D.game.times||TIMES)[k]*60000;
function newGame(){
  const gid=Date.now().toString(36);Object.keys(D.ranks).forEach(k=>write('del','ranks/'+k));
  const order=seatIds().filter(isOn);
  if(U.mode==='local')order.forEach(p=>{if(!D.seats[p])write('set','seats/'+p,{...seat(p),on:true})});
  write('set','game/main',{gid,deal:mkDeal(order),phase:'roll',order,active:order[Math.floor(Math.random()*order.length)],round:1,rollN:0,issue:null,ends:0,at:Date.now(),used:[],rr:{},hist:[],rules:[],bonus:false,times:{...TIMES,...U.times}});
}
function roll(){
  const g=D.game;
  patch({phase:'rank',issue:g.active,rollN:g.rollN+1,ends:Date.now()+2200+mins('rank')});
}
function lock(){
  const g=D.game,m=me();if(!m||U.pick.length<iss(g.issue).o.length)return;
  const doc={pid:m,o:U.pick.slice(),dbl:!!U.dbl&&m!==g.active};
  U.pick=[];U.pickKey='';U.dbl=false;
  write('set',`ranks/${g.gid}-${g.round}-${m}`,doc);
  if(m===g.active)patch({phase:'guess',used:[...g.used,g.issue],ends:Date.now()+mins('guess')});
}
function toCheck(){const g=D.game;if(g.phase==='guess'&&!g.hist.some(h=>h.round===g.round))patch({phase:'check',at:Date.now(),ends:0,hist:[...g.hist,{round:g.round,issue:g.issue,active:g.active}]})}
function nextTurn(skip){
  const g=D.game,done=[...g.hist.map(h=>h.active),g.active],left=g.order.filter(p=>!done.includes(p)),nx=left[Math.floor(Math.random()*left.length)];
  const over=g.bonus||!left.length;
  const rules=[...g.rules];if(!skip){const i=iss(g.issue);U.sel.forEach(k=>rules.push({id:i.id,t:i.r[k]}));U.own.forEach(o=>{o=(o||'').trim();if(o)rules.push({id:i.id,t:o})})}
  patch(over?{phase:'end',rules,bonus:false,ends:0}:{phase:'roll',rules,active:nx,round:g.round+1,issue:null,ends:0});
}
/* once everyone locked, one device moves the game on; the others only step in if it did not */
let drv=null;
function drive(){return;
  const g=D.game;
  if(U.mode==='online'&&(dbState!=='ok'||U.watch||!U.me||!g?.order?.includes(U.me)))return;
  if(!g||g.phase!=='guess'||missing().length||!guessers().length){clearTimeout(drv);drv=null;return}
  if(drv)return;
  const r=g.round,wait=U.mode==='local'||U.me===g.active?300:2500+1500*g.order.indexOf(U.me);
  drv=setTimeout(()=>{drv=null;if(D.game?.phase==='guess'&&D.game.round===r&&!missing().length)toCheck()},wait);
}
let lastRoll=null,wasUp=false;
function tick(){
  const g=D.game;
  if(U.mode&&g){
    const rk=g.gid+g.rollN;
    if(lastRoll!==null&&rk!==lastRoll&&g.phase==='rank'&&!U.rolling){lastRoll=rk;U.rolling=true;setTimeout(()=>{U.rolling=false;U.fresh=true;render()},matchMedia('(prefers-reduced-motion:reduce)').matches?300:2100);return render()}
    lastRoll=rk;
    if(U.checking&&g.phase==='check'){
      const dt=Date.now()-U.t0,n=Math.min(5,Math.floor(dt/CHECK_ROW));
      if(dt>CHECK_MS){U.checking=false;U.fresh2=true;setTimeout(()=>{U.fresh2=false},3500);scrollTo({top:0});return render()}
      if(n!==U.row){U.row=n;return render()}
    }
    const up=!!timeUp();if(up!==wasUp){wasUp=up;return render()}
    document.querySelectorAll('.timer').forEach(t=>{const l=Math.max(0,g.ends-Date.now()),s=Math.ceil(l/1000);t.classList.toggle('over',l<=0);t.querySelector('b').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');t.querySelector('i').style.width=Math.min(100,l/ +t.dataset.tot*100)+'%'});
    drive();
  }
}
setInterval(()=>{if(U.mode)tick();if(!DEMO&&U.watch&&U.mode==='online'&&dbState==='ok'&&!D.seats.host&&!hostW){hostW=1;Promise.resolve(write('set','seats/host',{at:Date.now()})).finally(()=>setTimeout(()=>{hostW=0},4000))}},250);

/* ---------- dialogs ---------- */
let ds=null;
function seatDlg(p,reset){
  if(reset)ds={p,c:seat(p).c,n:seat(p).n};
  const local=U.mode==='local',by=c=>seatIds().find(q=>q!==p&&D.seats[q]?.c===c);
  dlg.innerHTML=`<div class="dlg" id="bg"><div role="dialog" aria-modal="true" aria-label="בחירת קריקטורה"><div class="top"><h2>${local?'מי זה?':'זה אני'}</h2><button class="ghost" id="x">סגירה</button></div>
  <label class="muted" for="seatName">השם</label><input type="text" id="seatName" maxlength="24" value="${esc(ds.n)}">
  <div class="pick">${CHARS.map((_,c)=>{const q=by(c);return `<button data-char="${c}" aria-label="קריקטורה ${c+1}${q?', נבחרה: '+nm(q):''}" aria-pressed="${ds.c===c}" ${q&&!local?'disabled':''}>${svg(c)}${q?nm(q):''}</button>`}).join('')}</div>
  <button class="big" id="seatOk" ${ds.c==null&&+p.slice(1)<6?'disabled':''}>${local?'לשמור':'זה אני, נכנסים'}</button>
  ${isOn(p)&&H()?`<div class="row"><button class="ghost" id="seatOff">${local?gx(p,'לא משחק היום','לא משחקת היום'):'להוציא מהמשחק'}</button></div>`:''}</div></div>`;
}
function menu(ask){
  const g=D.game,run=U.mode&&g&&g.phase!=='lobby';
  dlg.innerHTML=`<div class="dlg" id="bg"><div role="dialog" aria-modal="true" aria-label="ניקוד ותפריט"><div class="top"><h2>ניקוד ותפריט</h2><button class="ghost" id="x">סגירה</button></div>
  ${run?board()||'<p class="muted">עוד אין ניקוד. הוא יופיע אחרי הסבב הראשון.</p>':''}
  ${ask?`<div class="card"><p><b>${{skip:'לדלג על התור הזה?',lobby:'לסיים את המשחק ולחזור לרשימת המשתתפים? הניקוד והכללים יימחקו אצל כולם.',wipe:'לאפס הכל? גם הקריקטורות והשמות יימחקו אצל כולם.'}[ask]}</b></p><div class="row"><button id="yes" data-do="${ask}">כן</button><button class="ghost" id="no">ביטול</button></div></div>`
  :!H()?'':`<div class="row">${run&&g.phase!=='end'?'<button class="ghost" data-ask="skip">לדלג על התור הזה</button>':''}${run?'<button class="ghost" data-ask="lobby">חזרה לרשימת המשתתפים</button>':''}
  ${U.mode?'<button class="ghost" data-ask="wipe">איפוס מלא</button><button class="ghost" id="back">להחליף צורת משחק</button>':''}</div>`}
  ${H()?'<button class="ghost" id="demoMenu" style="width:100%;margin-top:10px">הדמיה לבדיקה: לוח מנחה ושישה טלפונים</button>':''}
  ${howto()}</div></div>`;
}
const close=()=>{dlg.innerHTML='';ds=null};

/* ---------- events ---------- */
function setMode(m){U.mode=m;err='';lastRoll=null;lastKey='';if(m==='local')D=L;else{D=N;if(db)subscribe();else if(dbState==='wait')setTimeout(()=>{if(!db&&dbState==='wait'){dbState='slow';render()}},10000)}persist();render()}
app.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;const g=D.game,d=b.dataset;
  if(!H()&&['addSeat','start','toGuess','more','closeGuess','toTalk','newGame','saveRule','peek','demoMenu'].includes(b.id))return;
  if(d.seat)return seatDlg(d.seat,true);
  if(d.ask)return H()?menu(d.ask):undefined;
  if(d.opt!==undefined){const o=+d.opt,at=U.pick.indexOf(o);at>-1?U.pick.splice(at,1):U.pick.length<iss(D.game.issue).o.length&&U.pick.push(o);persist();return render()}
  if(d.bonus&&!H())return;if(d.bonus)return patch({phase:'roll',bonus:true,active:d.bonus,round:g.round+1,issue:null,ends:0});
  ({demoBtn:()=>{window.startDemoShell&&window.startDemoShell(true)},mOnline:()=>setMode('online'),mLocal:()=>setMode('local'),back:()=>setMode(null),
    addSeat:()=>{const p='p'+seatIds().length;seatDlg(p,true)},start:newGame,
    watch:()=>{U.watch=!U.watch;if(U.mode==='online')write(U.watch?'set':'del','seats/host',{at:Date.now()});persist();render()},
    join:()=>{if(U.me&&isOn(U.me))patch({order:[...g.order,U.me]});else joinDlg()},
    roll:()=>{b.disabled=true;roll()},reroll:()=>roll(true),
    uncover:()=>{U.cover=cov(me());persist();render();scrollTo({top:0})},
    clear:()=>{U.pick=[];render()},lock,
    toGuess:()=>patch({phase:'guess',ends:Date.now()+mins('guess')}),
    more:()=>patch({ends:Math.max(Date.now(),g.ends)+60000}),
    closeGuess:toCheck,revealBtn:toCheck,peek:()=>{U.peek=!U.peek;render()},toTalk:()=>patch({phase:'talk'}),saveRule:()=>{b.disabled=true;nextTurn()},
    newGame:()=>write('del','game/main'),
    copy:()=>{const o=$('copied'),t='תובנות והרגלים לאימוץ\n'+g.rules.map((r,k)=>`${k+1}. ${r.t}`).join('\n'),no=()=>o.textContent='ההעתקה לא עבדה. אפשר לצלם את המסך.';try{navigator.clipboard.writeText(t).then(()=>o.textContent='הועתק',no)}catch(x){no()}}
  }[b.id]||(()=>{}))();
});
function joinDlg(){
  dlg.innerHTML=`<div class="dlg" id="bg"><div role="dialog" aria-modal="true" aria-label="הצטרפות"><div class="top"><h2>מי אני?</h2><button class="ghost" id="x">סגירה</button></div><div class="seats">${seatIds().map(p=>`<button data-seat="${p}" class="${isOn(p)?'':'off'}">${av(p)}${nm(p)}</button>`).join('')}</div></div></div>`;
}
app.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.time&&!H())return;
  if(t.dataset.time){U.times={...TIMES,...U.times,[t.dataset.time]:+t.value};persist()}
  if(t.id==='dblChk')U.dbl=t.checked;
  if(t.dataset.rule!==undefined){const k=+t.dataset.rule;if(t.checked){if(U.sel.length>=2){t.checked=false;return}U.sel.push(k)}else U.sel.splice(U.sel.indexOf(k),1)}});
app.addEventListener('input',e=>{if(/^own[0-2]$/.test(e.target.id)){U.own[+e.target.id.slice(3)]=e.target.value;grow(e.target)}});
$('menuBtn').onclick=()=>menu();
dlg.addEventListener('input',e=>{if(e.target.id==='seatName'&&ds)ds.n=e.target.value});
dlg.addEventListener('click',e=>{
  if(e.target.id==='bg')return close();const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(b.id==='x')return close();if(b.id==='no')return menu();
  if(b.id==='demoMenu'){close();return window.startDemoShell&&window.startDemoShell()}
  if(d.seat)return seatDlg(d.seat,true);
  if(d.ask)return H()?menu(d.ask):undefined;
  if(b.id==='back'){close();return setMode(null)}
  if(d.char!==undefined){ds.c=+d.char;return seatDlg(ds.p)}
  if(b.id==='seatOk'){
    const {p,c}=ds,n=ds.n.trim()||seat(p).n,old=seat(p).c,other=c!=null&&seatIds().find(q=>q!==p&&D.seats[q]?.c===c);
    if(other)write('upd','seats/'+other,{c:old??null});
    if(U.mode==='online'){if(U.me&&U.me!==p&&D.seats[U.me])write('upd','seats/'+U.me,{on:false});U.me=p;U.watch=false}
    write('set','seats/'+p,{n,c:c??null,on:true});
    const g=D.game;if(g&&g.phase!=='lobby'&&g.order&&!g.order.includes(p))patch({order:[...g.order,p]});
    persist();close();return render()}
  if(b.id==='seatOff'&&!H())return;
  if(b.id==='seatOff'){const p=ds.p;write('set','seats/'+p,{...seat(p),on:false});if(U.me===p)U.me=null;persist();close();return render()}
  if(d.do){close();
    if(d.do==='skip')nextTurn(true);
    if(d.do==='lobby')write('del','game/main');
    if(d.do==='wipe'){Object.keys(D.ranks).forEach(k=>write('del','ranks/'+k));Object.keys(D.seats).forEach(k=>write('del','seats/'+k));write('del','game/main');U.me=null;persist()}}
});
addEventListener('keydown',e=>{if(e.key==='Escape')close()});

/* ---------- start ---------- */
function start(d){
  if(!DEMO)try{const s=d&&d.v===2?d:JSON.parse(localStorage.getItem(LS));if(s&&s.U){U={...U,...s.U,rolling:false,checking:false,fresh:false,fresh2:false};L=s.L||L}}catch(e){}
  if(!Array.isArray(U.pick))U.pick=[];if(!U.ord)U.pickKey='';
  if(HOSTLINK)U.watch=true;
  const m=U.mode||(DEMO?null:'online');U.mode=null;setMode(m);
}
if(!DEMO)window.claude?.hot?.snapshot?.(()=>({v:2,U,L}));
if(DEMO)start({});else window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});
(DEMO?Promise.resolve(demoDb()):(function(){try{if(!window.firebase||!window.FIREBASE_CONFIG||!FIREBASE_CONFIG.projectId)return Promise.resolve(null);const app=firebase.apps.length?firebase.app():firebase.initializeApp(FIREBASE_CONFIG);const fs=firebase.firestore(app);try{fs.settings({ignoreUndefinedProperties:true,merge:true})}catch(e){}if(!ROOM)return Promise.resolve(null);const P='rooms/'+ROOM+'/';return Promise.resolve({doc:p=>fs.doc(P+p),collection:c=>fs.collection(P+c)})}catch(e){return Promise.reject(e)}})()).then(x=>{db=x;if(!db)dbState='none';if(DEMO)return demoSetup();if(U.mode==='online'){subscribe();render()}},()=>{dbState='none';render()});
}
