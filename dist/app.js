'use strict';
let nextPoll=0;
const $=s=>document.querySelector(s), main=$('#main'), header=$('#header'), dlg=$('#dlg'),foot=$('#foot');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const logo='<img src="./logo.svg" width="46" height="46" alt="">NRTECH<span>Exam</span>';
const btn=(a,t,cl='',x='',attr='')=>'<button type="button" class="'+cl+'" data-act="'+a+'" '+(x!==''?'data-id="'+esc(x)+'" ':'')+attr+'>'+t+'</button>';
const date=t=>new Date(t).toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'});
const pad=n=>String(n).padStart(2,'0');
const sprite=(n,extra='')=>'<div aria-hidden="true" class="subject '+extra+'" style="background-position:'+[0,50,100][n%3]+'% '+([0,50,100][Math.floor(n/3)])+'%"></div>';
let home, who, exams=[],results=[],page='lobby',filter='all',run=null,skew=0,busy=false,toastTimeout,draft;
const resultFor=id=>results.find(x=>x.id===id),getExam=id=>exams.find(e=>e.id===id);
const teacher=()=>who?.role==='teacher',now=()=>Date.now()+skew;
const countDone=()=>results.filter(x=>x.submitted).length;
const finished=(id)=>!!resultFor(id)?.submitted;
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>t.hidden=true,3800)}
function modal(title,content,kind=''){
 if(dlg.open)dlg.close();dlg.className=kind;dlg.innerHTML='<div class="dialogHeading"><h2 id="dialogHeading">'+title+'</h2>'+btn('close',ico('close'),'plain','','aria-label="ปิดหน้าต่าง"')+'</div>'+content;dlg.showModal();dlg.scrollTop=0;
}
function closeDlg(){if(dlg.open)dlg.close()}
function notice(msg){modal('ยังทำรายการไม่ได้','<p class="muted">'+esc(msg)+'</p><div class="actions">'+btn('close','ตกลง','primary')+'</div>')}
function go(p='lobby'){page=p;filter='all';closeDlg();draw();window.scrollTo(0,0)}
async function refresh(reset=false){
 useHome(await api('dashboard'));
 if(reset)go();else draw();
}
function draw(){
 if(!who){login();return}
 if(run){question();return}
 const tabs=teacher()?[['lobby','exam','จัดการข้อสอบ'],['results','chart','คะแนนนักเรียน'],['students','people','บัญชีนักเรียน']]:[['lobby','exam','ห้องสอบ'],['results','chart','ผลการสอบ']];
 header.innerHTML='<div class="wrap bar">'+btn('home',logo,'brand')+'<nav>'+tabs.map(([p,i,t])=>btn('nav',ico(i,21)+t,page===p?'active':'',p)).join('')+'</nav><div class="account">'+btn('alerts',ico('bell',23)+(exams.some(e=>e.open&&!finished(e.id))?'<b></b>':''),'plain bell','','aria-label="การแจ้งเตือน"')+'<span class="sep"></span>'+btn('profile','<span class="avatar">'+ico(teacher()?'book':'user',23)+'</span><span class="who"><strong>'+esc(who.name)+'</strong><small>'+esc(who.room)+(who.number?' &nbsp;•&nbsp; เลขที่ '+esc(who.number):'')+'</small></span>'+ico('down',17),'profile','','aria-label="เมนูบัญชีผู้ใช้"')+'</div></div>';
 foot.innerHTML='<div class="wrap foot"><span>'+ico(demo?'info':'lock',16)+(demo?' โหมดทดลอง · เก็บข้อมูลในเบราว์เซอร์เท่านั้น':' '+(teacher()?'ครูผู้สอน':'นักเรียน'))+'</span>'+btn('logout',ico('exit',17)+'ออกจากระบบ','link')+'</div>';
 if(page==='lobby')lobby();else if(page==='results')scores();else if(page==='guide')guide();else if(page==='students'&&teacher())accounts();else if(page==='create'&&teacher())editor();
}
function login(error=''){
 who=null;home=null;exams=[];results=[];run=null;draft=null;selectedReport='';page='login';closeDlg();
 header.innerHTML='<div class="wrap bar topbar"><div class="brand">'+logo+'</div><div class="mode">'+ico(demo?'info':'lock',18)+(demo?'โหมดทดลอง':'เข้าสู่ระบบด้วยบัญชีที่ครูจัดให้')+'</div></div>';
 foot.innerHTML='<div class="wrap foot"><span>'+ico('lock',16)+' '+(demo?'ข้อมูลทดลองเก็บในเบราว์เซอร์นี้เท่านั้น กรุณาใช้ข้อมูลสมมติ':'หากลืมรหัสผ่าน กรุณาติดต่อครูผู้สอน')+'</span></div>';
 main.innerHTML=`<section class="hero welcome"><div class="sky"><span class="term">${ico('book',18)}วิทยาลัยเทคนิคนางรอง</span><h1>ระบบสอบปลายภาค</h1><p>เทคโนโลยีสารสนเทศและธุรกิจดิจิทัล</p></div></section>
 <div class="sectionHead"><h2>เลือกประเภทผู้ใช้งาน</h2></div><div class="entries">
 ${[['student','นักเรียน','ทำข้อสอบและดูคะแนนของฉัน','เข้าห้องสอบ'],['teacher','ครูผู้สอน','จัดการข้อสอบ บัญชีนักเรียน และคะแนน','เข้าสู่ระบบครู']].map(([id,title,info,label])=>
 '<button type="button" class="portal box '+id+'" data-act="portal" data-id="'+id+'"><span class="portrait"><span></span></span><span class="entry"><strong>'+title+'</strong><span>'+info+'</span><b>'+label+ico('next',17)+'</b></span></button>').join('')}</div>
 <p role="alert" class="danger">${esc(error)}</p>`;
}
function signIn(as){
 role=as==='teacher'?'teacher':'student';
 const admin=role==='teacher';
 const controls=demo?(admin?'<p class="muted">ลองทำข้อสอบครบขั้นตอนได้โดยเลือกวิชา กด “แก้ไข” แล้วเลือก “ใส่ 2 ข้อทดลอง” และบันทึกเปิดสอบ</p>':
 '<p class="muted">หากยังไม่เปิดสอบ ให้ทดลองเปิดวิชาในฝั่งครูด้วยเบราว์เซอร์เดียวกันก่อน</p><label>บัญชีนักเรียนทดลอง<select name="uid" required>'+demoStore.roster().map(s=>'<option value="'+esc(s.uid)+'">'+esc(s.room)+' · '+esc(s.name)+'</option>').join('')+'</select></label>'):
 '<label>อีเมล<input type="email" name="email" autocomplete="username" required></label><label>รหัสผ่าน<input name="password" type="password" required autocomplete="current-password"></label>';
 modal(admin?'เข้าสู่ระบบครู':'เข้าสู่ระบบนักเรียน','<form id="login" class="stack">'+controls+'<p class="danger" id="loginError" role="alert"></p><button class="primary full">'+(demo?'ทดลองใช้งาน':'เข้าสู่ระบบ')+'</button></form>')
}
async function exitAccount(){
 if(!demo)await authMod.signOut(auth);
 demoUid='';role='';roomFilter='';draft=null;closeDlg();dlg.innerHTML='';login()
}
async function enter(data){
 if(demo)demoUid=role==='teacher'?'teacher':data.uid;
 else try{await authMod.signInWithEmailAndPassword(auth,data.email.trim(),data.password)}
 catch{$('#loginError').textContent='เข้าสู่ระบบไม่ได้ ตรวจสอบอีเมล รหัสผ่าน และการเชื่อมต่อ';return}
 try{
  const h=await api('dashboard');
  if(h.who.role!==role)throw Error('บัญชีนี้ไม่ตรงกับประเภทที่เลือก กรุณาเลือกทางเข้าให้ตรงกับบัญชี');
  useHome(h);go()
 }catch(e){await exitAccount();login(e.message)}
}
function useHome(data){
 home=data;who=data.who;exams=data.exams;results=data.results;skew=data.now-Date.now()
}
let roomFilter='',archivedView=false;
function rooms(){
 return [...new Set([...GROUPS,...exams.flatMap(e=>e.rooms),...(home?.students||[]).map(s=>s.room)])]
}
function roomOptions(value){return rooms().map(r=>'<option '+(value===r?'selected':'')+'>'+esc(r)+'</option>').join('')}
function groupSelect(){return '<label class="select">กลุ่มเรียน<select id="byRoom"><option value="">ทุกกลุ่ม</option>'+roomOptions(roomFilter)+'</select></label>'}
function meta(e){return '<div class="meta"><span>'+ico('file',17)+e.count+' ข้อ</span><span>'+ico('time',18)+(e.minutes??'–')+' นาที</span><span>'+ico('trophy',18)+(e.points??'–')+' คะแนน</span></div>'}
function state(e){
 const r=resultFor(e.id);
 return teacher()?(e.open?'open':'closed'):r?.submitted?'done':r?'running':e.open?'open':'closed'
}
const tags={open:['เปิดสอบ',''],done:['สอบแล้ว','ok'],closed:['ปิดสอบ','lock'],running:['กำลังสอบ','time']};
function badge(e){const s=state(e);return '<span class="status '+s+'">'+(tags[s][1]?ico(tags[s][1],15):'<i></i>')+tags[s][0]+'</span>'}
function tile(e){
 const s=state(e),id=e.id;
 const actions=teacher()?(
  e.archived?btn('archive','นำกลับมาใช้','outline full',id):
  '<div class="adminActions">'+btn('edit',ico('pencil',16)+(e.open?'ดูข้อสอบ':'แก้ไข'),'secondary',id)+btn('report',ico('chart',16)+'คะแนน ('+results.filter(r=>r.id===id).length+')','outline',id)+'</div><div class="adminActions">'+
  (!e.open?btn('archive','เก็บเข้าคลัง','link',id):'')+(e.count?btn('toggle',e.open?'ปิดสอบ':'เปิดสอบ',e.open?'outline full':'primary',id):btn('edit',ico('plus',17)+'เพิ่มคำถาม','primary',id))+'</div>'):
  s==='done'?btn('result',ico('chart',19)+'ดูคะแนน','secondary full',id):
  s==='closed'?btn('closed',ico('lock',18)+'ยังไม่เปิดสอบ','disabled full',id,'disabled'):
  btn('info',ico('pencil',18)+(s==='running'?'ทำข้อสอบต่อ':'เริ่มทำข้อสอบ'),'primary full',id);
 return '<article class="card"><div class="cardTop">'+sprite(e.icon)+(e.archived?'<span class="status closed">เก็บเข้าคลัง</span>':!e.count?'<span class="status closed">ฉบับร่าง</span>':badge(e))+'</div><h3>'+esc(e.title)+'</h3><div class="code">'+esc(e.code)+'</div>'+
 (teacher()?'<div class="groups">'+e.rooms.map(r=>'<span>'+esc(r)+'</span>').join('')+'</div>':'')+
 (e.count?meta(e):'<p class="muted">'+(teacher()?'ยังไม่มีข้อสอบ':'รอครูกำหนดข้อสอบ')+'</p>')+actions+'</article>'
}
function empty(t){return '<section class="empty box">'+ico('book',34)+'<p>'+t+'</p></section>'}
function lobby(){
 const admin=teacher();
 const list=exams.filter(e=>admin?(!!e.archived===archivedView&&(!roomFilter||e.rooms.includes(roomFilter))):filter==='all'||(filter==='todo'?!finished(e.id):finished(e.id)));
 const head=admin?'<div class="flex wraprow">'+groupSelect()+(!demo&&exams.filter(e=>!e.count&&!e.open&&!e.archived&&e.revision===1).length>=8?btn('bank','นำเข้าข้อสอบ','secondary'):'')+btn('archiveView',archivedView?'กลับรายวิชา':'คลังเก็บ','outline')+btn('new',ico('plus',18)+'เพิ่มรายวิชา','primary')+'</div>':'<div class="filters">'+[['all','ทั้งหมด'],['todo','ยังไม่ได้สอบ'],['done','สอบแล้ว']].map(([k,v])=>btn('filter',v,k===filter?'selected':'',k,'aria-pressed="'+(k===filter)+'"')).join('')+'</div>';
 main.innerHTML='<section class="hero"><div class="sky"><span class="term">'+ico('cal',17)+esc(home.term)+(admin?btn('term',ico('pencil',16),'plain','','aria-label="แก้ไขภาคเรียน"'):'')+'</span><h1>'+(admin?'จัดการสอบปลายภาค':'ห้องสอบปลายภาค')+'</h1><div class="facts"><span>'+esc(admin?'ครูผู้สอน':who.room)+'</span><b></b><span>'+ico(admin?'people':'ok',19)+(admin?'ส่งแล้ว '+results.length+' ชุด':'สอบแล้ว '+countDone()+'/'+exams.length+' วิชา')+'</span></div></div></section>'+
 '<div class="sectionHead"><h2>'+(admin?(archivedView?'คลังเก็บ':'รายวิชา'):'รายวิชาของฉัน')+' ('+list.length+')</h2>'+head+'</div><div class="cards">'+(list.map(tile).join('')||empty('ไม่มีรายวิชาในรายการนี้'))+'</div>'
}
function result(id){
 const r=resultFor(id),e=getExam(id);
 modal('ผลการสอบ','<div class="center">'+sprite(e.icon,'big')+'<h2>'+esc(e.title)+'</h2><p class="muted">'+esc(e.code)+'</p><div class="grade"><strong>'+r.score+'</strong> / '+(r.points||e.points)+' คะแนน</div><p>คิดเป็น '+Math.round(100*r.score/(r.points||e.points))+'% ของคะแนนเต็ม</p><p class="muted">'+ico('ok',16)+' ส่งแล้ว '+date(r.submitted)+' น.</p></div><div class="actions">'+btn('home','กลับห้องสอบ','outline')+btn('scores','ดูผลทั้งหมด','primary')+'</div>')
}
function scoreTable(rows,admin){
 return '<div class="scroll"><table><thead><tr>'+(admin?'<th>นักเรียน</th><th>ชั้น / เลขที่</th>':'')+'<th>รายวิชา</th><th>เวลาที่ส่ง</th><th>คะแนน</th><th>ร้อยละ</th>'+(admin?'<th>จัดการ</th>':'')+'</tr></thead><tbody>'+rows.map(r=>{const e=getExam(r.id);return '<tr>'+(admin?'<td>'+esc(r.name)+'</td><td>'+esc(r.room)+' / '+esc(r.number)+'</td>':'')+'<td>'+esc(e.title)+'</td><td>'+date(r.submitted)+'</td><td><strong>'+r.score+' / '+(r.points||e.points)+'</strong></td><td>'+Math.round(100*r.score/(r.points||e.points))+'%</td>'+(admin?'<td>'+btn('adjust','แก้คะแนน','link',results.indexOf(r))+btn('retake','ให้สอบใหม่','link',results.indexOf(r))+'</td>':'')+'</tr>'}).join('')+'</tbody></table></div>'
}
let selectedReport='';
function scores(){
 const rows=results.filter(r=>r.submitted&&(!selectedReport||r.id===selectedReport)&&(!teacher()||!roomFilter||r.room===roomFilter)).sort((a,b)=>b.submitted-a.submitted);
 main.innerHTML='<div class="sectionHead"><h1>'+(teacher()?'คะแนนนักเรียน':'ผลการสอบของฉัน')+'</h1>'+btn('refresh',ico('refresh',18)+'อัปเดต','outline')+'</div><section class="box"><div class="flex wraprow">'+(teacher()?groupSelect()+'<label class="select">วิชา<select id="reports"><option value="">ทุกวิชา</option>'+exams.map(e=>'<option value="'+esc(e.id)+'" '+(e.id===selectedReport?'selected':'')+'>'+esc(e.title)+' • '+esc(e.code)+'</option>').join('')+'</select></label>':'<h2>ส่งแล้ว '+rows.length+' จาก '+exams.length+' วิชา</h2>')+(teacher()&&rows.length?btn('csv',ico('download',17)+' ดาวน์โหลด CSV','secondary'):'')+'</div>'+(rows.length?scoreTable(rows,teacher()):'<p class="muted">ยังไม่มีผลการสอบ</p>')+'</section><div class="actions">'+btn('home','กลับห้องสอบ','outline')+'</div>'
}
function instructions(id){
 const e=getExam(id);
 modal('รายละเอียดข้อสอบ',`<div class="center">${sprite(e.icon,'big')}<h2>${esc(e.title)}</h2><p class="muted">รหัสวิชา ${esc(e.code)}</p></div>${meta(e)}
 <p><strong>ผู้เข้าสอบ</strong> &nbsp; ${esc(who.name)} · ${esc(who.room)}</p><p class="muted">เลือกคำตอบที่ถูกต้องที่สุดเพียงข้อเดียวต่อข้อ เมื่อยืนยันแล้วเวลาจะเดินต่อแม้ออกจากหน้าเว็บ สอบได้ 1 ครั้ง</p>
 <div class="actions">${btn('close','ยกเลิก','outline')}${btn('start',ico('time',18)+'ยืนยันเริ่มสอบ','primary',id)}</div>`)
}
async function start(id){
 const t=await api('start',{id});skew=t.now-Date.now();
 if(t.submitted){await refresh(true);result(id);return}
 run={...t,id,index:0,flags:new Set(),saving:false,dirty:false,failed:false,finishing:false,locked:false,saveQueue:Promise.resolve()};
 closeDlg();draw();window.scrollTo(0,0)
}
const letters=['ก','ข','ค','ง'];
function answered(){return run.answers.filter(a=>a!==null).length}
function question(){
 const {id,questions,index:i,answers,flags}=run,q=questions[i],e=getExam(id),n=questions.length;
 header.innerHTML='<div class="wrap attemptbar"><div class="brand">'+logo+'</div>'+btn('leave',ico('exit',18)+'กลับห้องสอบ','outline')+'</div>';
 foot.innerHTML='';
 main.innerHTML=`<div class="sectionHead"><div><h2>${esc(e.title)}</h2><span class="muted">${esc(e.code)} · ${esc(who.name)}</span></div><span class="clock">${ico('timer',22)}<b id="timer"></b></span></div>
 <div class="examCols"><section class="box"><div class="questionHead"><strong>ข้อที่ ${i+1} จาก ${n}</strong>${btn('flag',ico('flag',18)+(flags.has(i)?'ทำเครื่องหมายแล้ว':'ทำเครื่องหมาย'),flags.has(i)?'marked':'link')}</div>
 <h2 class="prompt">${esc(q.prompt)}</h2><div class="stack">${q.choices.map((opt,j)=>btn('pick','<span class="letter">'+letters[j]+'</span><span>'+esc(opt)+'</span>'+(answers[i]===j?ico('ok',21):''),'choice '+(answers[i]===j?'chosen':''),j,'aria-pressed="'+(answers[i]===j)+'"')).join('')}</div>
 <div class="actions">${btn('jump','ข้อก่อนหน้า','outline',i-1,i===0?'disabled':'')}${i===n-1?btn('review','ตรวจสอบก่อนส่ง','primary'):btn('jump','ข้อถัดไป','primary',i+1)}</div></section>
 <aside class="box"><h3>แผนผังข้อสอบ</h3><p class="muted">ตอบแล้ว ${answered()} / ${n} ข้อ</p><progress max="${n}" value="${answered()}"></progress><div class="numbers">${answers.map((v,k)=>btn('jump',String(k+1),(i===k?'current ':v!==null?'answered ':'')+(flags.has(k)?'flagged':''),k,'aria-label="ข้อ '+(k+1)+(v!==null?' ตอบแล้ว':' ยังไม่ตอบ')+'"')).join('')}</div><p id="sync" role="status"></p>${btn('review',ico('ok',18)+'ส่งข้อสอบ','primary full')}</aside></div>`;
 syncText();tick()
}
function syncText(){
 if(!run||!$('#sync'))return;
 $('#sync').innerHTML=run.failed?'ยังบันทึกไม่สำเร็จ '+btn('retry','ลองใหม่','link'):run.saving||run.dirty?'กำลังบันทึก…':demo&&!demoStore.stored?'เก็บชั่วคราวในหน้านี้':ico('check',17)+' บันทึกแล้ว'+(demo?'ในเครื่อง':'');
}
function save(){
 const t=run;t.dirty=true;syncText();
 t.saveQueue=t.saveQueue.then(async()=>{
  if(!t.dirty||t.locked||t!==run)return;
  t.dirty=false;t.saving=true;syncText();
  try{const r=await api('save',{id:t.id,answers:[...t.answers]});t.failed=false;if(r.submitted)t.locked=true}
  catch{t.failed=true}finally{t.saving=false;syncText()}
 });
 return t.saveQueue
}
function tick(){
 if(!run||!$('#timer'))return;
 const s=Math.max(0,Math.ceil((run.end-now())/1000));
 $('#timer').textContent=pad(Math.floor(s/60))+':'+pad(s%60);
 if(s<=60)$('#timer').parentElement.classList.add('warn');
 if((!s||run.locked)&&!run.finishing&&!busy&&!run.stalled)finish(true).catch(e=>notice(e.message))
}
setInterval(()=>{tick();if(!run&&!busy&&who&&!teacher()&&page==='lobby'&&!dlg.open&&results.some(r=>!r.submitted&&r.end<=now())&&Date.now()>=nextPoll){nextPoll=Date.now()+30000;guard(()=>refresh())}},500);
function review(){
 const n=run.answers.length,a=answered(),pending=run.answers.findIndex(x=>x===null);
 modal('ตรวจสอบก่อนส่ง','<h3>'+esc(getExam(run.id).title)+'</h3><div class="summary"><span>ตอบแล้ว '+a+' ข้อ</span><span>ยังไม่ได้ตอบ '+(n-a)+' ข้อ</span></div><p class="muted">'+(n>a?'ข้อที่ยังไม่ได้ตอบจะไม่ได้คะแนน ':'')+'เมื่อยืนยันแล้วไม่สามารถแก้คำตอบได้</p><div class="actions">'+btn('jump',n>a?'ไปข้อที่ยังไม่ตอบ':'ทบทวนคำตอบ','outline',n>a?pending:0)+btn('finish','ยืนยันส่งข้อสอบ','primary')+'</div>')
}
async function finish(auto=false){
 const t=run;if(!t||t.finishing)return;
 t.finishing=true;closeDlg();
 try{
  await t.saveQueue;
  const r=await api('finish',{id:t.id,answers:t.answers.slice()});
  if(!r.submitted)throw Error('ยังไม่ได้รับการยืนยัน กรุณาลองอีกครั้ง');
  t.locked=true;await refreshData();run=null;go();result(t.id)
 }catch(e){
  t.finishing=false;t.stalled=auto||t.locked||now()>=t.end;
  if(auto||t.locked||now()>=t.end){
    main.innerHTML='<section class="box center"><h2>กำลังรอยืนยันการส่ง</h2><p>หมดเวลาหรือส่งคำตอบไปแล้ว กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วตรวจสอบผล</p>'+btn('finish','ตรวจสอบอีกครั้ง','primary')+'</section>';
    header.innerHTML='';return
  }
  throw e
 }
}
async function refreshData(){
 const data=await api('dashboard');home=data;who=data.who;exams=data.exams;results=data.results;skew=data.now-Date.now();
}
const field=(label,key,v='',type='text',limits='maxlength="90"')=>'<label>'+label+'<input name="'+key+'" value="'+esc(v)+'" type="'+type+'" required '+limits+'></label>';
function editor(){
 main.innerHTML='<div class="sectionHead"><h1>'+(draft.id?'แก้ไขรายวิชาและข้อสอบ':'เพิ่มรายวิชา')+'</h1>'+btn('cancelDraft','ยกเลิก','outline')+'</div><form id="editor" class="stack"><section class="box fields">'+field('ชื่อวิชา','title',draft.title)+field('รหัสวิชา','code',draft.code,'text','maxlength="24"')+field('เวลา (นาที)','minutes',draft.minutes??'','number','min="1" max="300"')+field('คะแนนเต็ม','points',draft.points??'','number','min="1" max="1000"')+'<label>รูปประจำวิชา<select name="icon">'+[...CATALOG.map(c=>c[0]),'ทั่วไป'].map((v,i)=>'<option value="'+i+'" '+(i===draft.icon?'selected':'')+'>'+v+'</option>').join('')+'</select></label></section><section class="box"><h3>กลุ่มที่มีสิทธิ์สอบ</h3><div class="roomChecks">'+rooms().map(r=>'<label><input name="rooms" type="checkbox" value="'+esc(r)+'" '+(draft.rooms.includes(r)?'checked':'')+'>'+esc(r)+'</label>').join('')+'</div><label>เพิ่มกลุ่มอื่น (ถ้ามี)<input name="extraRoom" maxlength="100" placeholder="ชื่อกลุ่มใหม่"></label></section><div class="flex wraprow"><h2>คำถาม ('+draft.questions.length+')</h2>'+(demo&&!draft.questions.length?btn('sample','ใส่ 2 ข้อทดลอง','secondary'):'')+'</div><div id="items" class="stack">'+draft.questions.map((q,i)=>'<section class="box stack"><div class="flex"><h3>ข้อที่ '+(i+1)+'</h3>'+(draft.questions.length>0?btn('remove',ico('trash',17)+'ลบข้อ','danger',i):'')+'</div><label>คำถาม<textarea rows="2" name="q'+i+'" required maxlength="800">'+esc(q.prompt)+'</textarea></label><div class="fields">'+q.choices.map((v,j)=>field('ตัวเลือก '+letters[j],'q'+i+'c'+j,v,'text','maxlength="300"')).join('')+'</div><label>คำตอบที่ถูกต้อง<select name="correct'+i+'" required><option value="">เลือกเฉลย</option>'+letters.map((v,k)=>'<option value="'+k+'" '+(k===q.correct?'selected':'')+'>'+v+'</option>').join('')+'</select></label></section>').join('')+'</div><div class="flex wraprow">'+btn('add',ico('plus',18)+'เพิ่มคำถาม','outline')+'<div class="flex wraprow"><button class="outline" name="mode" value="draft" formnovalidate>บันทึกฉบับร่าง</button><button class="primary" name="mode" value="open">บันทึกและเปิดสอบ</button></div></div><p class="muted">บันทึกฉบับร่างได้โดยยังไม่ใส่คำถาม หากเพิ่มคำถามแล้วต้องกรอกทุกตัวเลือกและเฉลยให้ครบ</p></form>'
}
const newQ=()=>({prompt:'',choices:['','','',''],correct:-1});
function readDraft(){
 const data=new FormData($('#editor')),read=k=>String(data.get(k)||'').trim();
 return {...draft,rooms:[...new Set([...data.getAll('rooms'),read('extraRoom')].filter(Boolean))],title:read('title'),code:read('code'),points:+read('points'),minutes:+read('minutes'),icon:+read('icon'),questions:draft.questions.map((q,i)=>({prompt:read('q'+i),choices:letters.map((l,j)=>read('q'+i+'c'+j)),correct:read('correct'+i)===''?-1:+read('correct'+i)}))}
}
function accounts(){
 const list=home.students.filter(s=>!roomFilter||s.room===roomFilter).sort((a,b)=>a.room.localeCompare(b.room,'th')||+a.number- +b.number);
 main.innerHTML='<div class="sectionHead"><h1>บัญชีนักเรียน</h1>'+btn('student',ico('plus',18)+'เพิ่มนักเรียน','primary')+'</div><section class="box"><div class="flex wraprow">'+groupSelect()+'<strong>'+list.length+' บัญชี</strong></div><div class="scroll"><table><thead><tr><th>ชื่อ-สกุล</th><th>กลุ่มเรียน</th><th>เลขที่</th><th>อีเมลเข้าใช้</th><th>สถานะ</th><th></th></tr></thead><tbody>'+list.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.room)+'</td><td>'+esc(s.number)+'</td><td>'+esc(s.email)+'</td><td>'+(s.disabled?'ระงับแล้ว':'ใช้งานได้')+'</td><td>'+btn('student','แก้ไข','outline',s.uid)+'</td></tr>').join('')+'</tbody></table></div></section>'
}
function provision(uid){
 const s=home.students.find(s=>s.uid===uid)||{};
 modal(uid?'แก้ไขบัญชีนักเรียน':'เพิ่มบัญชีนักเรียน','<form id="provision" class="stack">'+
 (demo?'<small>ใช้ข้อมูลสมมติเท่านั้น โหมดทดลองไม่สร้างบัญชีจริง</small>':'')+
 field('ชื่อ-สกุล','name',s.name,'text','maxlength="80"')+
 '<label>กลุ่มเรียน<select name="room" required>'+roomOptions(s.room||roomFilter)+'</select></label>'+
 field('เลขที่','number',s.number,'number','min="1" max="999"')+field('อีเมลสำหรับเข้าสอบ','email',s.email,'email','autocomplete="off" maxlength="150"')+
 (!demo?'<label>'+(uid?'ตั้งรหัสผ่านใหม่ (เว้นว่างเพื่อใช้รหัสเดิม)':'รหัสผ่านที่ครูจัดให้')+'<input type="password" name="password" minlength="12" maxlength="80" autocomplete="new-password" '+(uid?'':'required')+' placeholder="อย่างน้อย 12 ตัวอักษร"></label>':'')+
 (uid?'<input type="hidden" name="uid" value="'+esc(uid)+'"><label class="inlineCheck"><input name="disabled" type="checkbox" '+(s.disabled?'checked':'')+'>ระงับการเข้าสอบของบัญชีนี้</label>':'')+
 '<p class="danger" id="accountError" role="alert"></p><div class="actions">'+btn('close','ยกเลิก','outline')+'<button class="primary">บันทึกบัญชี</button></div></form>')
}
function grade(i,reset=false){
 const r=results[i],full=r.points||getExam(r.id).points;
 modal(reset?'ให้สอบใหม่':'แก้ไขคะแนน','<form class="stack" id="grade"><input name="row" type="hidden" value="'+i+'"><h3>'+esc(r.name)+' • '+esc(r.room)+'</h3><p>'+esc(getExam(r.id).title)+' · '+r.score+' / '+full+' คะแนน</p>'+
 (reset?'<p class="danger">ผลเดิมจะย้ายไปเก็บในประวัติ และนักเรียนจะเริ่มใหม่ได้เมื่อเปิดสอบ</p><input type="hidden" name="reset" value="yes">':field('คะแนนใหม่','score',r.score,'number','min="0" step="0.01" max="'+full+'"'))+
 field('เหตุผล','reason','','text','maxlength="200"')+'<p class="danger" id="accountError"></p><div class="actions">'+btn('close','ยกเลิก','outline')+'<button class="primary">ยืนยัน</button></div></form>')
}
function csv(){
 const cell=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const rows=[['ชื่อ','ห้อง','เลขที่','วิชา','รหัสวิชา','คะแนน','เต็ม','ส่งเมื่อ (กรุงเทพฯ)'],...results.filter(r=>r.submitted&&(!selectedReport||r.id===selectedReport)&&(!roomFilter||r.room===roomFilter)).map(r=>{const e=getExam(r.id);return [r.name,r.room,r.number,e.title,e.code,r.score,r.points||e.points,date(r.submitted)]})];
 const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='exam-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function profile(){
 modal('บัญชีผู้ใช้งาน','<div class="profileLine"><span class="avatar">'+ico('user')+'</span><div><strong>'+esc(who.name)+'</strong><p>'+esc(who.room)+(who.number?' · เลขที่ '+esc(who.number):'')+'</p></div></div>'+(demo&&teacher()?btn('reset',ico('refresh')+'คืนค่าข้อมูลทดลอง','menu'):'')+btn('logout',ico('exit')+'ออกจากระบบ','menu danger'))
}
function alerts(){
 const ready=exams.filter(e=>e.open&&!finished(e.id));
 modal('การแจ้งเตือน',teacher()?'<p>มีข้อสอบที่เปิดอยู่ '+ready.length+' วิชา</p><p>ส่งแล้วทั้งหมด '+results.length+' ชุด</p>'+btn('scores','ดูคะแนนนักเรียน','primary full'):('<p class="muted">วิชาที่พร้อมสอบ '+ready.length+' วิชา</p>'+ready.map(e=>btn('info',sprite(e.icon,'mini')+esc(e.title),'menu',e.id)).join('')+(countDone()?btn('scores',ico('chart')+'ดูผลสอบ '+countDone()+' วิชา','menu'):'') )+'<div class="actions">'+btn('refresh','อัปเดตข้อมูล','outline')+'</div>')
}
function deadlineCheck(){
 if(!run)return;
 if(run.finishing||run.locked||now()>=run.end)return true;
 return false
}
async function action(a,id){
 const e=getExam(id),k=Number(id);
 if(!who&&!['portal','close','reload'].includes(a))return;
 if(run){
   if(a==='finish')return finish();
   if(deadlineCheck())return;
   switch(a){
    case 'pick':run.answers[run.index]=k;save();question();break;
    case 'jump':if(k>=0&&k<run.questions.length){closeDlg();run.index=k;question();window.scrollTo(0,0)}break;
    case 'flag':{const f=run.flags,i=run.index;f.has(i)?f.delete(i):f.add(i);question();break}
    case 'review':review();break;
    case 'retry':await save();break;
    case 'leave':modal('กลับห้องสอบหรือไม่','<p>เวลาสอบยังคงเดินต่อ กลับมาทำต่อได้ก่อนหมดเวลา เครื่องหมายธงจะไม่ถูกเก็บไว้</p><div class="actions">'+btn('close','ทำข้อสอบต่อ','outline')+btn('pause','กลับห้องสอบ','primary')+'</div>');break;
    case 'pause':await run.saveQueue;if(run.failed){closeDlg();toast('กรุณาบันทึกคำตอบให้สำเร็จก่อน');break}await refreshData();run=null;go();break;
    case 'close':closeDlg();break
   }return
 }
 if(page==='create'&&['home','nav','profile','logout','cancelDraft','alerts'].includes(a)){
  modal('ยกเลิกการแก้ไข?','<p>คำถามที่ยังไม่ได้เผยแพร่จะหายไป</p><div class="actions">'+btn('close','เขียนต่อ','outline')+btn('discard','ยกเลิกการแก้ไข','primary')+'</div>');return
 }
 switch(a){
 case 'close':closeDlg();break;case 'reload':location.reload();break;
 case 'discard':draft=null;go();break;
 case 'home':case 'nav':selectedReport='';roomFilter='';archivedView=false;await refreshData();go(a==='nav'?id:'lobby');break;
 case 'refresh':closeDlg();await refresh();toast('อัปเดตแล้ว');break;
 case 'filter':filter=id;lobby();break;
 case 'profile':profile();break;
 case 'alerts':alerts();break;
 case 'scores':case 'report':selectedReport=id||'';await refreshData();go('results');break;
 case 'info':if(state(e)==='running')return start(id);instructions(id);break;
 case 'start':await start(id);break;
 case 'result':result(id);break;
 case 'csv':if(teacher())csv();break;
 case 'portal':if(!who)signIn(id);break;
 case 'logout':await exitAccount();break;
 case 'reset':if(demo&&teacher())modal('คืนค่าเริ่มต้น','<p>ลบข้อมูลทดลองของทุกบัญชีในเบราว์เซอร์นี้หรือไม่</p><div class="actions">'+btn('close','ยกเลิก','outline')+btn('resetConfirm','คืนค่าเริ่มต้น','primary')+'</div>');break;
 case 'resetConfirm':if(teacher()&&demo){demoStore.reset();archivedView=false;roomFilter='';await refresh(true)}break;
 case 'bank':if(teacher()&&!demo)modal('นำเข้าข้อสอบจากไฟล์ครู','<form id="bankForm" class="stack"><p>บันทึกเป็นฉบับร่าง 8 วิชา วิชาละ 40 ข้อ เฉพาะเมื่อยังไม่มีการแก้ไขรายวิชาตั้งต้นทั้ง 8 วิชา</p><label>ไฟล์ชุดสอบของครู (.json)<input name="bank" type="file" accept=".json,application/json" required></label><p id="accountError" class="danger" role="alert"></p><div class="actions">'+btn('close','ยกเลิก','outline')+'<button class="primary">นำเข้าแบบปิดสอบ</button></div></form>');break;
 case 'new':if(teacher()){draft={title:'',code:'',minutes:null,points:null,icon:8,rooms:roomFilter?[roomFilter]:[],questions:[]};go('create')}break;
 case 'edit':if(teacher()){
  draft=await api('paper',{id});go('create');
  if(draft.open){$('#editor').querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=true);$('#editor').insertAdjacentHTML('afterbegin','<section class="box">กรุณาปิดสอบก่อนแก้ไข เพื่อไม่ให้ข้อสอบเปลี่ยนระหว่างการสอบ</section>')}
 }break;
 case 'sample':if(teacher()&&demo&&draft){draft=readDraft();draft.minutes=5;draft.points=2;draft.questions=[
  {prompt:'ข้อทดลอง 1 • เลือกข้อความ “เริ่มต้น”',choices:['เริ่มต้น','บันทึก','ส่ง','ปิด'],correct:0},
  {prompt:'ข้อทดลอง 2 • เลือกตัวเลข 2',choices:['1','2','3','4'],correct:1}
 ];editor()}break;
 case 'archiveView':if(teacher()){archivedView=!archivedView;lobby()}break;
 case 'archive':if(teacher())modal(e.archived?'นำวิชานี้กลับมาใช้?':'เก็บวิชานี้เข้าคลัง?', '<h3>'+esc(e.title)+'</h3><p>ผลการสอบจะไม่ถูกลบ นักเรียนจะไม่เห็นวิชาที่เก็บเข้าคลัง</p><div class="actions">'+btn('close','ยกเลิก','outline')+btn('archiveYes','ยืนยัน','primary',id)+'</div>');break;
 case 'archiveYes':if(teacher()){await api('archive',{id,revision:e.revision});closeDlg();await refresh()}break;
 case 'term':if(teacher())modal('ตั้งค่าภาคเรียน','<form id="termForm" class="stack">'+field('ข้อความภาคเรียน','term',home.term,'text','maxlength="65"')+'<button class="primary">บันทึก</button></form>');break;
 case 'adjust':if(teacher())grade(k);break;
 case 'retake':if(teacher())grade(k,true);break;
 case 'add':if(teacher()&&draft){draft=readDraft();if(draft.questions.length>=80)return toast('รองรับสูงสุด 80 ข้อ');draft.questions.push(newQ());editor();$('#items section:last-child textarea').focus()}break;
 case 'remove':if(teacher()&&draft){draft=readDraft();draft.questions.splice(k,1);editor()}break;
 case 'toggle':if(teacher())modal(e.open?'ปิดสอบวิชานี้?':'เปิดสอบวิชานี้?', '<h3>'+esc(e.title)+'</h3><p class="muted">'+(e.open?'นักเรียนที่เริ่มไปแล้วทำต่อได้จนหมดเวลา แต่จะเริ่มสอบใหม่ไม่ได้':'เปิดให้เริ่มทำข้อสอบสำหรับนักเรียนที่ยังไม่เคยเข้าสอบ')+'</p><div class="actions">'+btn('close','ยกเลิก','outline')+btn('toggleYes','ยืนยัน','primary',id)+'</div>');break;
 case 'toggleYes':if(teacher()){await api('toggle',{id,revision:e.revision});await refresh(true);toast('เปลี่ยนสถานะการสอบแล้ว')}break;
 case 'student':if(teacher())provision(id);break
 }
}
async function guard(fn){
 if(busy)return;
 busy=true;document.body.classList.add('wait');
 try{await fn()}catch(e){if($('#accountError')&&dlg.open)$('#accountError').textContent=e.message;else notice(e.message)}
 finally{document.body.classList.remove('wait');busy=false}
}
document.addEventListener('click',ev=>{
 const el=ev.target.closest('button[data-act]');if(!el||el.disabled)return;
 guard(()=>action(el.dataset.act,el.dataset.id))
});
document.addEventListener('change',ev=>{
 const el=ev.target;
 if(el.id==='reports'&&teacher()){selectedReport=el.value;scores()}
 if(el.id==='byRoom'&&teacher()){roomFilter=el.value;draw()}
});
document.addEventListener('submit',ev=>{
 ev.preventDefault();const form=ev.target,submit=ev.submitter;
 guard(async()=>{
  const data=Object.fromEntries(new FormData(form).entries());
  if(form.id==='login')return enter(data);
  if(!teacher())return;
  if(form.id==='bankForm'&&!demo){
   const file=data.bank;if(!file||file.size>2000000)throw Error('เลือกไฟล์ JSON ชุดสอบขนาดไม่เกิน 2 MB');
   let bank;try{bank=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{throw Error('อ่านไฟล์ชุดสอบไม่ได้')}
   if(bank?.format!=='exam-drafts-v1'||bank?.papers?.length!==8)throw Error('กรุณาเลือกไฟล์ข้อสอบรวม 8 วิชา');
   const info=await api('importDrafts',{format:bank.format,papers:bank.papers});
   closeDlg();dlg.innerHTML='';await refresh(true);toast('บันทึกฉบับร่าง '+info.count+' วิชา '+info.total+' ข้อแล้ว');return
  }
  if(form.id==='editor'&&draft){
   const exam=readDraft(),open=submit?.value==='open';
   if(!exam.rooms.length)throw Error('เลือกกลุ่มที่มีสิทธิ์สอบอย่างน้อยหนึ่งกลุ่ม');
   if(!exam.title||!exam.code||exam.questions.some(q=>!q.prompt||q.correct===-1||q.choices.some(v=>!v)||new Set(q.choices).size!==4))throw Error('กรอกชื่อและรหัสวิชา คำถาม ตัวเลือกไม่ซ้ำ 4 ข้อ และเฉลยให้ครบ');
   if(open&&!exam.questions.length)throw Error('กรุณาเพิ่มคำถามก่อนเปิดสอบ');
   await api(exam.id?'edit':'publish',{exam,id:exam.id||'',revision:exam.revision||0,open});
   draft=null;archivedView=false;roomFilter='';await refresh(true);toast(open?'เปิดสอบแล้ว':'บันทึกฉบับร่างแล้ว');return
  }
  if(form.id==='provision'){
   const student={name:data.name.trim(),room:data.room,number:data.number,email:data.email.trim().toLowerCase()};
   await api(data.uid?'account':'student',{student,password:demo?crypto.getRandomValues(new Uint32Array(6)).join('-'):data.password,uid:data.uid||'',disabled:data.disabled==='on'});
   form.reset();closeDlg();dlg.innerHTML='';roomFilter='';await refresh();toast('บันทึกบัญชีแล้ว')
  }
  if(form.id==='termForm'){await api('term',{term:data.term});closeDlg();await refresh()}
  if(form.id==='grade'){
   const r=results[+data.row];
   await api(data.reset?'resetAttempt':'grade',{id:r.id,uid:r.uid,submitted:r.submitted,reason:data.reason,score:+(data.score||0)});
   closeDlg();await refresh();toast('บันทึกการเปลี่ยนแปลงแล้ว')
  }
 })
});
window.addEventListener('beforeunload',e=>{if(run&&(run.dirty||run.saving||run.failed)){e.preventDefault();e.returnValue=''}});
async function boot(){
 try{if(await initBackend())await refresh(true);else{login();const desired=new URLSearchParams(window.location?.search||'').get('role');if(['teacher','student'].includes(desired))signIn(desired)}}
 catch(e){if(auth?.currentUser)await authMod.signOut(auth).catch(()=>{});header.innerHTML='';foot.innerHTML='';main.innerHTML='<div class="box center"><h2>เปิดห้องสอบไม่ได้</h2><p>'+esc(e.message)+'</p>'+btn('reload','ลองอีกครั้ง','primary')+'</div>'}
}
boot()
