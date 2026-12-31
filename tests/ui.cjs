const vm = require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const files=['config','icons','demo','offline','api','app'];
const content=files.map(f=>fs.readFileSync('dist/'+f+'.js','utf8')).join('\n');
const data={},nodes={},events={};
function stub(k){return nodes[k]??={classList:{add(){},remove(){}},style:{},textContent:'',innerHTML:'',open:false,showModal(){this.open=true},close(){this.open=false},parentElement:{classList:{add(){}}}}}
const scope={console,localStorage:{getItem:k=>data[k],removeItem:k=>delete data[k],setItem:(k,v)=>data[k]=v},assert,document:{querySelector:stub,body:stub('body'),addEventListener:(e,f)=>events[e]=f},setInterval:()=>{},setTimeout:()=>{},clearTimeout:()=>{},addEventListener:()=>{},scrollTo(){},URL,Blob};
scope.FormData=class{constructor(el){this.values=el.values;this.values??={}}get(k){return this.values[k]??null}getAll(k){return this.values[k]||[]}entries(){return Object.entries(this.values)}};
Object.assign(scope,{events,stub,URLSearchParams});scope.crypto=require('node:crypto').webcrypto;scope.window=scope;vm.createContext(scope);
const check=`
(async()=>{

 login();assert(main.innerHTML.includes('teacher'));assert(main.innerHTML.includes('student'));
 await action('portal','teacher');await enter({});assert(teacher(),main.innerHTML.slice(-280));
 assert.equal(exams.length,8);assert.equal(new Set(exams.flatMap(e=>e.rooms)).size,6);
 assert.equal(exams.flatMap(e=>e.rooms).length,12);assert(exams.every(e=>!e.open&&!e.count));
 assert.equal(home.students.length,6);assert(home.students.every(s=>s.uid));
 await action('nav','students');await action('student','demo0');assert(dlg.open);closeDlg();
 const send=async(id,values,mode='')=>{
  let target=stub('#'+id);Object.assign(target,{id,values,reset(){}});
  events.submit({preventDefault(){},target,submitter:{value:mode}});
  for(let i=0;i<150&&busy;i++)await Promise.resolve();
  assert(!busy);assert(!dlg.open||!$('#accountError').textContent,$('#accountError').textContent||'dialog error')
 };
 await action('student');await send('provision',{name:'ทดสอบบัญชี',number:'17',room:GROUPS[5],email:'demo-test@example.invalid'});
 assert.equal(home.students.length,7);const stud=home.students.find(s=>s.number==='17');assert(stud?.uid);
 await action('student',stud.uid);await send('provision',{...stud,name:'ทดสอบการแก้ไข',disabled:'on'});
 assert(home.students.find(s=>s.uid===stud.uid).disabled);assert(!demoStore.roster().some(s=>s.uid===stud.uid));
 await action('nav','lobby');const id=exams[0].id;
 await action('edit',id);assert(main.innerHTML.includes('name="rooms"'));assert(!main.innerHTML.includes('undefined'));
 const values={title:draft.title,code:draft.code,rooms:draft.rooms,minutes:1,points:10,icon:0};
 $('#editor').values=values;await action('sample');assert.equal(draft.questions.length,2);
 await action('remove','1');assert.equal(draft.questions.length,1);
 await send('editor',{...values,q0:'test',q0c0:'a',q0c1:'b',q0c2:'c',q0c3:'d',correct0:'2'},'open');
 assert(getExam(id).open,dlg.innerHTML.slice(0,200));assert.equal(page,'lobby');

 await action('logout');assert(!who);await action('portal','student');await enter({uid:'demo0'});
 assert.equal(who.role,'student');assert.equal(exams.length,2);assert.equal(home.students.length,0);
 assert(!header.innerHTML.includes('จัดการข้อสอบ'));assert(!main.innerHTML.includes('data-act="edit"'));assert(!main.innerHTML.includes('undefined'));
 await action('info',id);assert(dlg.open);await action('start',id);
 assert(!('correct' in run.questions[0]));await action('pick','2');await run.saveQueue;assert(!run.failed);
 await action('pause');await action('start',id);assert.equal(run.answers[0],2);
 await action('review');await action('finish');assert.equal(resultFor(id).score,10);
 await action('scores');assert(!main.innerHTML.includes('data-act="csv"'));await action('logout');
 await action('portal','student');await enter({uid:'demo5'});assert.equal(exams.length,2);assert.equal(results.length,0);assert(!getExam(id));
 await action('logout');await action('portal','teacher');await enter({});await action('report',id);
 assert(main.innerHTML.includes('data-act="adjust"'));assert(main.innerHTML.includes('demo0')===false);
 await action('adjust','0');assert(dlg.open);closeDlg();assert.equal(results[0].score,10);
 await action('adjust','0');await send('grade',{row:'0',score:'8',reason:'ทดสอบ'});assert.equal(results[0].score,8);
 await action('retake','0');await send('grade',{row:'0',reset:'yes',reason:'ทดสอบ'});assert.equal(results.length,0);
 await action('nav','lobby');await action('term');await send('termForm',{term:'ทดสอบภาคเรียน'});assert.equal(home.term,'ทดสอบภาคเรียน');
 console.log('OK: 8 courses, 6 groups, 12 mappings, portal, class filter, edit, autosave, resume, grade, private result, teacher view')
})()\n`;
vm.runInContext(content.replace(/boot\(\)\s*$/,'' )+'\n'+check,scope,{filename:'demo-test.js'}).catch(e=>{console.error(e);process.exitCode=1})
