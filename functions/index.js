'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const {valid,validateStudent,validateExam,examInfo,newAttempt,evaluate,outcome,withoutKey}=require('./domain');
const {initialPapers}=require('./catalog');
initializeApp();
const db=getFirestore();
const root=db.collection('nrtechExam').doc('final-v1');
const users=root.collection('members'), papers=root.collection('papers'), attempts=root.collection('submissions');
const deny=()=>{throw new HttpsError('permission-denied','Not authorized')};
const fail=()=>{throw new HttpsError('failed-precondition','Exam unavailable')};
function idOf(v){valid(typeof v==='string'&&/^[a-zA-Z0-9]{20}$/.test(v));return v}
function profile(d){const {name,room,number='',email='',role}=d;return {name,room,number,email,role}}
async function dashboard(uid,who){
 const teacher=who.role==='teacher';
 if(teacher)await seedCatalog();
 const [docs,roster,tries,settings]=await Promise.all([
   (teacher?papers.orderBy('created','desc'):papers.where('rooms','array-contains',who.room)).get(),teacher?users.where('role','==','student').get():null,
   (teacher?attempts:attempts.where('uid','==',uid)).get(),root.get()
 ]);
 const exams=docs.docs.map(d=>examInfo(d.data())).filter(e=>teacher||(!e.archived&&e.rooms.includes(who.room)));
 const allowed=new Set(exams.map(e=>e.id));
 const results=[];
 for(const snap of tries.docs){
   let t=snap.data();
   if(!t.submitted&&Date.now()>=t.end){
    t=await db.runTransaction(async tx=>{
     const current=(await tx.get(snap.ref)).data();
     if(!current||current.submitted)return current;
     const e=(await tx.get(papers.doc(idOf(current.id)))).data();if(!e)fail();
     const done=evaluate(e,current,Date.now(),'timeout');tx.set(snap.ref,done);return done
    })
   }
   if(t&&(teacher?t.submitted:allowed.has(t.id)))results.push(teacher?{...outcome(t),uid:t.uid}:outcome(t));
 }
 return {now:Date.now(),term:settings.data()?.term||'ภาคเรียนปัจจุบัน',who,students:roster?roster.docs.map(d=>({...profile(d.data()),uid:d.id,disabled:!!d.data().disabled})):[],exams,results}
}
async function seedCatalog(){
 return db.runTransaction(async tx=>{
  const settings=(await tx.get(root)).data()||{};
  if(settings.catalogReady)return;
  for(const paper of initialPapers())tx.set(papers.doc(paper.id),paper);
  tx.set(root,{...settings,catalogReady:true})
 })
}
async function manage(uid,act,p){
 // Receive this upload only from a teacher. Never seed real papers from a public bundle.
 if(act==='importDrafts'){
  const templates=initialPapers();
  valid(p.format==='exam-drafts-v1'&&Array.isArray(p.papers)&&p.papers.length===templates.length);
  const items=templates.map(t=>{
   const src=p.papers.find(x=>x?.code===t.code);
   valid(src&&src.questions?.length===40);
   const exam=validateExam({...t,minutes:src.minutes,points:src.points,questions:src.questions});
   valid(new Set(exam.questions.map(q=>q.prompt)).size===40);
   return {...t,...exam,open:false,revision:t.revision+1,createdBy:uid}
  });
  return db.runTransaction(async tx=>{
   const [member,...snapshots]=await Promise.all([tx.get(users.doc(uid)),...items.map(e=>tx.get(papers.doc(e.id)))]);
   const role=member.data();if(role?.role!=='teacher'||role.disabled)deny();
   for(let i=0;i<items.length;i++){
    const old=snapshots[i].data(),blank=templates[i];
    if(!old||old.revision!==1||old.open||old.archived||old.questions?.length||old.code!==blank.code||old.title!==blank.title||JSON.stringify(old.rooms)!==JSON.stringify(blank.rooms))fail();
   }
   items.forEach((e,i)=>tx.set(papers.doc(e.id),{...e,created:snapshots[i].data().created}));
   return {ok:true,count:items.length,total:items.reduce((n,e)=>n+e.questions.length,0)}
  })
 }

 if(act==='term'){
  valid(typeof p.term==='string'&&p.term.trim()&&p.term.length<=65);
  await root.set({term:p.term.trim()},{merge:true});return {ok:true}
 }
 if(act==='student'){
  const student=validateStudent(p.student);
  const provision=p.password;
  valid(typeof provision==='string'&&provision.length>=12&&provision.length<=80);
  const a=getAuth();let created;
  try{created=await a.createUser({displayName:student.name,email:student.email,password:provision})}
  catch(err){if(err.code==='auth/email-already-exists')throw new HttpsError('already-exists','Account exists');throw new HttpsError('invalid-argument','Check profile')}
  try{await users.doc(created.uid).create(student)}
  catch{await a.deleteUser(created.uid).catch(()=>{});throw new HttpsError('internal','Could not create membership')}
  return {ok:true}
 }
 if(act==='account'){
  valid(typeof p.uid==='string'&&/^[\w-]{1,128}$/.test(p.uid));
  const ref=users.doc(p.uid),old=(await ref.get()).data();
  if(old?.role!=='student')deny();
  const student=validateStudent(p.student), disabled=p.disabled===true;
  const changes={displayName:student.name,email:student.email,disabled};
  if(p.password){
   valid(typeof p.password==='string'&&p.password.length>=12&&p.password.length<=80);
   changes.password=p.password
  }
  // Block membership throughout an Auth update. Fail closed if either service is unavailable.
  await ref.update({disabled:true});
  try{await getAuth().updateUser(p.uid,changes)}
  catch(err){await ref.update({disabled:!!old.disabled});throw new HttpsError(err.code==='auth/email-already-exists'?'already-exists':'invalid-argument','Invalid account')}
  await ref.set({...student,disabled});return {ok:true}
 }
 if(act==='grade'||act==='resetAttempt'){
  valid(typeof p.uid==='string'&&/^[\w-]{1,128}$/.test(p.uid));
  const ref=attempts.doc(idOf(p.id)+'_'+p.uid);
  return db.runTransaction(async tx=>{
   const t=(await tx.get(ref)).data();if(!t?.submitted||t.uid!==p.uid||t.submitted!==p.submitted)fail();
   const full=t.snapshot?.points||(await tx.get(papers.doc(t.id))).data()?.points;
   valid(typeof p.reason==='string'&&p.reason.trim()&&p.reason.length<=200);
   const at=Date.now(),log=root.collection('history').doc();
   const entry={by:uid,at,action:act,reason:p.reason.trim(),id:t.id,uid:p.uid,before:t.score};
   if(act==='resetAttempt'){
    tx.set(log,{...entry,previous:t});tx.delete(ref)
   }else{
    valid(Number.isFinite(p.score)&&p.score>=0&&p.score<=full);
    const score=Math.round(p.score*100)/100;
    tx.set(log,{...entry,after:score});tx.update(ref,{score})
   }
   return {ok:true}
  })
 }
 if(act==='paper'){
  const doc=await papers.doc(idOf(p.id)).get();if(!doc.exists)fail();
  return doc.data()
 }
 if(['edit','toggle','archive','publish'].includes(act)){
  const existing=act!=='publish',ref=existing?papers.doc(idOf(p.id)):papers.doc();
  return db.runTransaction(async tx=>{
   const old=existing?(await tx.get(ref)).data():null;
   if(existing&&(!old||(p.revision!=null&&p.revision!==(old.revision||1))))fail();
   const revision=(old?.revision||0)+1;
   if(act==='archive'){
    if(old.open)fail();
    tx.update(ref,{archived:!old.archived,revision});return {ok:true}
   }
   if(old?.archived)fail();
   if(act==='toggle'){
    if(!old.open)validateExam(old);
    tx.update(ref,{open:!old.open,revision});return {ok:true}
   }
   if(old?.open)fail();
   const open=p.open===true,exam=validateExam(p.exam,!open);
   tx.set(ref,{...exam,revision,id:ref.id,open,created:old?.created||Date.now(),createdBy:old?.createdBy||uid});
   return {ok:true,id:ref.id}
  })
 }
 deny()
}
async function handle(request){
 const uid=request.auth?.uid;if(!uid)throw new HttpsError('unauthenticated','Sign in first');
 const membership=await users.doc(uid).get(), member=membership.data();
 if(!member||member.disabled===true||!['teacher','student'].includes(member.role))deny();
 const who=profile(member),teacher=who.role==='teacher';
 const p=request.data||{},act=p.action;
 if(act==='dashboard')return dashboard(uid,who);
 if(teacher)return manage(uid,act,p);
 if(!['start','save','finish'].includes(act))deny();
 const id=idOf(p.id),paperRef=papers.doc(id);
 const attemptRef=attempts.doc(id+'_'+uid);
 return db.runTransaction(async tx=>{
  const [ex,old]=await Promise.all([tx.get(paperRef),tx.get(attemptRef)]);
  if(!ex.exists)fail();
  const exam=ex.data(),now=Date.now();
  if(!exam.rooms?.includes(who.room)||exam.archived)deny();
  if(!old.exists&&(act!=='start'||!exam.open))fail();
  const previous=old.exists?old.data():newAttempt(exam,who,uid,now);
  if(previous.uid!==uid||previous.id!==id)deny();
  const attempt=evaluate(exam,previous,now,act,p.answers);
  if(!old.exists||attempt.submitted&&!previous.submitted||act==='save'&&!previous.submitted)tx.set(attemptRef,attempt);
  if(attempt.submitted||act!=='start')return {submitted:!!attempt.submitted,now};
  return {questions:withoutKey(attempt.snapshot||exam),start:attempt.start,end:attempt.end,answers:attempt.answers,now}
 })
}
exports.finalExamApi=onCall({region:'asia-southeast1',maxInstances:10,timeoutSeconds:60},async request=>{
 try{return await handle(request)}
 catch(e){
   if(e instanceof HttpsError)throw e;
   if(e.message==='invalid-argument')throw new HttpsError('invalid-argument','Invalid input');
   throw new HttpsError('internal','Unable to complete exam operation')
 }
});
