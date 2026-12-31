'use strict';
// Lightweight in-memory test of the actual onCall handler. No credentials or network.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {mock}=require('node:test'),Module=require('node:module'),clock=Date.now;
let millis=Date.now();
Date.now=()=>millis;
const store=new Map(),userPool=new Map();
let next=0;
function col(path){
 const c={
  doc(k){const id=k||String(++next).padStart(20,'A'),key=path+'/'+id;
   return {key,id,collection:k=>col(key+'/'+k),
    set:async v=>store.set(key,v),update:async v=>store.set(key,{...store.get(key),...v}),get:async()=>({id,exists:store.has(key),ref:c.doc(id),data:()=>structuredClone(store.get(key))}),
    create:async v=>{if(store.has(key))throw Error('exists');store.set(key,structuredClone(v))}}
  },
  async all(pred){const docs=[];for(const k of store.keys()){
   if(k.split('/').slice(0,-1).join('/')===path&&pred(store.get(k)))docs.push(await c.doc(k.split('/').pop()).get())
   }return {docs}
  },
  where:(key,eq,v)=>({get:()=>c.all(r=>eq==='array-contains'?r[key]?.includes(v):r[key]===v)}),
  orderBy:()=>c,get:()=>c.all(()=>true)
 };return c
}
class HttpsError extends Error{constructor(code,m){super(m);this.code=code}}
const db={collection:col,runTransaction:fn=>fn({get:r=>r.get(),delete:r=>store.delete(r.key),set:(r,d)=>store.set(r.key,structuredClone(d)),update:(r,d)=>store.set(r.key,{...store.get(r.key),...d})})};
const stubs={'firebase-admin/app':{initializeApp(){}},'firebase-admin/firestore':{getFirestore:()=>db},
 'firebase-admin/auth':{getAuth:()=>({createUser:async user=>{userPool.set('uidstudent',user);return {uid:'uidstudent'}},deleteUser:async()=>{}})},
 'firebase-functions/v2/https':{onCall:(options,fn)=>fn,HttpsError}};
const loader=Module._load;
Module._load=function(name,...rest){return stubs[name]||loader.call(this,name,...rest)};
const {finalExamApi}=require('../functions/index');
Module._load=loader;
const call=(uid,action,data={})=>finalExamApi({data:{action,...data},auth:uid?{uid}:null});
const exam={title:'ทดสอบ',code:'CS',rooms:['1','2'],minutes:1,points:15,icon:1,questions:[1,2,3].map((correct,k)=>({prompt:'ข้อ '+k,choices:['A','B','C','D'],correct}))};
const member='nrtechExam/final-v1/members/';
store.set(member+'teacher',{name:'ครู',room:'ครู',role:'teacher'});
store.set(member+'second',{name:'B',room:'2',role:'student',number:'2'});
test('access, deadline, server grade and no answer key',async()=>{
 await assert.rejects(call(null,'dashboard'),{code:'unauthenticated'});
 await assert.rejects(call('unknown','dashboard',{role:'teacher'}),{code:'permission-denied'});
 await assert.rejects(call('second','publish',{exam}),{code:'permission-denied'});
 await assert.rejects(call('second','student',{student:{}}),{code:'permission-denied'});
 await assert.rejects(call('teacher','publish',{exam:{...exam,minutes:0},open:true}),{code:'invalid-argument'});
 await call('teacher','student',{student:{name:'A',room:'1',number:1,email:'student@example.invalid',role:'teacher'},password:require('node:crypto').randomUUID()});
 assert.equal(store.get(member+'uidstudent').role,'student');assert(!('password' in store.get(member+'uidstudent')));
 const {id}=await call('teacher','publish',{exam,open:true});
 const d=await call('uidstudent','dashboard');
 assert.equal(d.exams[0].count,3);assert(!JSON.stringify(d).includes('correct'));assert.equal(d.students.length,0);
 const t=await call('uidstudent','start',{id});
 assert.equal(t.end-t.start,60000);assert(!JSON.stringify(t).includes('correct'));
 await assert.rejects(call('uidstudent','finish',{id,answers:[1,2,10]}),{code:'invalid-argument'});
 await call('uidstudent','save',{id,answers:[1,null,null]});
 await call('teacher','toggle',{id});
 await assert.rejects(call('second','start',{id}),{code:'failed-precondition'});
 millis+=1000;
 const resumed=await call('uidstudent','start',{id});assert.equal(resumed.end,t.end);assert.equal(resumed.answers[0],1);
 await call('teacher','toggle',{id});
 await call('second','start',{id});
 await call('second','finish',{id,answers:[1,2,null],score:15,uid:'uidstudent'});
 await call('second','finish',{id,answers:[1,2,3]});
 assert.equal((await call('second','dashboard')).results[0].score,10);
 millis+=61000;
 await call('uidstudent','finish',{id,answers:[1,2,3],score:15,end:millis+100000});
 const first=(await call('uidstudent','dashboard')).results;
 assert.equal(first.length,1);assert.equal(first[0].score,5);assert.equal(first[0].submitted,t.end);assert(!('answers' in first[0]));
 const teacher=await call('teacher','dashboard');assert.equal(teacher.results.length,2);
 await assert.rejects(call('teacher','start',{id}),{code:'permission-denied'});
 await assert.rejects(call('second','toggle',{id}),{code:'permission-denied'});
 await assert.rejects(call('second','start',{id:'bad-id'}),{code:'invalid-argument'});
 store.set(member+'outside',{role:'student',room:'3',name:'C',number:'1'});
 assert.equal((await call('outside','dashboard')).exams.length,0);
 for(const op of ['paper','archive','grade','account','edit','resetAttempt','term','toggle','start']){
  await assert.rejects(call('outside',op,{id,role:'teacher',uid:'uidstudent'}),{code:'permission-denied'})
 }
 assert.equal((await call('teacher','paper',{id})).questions[0].correct,1);
 const row=teacher.results.find(r=>r.uid==='uidstudent');
 await assert.rejects(call('teacher','grade',{...row,score:16,reason:'test'}),{code:'invalid-argument'});
 await call('teacher','grade',{...row,score:7.5,reason:'test'});
 assert.equal((await call('uidstudent','dashboard')).results[0].score,7.5);
 assert.equal((await call('second','dashboard')).results[0].score,10);
 await call('teacher','resetAttempt',{...row,reason:'test'});
 assert.equal((await call('uidstudent','dashboard')).results.length,0);
 const secondTry=await call('uidstudent','start',{id});assert(secondTry.end>t.end);
 await call('teacher','toggle',{id});
 await call('teacher','edit',{id,exam:{...exam,questions:exam.questions.slice(0,1),points:99},open:false});
 assert.equal((await call('uidstudent','start',{id})).questions.length,3);
 await call('uidstudent','finish',{id,answers:[1,2,3]});
 const old=(await call('uidstudent','dashboard')).results[0];assert.equal(old.score,15);assert.equal(old.points,15);
 await call('teacher','archive',{id});assert.equal((await call('second','dashboard')).exams.length,0);
 assert.equal((await call('teacher','dashboard')).results.length,2);
 assert.equal([...store.values()].filter(x=>x.by==='teacher').length,2);
 store.get(member+'outside').disabled=true;await assert.rejects(call('outside','dashboard'),{code:'permission-denied'});
 Date.now=clock;
});
test('teacher-only bulk imports: invalid batches fail, pristine drafts stay closed, no overwrite',async()=>{
 store.clear();
 store.set(member+'instructor',{role:'teacher',name:'Instructor',room:'staff'});
 store.set(member+'learner',{role:'student',name:'Learner',number:'1',room:require('../functions/catalog').GROUPS[0]});
 const {initialPapers}=require('../functions/catalog'),blank=initialPapers();
 const bank={format:'exam-drafts-v1',papers:blank.map(t=>({code:t.code,minutes:45,points:40,questions:Array.from({length:40},(_,k)=>({prompt:t.code+'-'+k,choices:['1','2','3','4'],correct:k%4}))}))};
 const instructor=(a,p)=>call('instructor',a,p);
 const d=await instructor('dashboard');assert.equal(d.exams.length,8);
 await assert.rejects(call('learner','importDrafts',bank),{code:'permission-denied'});
 const bad=structuredClone(bank);bad.papers[6].questions[37].choices[1]='1';
 await assert.rejects(instructor('importDrafts',bad),{code:'invalid-argument'});
 assert((await instructor('dashboard')).exams.every(e=>!e.open&&!e.count));
 assert.equal((await instructor('importDrafts',bank)).total,320);
 await assert.rejects(instructor('importDrafts',bank),{code:'failed-precondition'});
 const d2=await instructor('dashboard');assert(d2.exams.every(e=>e.count===40&&!e.open&&e.revision===2&&e.points===40));
 const learner=await call('learner','dashboard');assert.equal(learner.exams.length,2);
 assert(!JSON.stringify(learner).includes('correct'));assert(!JSON.stringify(learner).includes('prompt'));
 await assert.rejects(call('learner','start',{id:learner.exams[0].id}),{code:'failed-precondition'});
});
