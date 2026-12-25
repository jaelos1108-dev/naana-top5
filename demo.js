/* QA demo: index.html#demo shows the facilitator board and six virtual phones, each a frame of this same game.
   The frames share one store kept here, so nothing is saved and nobody else sees it. */
(function(){
const SEATS=[['host','לוח המנחה'],['p0','עודד'],['p1','עמית'],['p2','עמית סגוש'],['p3','אור'],['p4','סיגל'],['p5','שחר']];
const PH={lobby:'מסך המתנה',roll:'בחירת שחקן',rank:'דירוג בסוד',guess:'ניחוש ודיון',check:'חשיפה',talk:'רגע האמת',end:'סיכום'};
let store={},view='host';const frames={};
const MALE=['עודד','עמית'];
const nmOf=p=>(SEATS.find(s=>s[0]===p)||[])[1]||'';
const gx=(p,m,f)=>MALE.includes(nmOf(p))?m:f;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const send=(id,m)=>{try{frames[id].contentWindow.postMessage({demo:1,...m},'*')}catch(x){}};
const tap=(id,sel)=>send(id,{t:'click',sel});
let playing=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function shell(){
  const st=document.createElement('style');st.textContent=`
  .dm{max-width:1280px;margin:0 auto;padding:12px 16px 40px}
  .dm h1{font-size:clamp(28px,6vw,40px)}
  .dm .bar{position:sticky;top:0;z-index:3;background:#fff;padding-top:6px}
  .dm .cap{background:var(--deep);color:#fff;border-radius:14px;padding:12px 16px;font-size:18px;line-height:1.4;margin-bottom:6px}
  .dm .cap b{color:#ffd84a}
  .dm .tabs{display:flex;gap:8px;overflow-x:auto;padding:6px 0 10px}
  .dm .tabs button{flex:none;min-height:44px;padding:8px 14px;background:var(--pale);color:var(--ink);border:2px solid transparent}
  .dm .tabs button.on{border-color:var(--deep);background:#fff}
  .dm .tabs button.act{box-shadow:0 0 0 3px #ffd84a}
  .dm .ctl{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
  .dm .ctl button{flex:1 1 180px}
  .dm .stat{background:var(--pale);border-radius:12px;padding:10px 14px;margin:8px 0;font-size:16px}
  .dm .frames{display:grid;gap:12px}
  .dm .frames>div{display:none;border:3px solid var(--line);border-radius:18px;overflow:hidden;background:#fff}
  .dm .frames>div.on{display:block}
  .dm .frames>div>b{display:block;padding:6px 12px;background:var(--pale);font:400 18px "Secular One",Rubik,sans-serif}
  .dm iframe{display:block;width:100%;height:78vh;border:0}
  .dm.all .frames{grid-template-columns:repeat(auto-fill,minmax(340px,1fr))}
  .dm.all .frames>div{display:block}.dm.all iframe{height:640px}
  .dm details{margin:6px 0}`;
  document.head.appendChild(st);
  const main=document.getElementById('app');
  main.innerHTML=`<div class="dm" id="dm"><h1>הדמיה של המשחק</h1>
  <p class="sit">לוח המנחה ושישה טלפונים וירטואליים, כל אחד במסך משלו. הכל קורה רק בעמוד הזה, לא נשמר ואף אחד אחר לא רואה.</p>
  <details><summary>איך עושים סבב בדיקה</summary><ol class="steps">
  <li><span>בלשונית <b>לוח המנחה</b> לוחצים "מתחילים", ואז "לפתוח את הקלפים".</span></li>
  <li><span>עוברים ללשונית של מי שנבחר (מסומנת בצהוב), מדרגים את חמשת הקלפים ונועלים.</span></li>
  <li><span>בכל לשונית של מנהל אחר מסדרים ולוחצים "בדוק?". אפשר גם ללחוץ "כולם מדרגים אקראית".</span></li>
  <li><span>כשכולם לחצו, לוחצים "חשיפה!" בלשונית של מי שבתור, או בכפתור כאן למטה.</span></li>
  <li><span>אחרי רגע האמת, רק בלוח המנחה מופיע "לאשר ולעבור לשחקן הבא".</span></li></ol></details>
  <div class="stat" id="stat" role="status">מחכים שהמסכים ייטענו…</div>
  <button class="big" id="dPlay">▶ סרטון הדגמה: סבב שלם שמתנגן לבד</button>
  <div class="ctl"><button id="dAuto">כולם מדרגים אקראית</button><button class="ghost" id="dReveal">חשיפה בשם מי שבתור</button><button class="ghost" id="dAll">להציג את כל המסכים ביחד</button><button class="ghost" id="dReset">להתחיל את ההדמיה מחדש</button></div>
  <div class="bar"><div class="cap" id="cap" role="status" hidden></div><div class="tabs" id="tabs">${SEATS.map(([id,n])=>`<button data-v="${id}">${esc(n)}</button>`).join('')}</div></div>
  <div class="frames" id="frames">${SEATS.map(([id,n])=>`<div data-f="${id}"><b>${esc(n)}</b><iframe title="${esc(n)}" src="index.html${esc(location.search)}#demo-${id}"></iframe></div>`).join('')}</div>
  <p class="muted"><a href="#" id="dBack">חזרה למשחק</a></p></div>`;
  document.querySelectorAll('[data-f]').forEach(d=>frames[d.dataset.f]=d.querySelector('iframe'));
  const mb=document.getElementById('menuBtn');if(mb)mb.style.display='none';
  document.getElementById('tabs').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.v;paint()}};
  const all=m=>Object.values(frames).forEach(f=>{try{f.contentWindow.postMessage({demo:1,...m},'*')}catch(x){}});
  document.getElementById('dAuto').onclick=()=>{all({t:'auto'});setTimeout(()=>all({t:'auto'}),600)};
  document.getElementById('dReveal').onclick=()=>all({t:'reveal'});
  document.getElementById('dAll').onclick=e=>{const d=document.getElementById('dm');d.classList.toggle('all');e.target.textContent=d.classList.contains('all')?'להציג מסך אחד בכל פעם':'להציג את כל המסכים ביחד'};
  document.getElementById('dPlay').onclick=e=>{if(playing&&e.target.dataset.on){playing++;e.target.dataset.on='';e.target.textContent='▶ סרטון הדגמה: סבב שלם שמתנגן לבד';cap('');return}e.target.dataset.on='1';e.target.textContent='■ לעצור את ההדגמה';play().then(()=>{e.target.dataset.on='';e.target.textContent='▶ לצפות שוב בסרטון ההדגמה'})};
  document.getElementById('dReset').onclick=()=>{playing++;cap('');resetAll()};
  document.getElementById('dBack').onclick=e=>{e.preventDefault();if(location.hash)location.hash='';location.reload()};
  paint();
}
function cap(t){const c=document.getElementById('cap');if(!c)return;c.hidden=!t;c.innerHTML=t}
function show(id){view=id;paint();send(id,{t:'top'});const b=document.querySelector('.dm .bar');if(b)b.scrollIntoView({behavior:'smooth'})}
function resetAll(){store={};Object.values(frames).forEach(f=>{try{f.contentWindow.location.reload()}catch(x){f.src=f.src}});paint()}
async function play(){
  const run=++playing,ok=()=>run===playing,wait=ms=>new Promise(r=>setTimeout(r,ms));
  const g=()=>store['game/main'];
  cap('מכינים את ההדגמה…');resetAll();await wait(3500);if(!ok())return;
  show('host');cap('<b>1.</b> זה לוח המנחה שלך. כשכולם נכנסו לקישור, לוחצים "מתחילים".');await wait(3500);if(!ok())return;
  tap('host','#start');await wait(2000);if(!ok())return;
  const a=g()&&g().active;if(!a){cap('ההדגמה לא הצליחה להתחיל. אפשר ללחוץ שוב על ▶.');return}
  const A=esc(nmOf(a));
  cap(`<b>2.</b> המערכת בוחרת באקראי את מי שבתור. הפעם: <b>${A}</b>.`);await wait(3500);if(!ok())return;
  show(a);cap(`<b>3.</b> בטלפון של ${A} מופיע "${A}, הגיע התור שלך!". ${gx(a,'הוא לוחץ','היא לוחצת')} "לפתוח את הקלפים שלי".`);await wait(3500);if(!ok())return;
  tap(a,'#roll');await wait(3000);if(!ok())return;
  const others=(g().order||[]).filter(p=>p!==a);show(others[0]);
  cap(`<b>4.</b> חמשת הקלפים של ${A} נפתחים אצל כולם, עם שעון של 4 דקות. כך זה נראה אצל ${esc(nmOf(others[0]))}: ${A} ${gx(a,'מדרג','מדרגת')} עכשיו בסוד.`);await wait(5000);if(!ok())return;
  show(a);cap(`<b>5.</b> ובטלפון של ${A}: לוחצים על הקלפים לפי הסדר. הקלף הראשון שלוחצים עליו הוא הכי חשוב ומקבל 1, והאחרון הכי פחות חשוב ומקבל 5.`);await wait(5500);if(!ok())return;
  const dl=(g().deal||{})[a]||[],W=dl.map(k=>typeof WORDS!=='undefined'?WORDS[k%WORDS.length]:'');
  let k=0;for(const o of shuffle([0,1,2,3,4])){if(!ok())return;k++;tap(a,`[data-opt="${o}"]`);const w=W[o]?esc(W[o]):'';
    cap(`<b>5.</b> ${A} ${gx(a,'לוחץ','לוחצת')} על <b>${w||'קלף'}</b>, והקלף מקבל את המקום ה-<b>${k}</b>${k===1?', הכי חשוב':k===5?', הכי פחות חשוב':''}.`);await wait(2400)}
  if(!ok())return;cap(`<b>6.</b> אם מתבלבלים, יש "להתחיל מחדש". כשהסדר מתאים, ${A} ${gx(a,'לוחץ','לוחצת')} "לנעול את הדירוג", ואף אחד לא רואה אותו עד החשיפה.`);await wait(4500);if(!ok())return;
  tap(a,'#lock');await wait(2500);if(!ok())return;
  const gs=(g().order||[]).filter(p=>p!==a),b=gs[0],B=esc(nmOf(b));
  show(b);cap(`<b>7.</b> עכשיו כולם מדברים בקול ומנחשים מה ${A} ${gx(a,'דירג','דירגה')}. כל אחד מסדר בטלפון שלו. הנה ${B}:`);await wait(2500);if(!ok())return;
  for(const o of shuffle([0,1,2,3,4])){await wait(1000);if(!ok())return;tap(b,`[data-opt="${o}"]`)}
  await wait(1200);if(!ok())return;cap(`<b>8.</b> ${B} ${gx(b,'מסיים','מסיימת')} ו${gx(b,'לוחץ','לוחצת')} "בדוק?". הניחוש נקלט, ועוד לא רואים אם הוא נכון.`);tap(b,'#lock');await wait(3500);if(!ok())return;
  Object.keys(frames).forEach(id=>send(id,{t:'auto'}));
  show('host');cap(`<b>9.</b> בלוח שלך רואים בזמן אמת מי לחץ "בדוק?" ומה כל אחד דירג. כשכולם לחצו, את מבקשת מ${A} ללחוץ "חשיפה!".`);await wait(6500);if(!ok())return;
  show(a);cap(`<b>10.</b> ${A} ${gx(a,'לוחץ','לוחצת')} "חשיפה!".`);await wait(2200);if(!ok())return;
  tap(a,'#revealBtn');await wait(900);cap('<b>11.</b> זיקוקים בצבעים של נענע: "אז מי מכיר אותי הכי טוב? 😉"');await wait(5500);if(!ok())return;
  show(b);cap(`<b>12.</b> כל אחד רואה בטלפון שלו את הקלפים שלו מול הדירוג של ${A}, ומי היה הכי קרוב.`);await wait(7000);if(!ok())return;
  tap('host','#toTalk');await wait(800);show('host');
  cap(`<b>13.</b> את מעבירה מהלוח שלך לרגע האמת: ${A} ${gx(a,'מסביר','מסבירה')} למה בחר${gx(a,'','ה')} את המקום הראשון ואת האחרון, והשולחן רושם תובנות והרגלים לאימוץ. רק בלוח שלך מופיע "לאשר ולעבור לשחקן הבא".`);await wait(8000);if(!ok())return;
  tap('host','#saveRule');await wait(2200);if(!ok())return;
  const n=g()&&g().active;cap(`<b>14.</b> המערכת בוחרת את הבא בתור${n?`, הפעם ${esc(nmOf(n))}`:''}, וכך עד שכל השישה שיחקו. בסוף יש פרסים ורשימת התובנות. זה סוף ההדגמה.`);
}
function paint(){
  const g=store['game/main'],act=g&&g.phase!=='lobby'&&g.phase!=='end'?g.active:null;
  document.querySelectorAll('#tabs button').forEach(b=>{b.classList.toggle('on',b.dataset.v===view);b.classList.toggle('act',b.dataset.v===act)});
  document.querySelectorAll('[data-f]').forEach(d=>d.classList.toggle('on',d.dataset.f===view));
  const name=p=>(store['seats/'+p]&&store['seats/'+p].n)||(SEATS.find(s=>s[0]===p)||[])[1]||'';
  const s=document.getElementById('stat');if(!s)return;
  if(!g){s.textContent='המשחק עוד לא התחיל. בלשונית "לוח המנחה" לוחצים "מתחילים".';return}
  const locked=Object.keys(store).filter(k=>k.startsWith('ranks/'+g.gid+'-'+g.round+'-')).length;
  s.innerHTML=`<b>${esc(PH[g.phase]||g.phase)}</b>${act?` · בתור: <b>${esc(name(act))}</b>`:''}${g.phase==='guess'?` · ננעלו ${Math.max(0,locked-1)} מתוך ${(g.order||[]).length-1}`:''} · סבב ${(g.hist||[]).length+(['check','talk'].includes(g.phase)?0:1)} מתוך ${(g.order||[]).length}`;
}
function bcast(){Object.values(frames).forEach(f=>{try{f.contentWindow.postMessage({demo:1,t:'s',store},'*')}catch(x){}});paint()}
addEventListener('message',e=>{const m=e.data;if(!m||m.demo!==1)return;
  if(m.t==='hello'){try{e.source.postMessage({demo:1,t:'s',store},'*')}catch(x){}return}
  if(m.t==='w'){if(m.op==='del')delete store[m.path];else if(m.op==='upd')store[m.path]={...(store[m.path]||{}),...m.data};else store[m.path]=m.data;bcast()}});
window.startDemoShell=autoplay=>{if(!(window.DEMO_SHELL&&document.getElementById('dm'))){window.DEMO_SHELL=true;const g=document.getElementById('dlg');if(g)g.innerHTML='';scrollTo(0,0);shell()}
  if(autoplay){const b=document.getElementById('dPlay');if(b&&!b.dataset.on)setTimeout(()=>b.click(),300)}};
if(location.hash==='#demo'){window.DEMO_SHELL=true;if(document.readyState==='loading')addEventListener('DOMContentLoaded',shell);else shell()}
})();
