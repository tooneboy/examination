'use strict';
function valid(ok){if(!ok)throw new Error('invalid-argument')}
function clean(value,max){
 valid(typeof value==='string'&&value.trim().length>0&&value.length<=max);
 return value.trim()
}
function num(value,min,max){valid(Number.isInteger(value)&&value>=min&&value<=max);return value}
function validateExam(raw,draft=false){
 valid(raw&&Array.isArray(raw.questions)&&raw.questions.length>=(draft?0:1)&&raw.questions.length<=80);
 const title=clean(raw.title,90),code=clean(raw.code,24);
 valid(Array.isArray(raw.rooms)&&raw.rooms.length>0&&raw.rooms.length<=30);
 const rooms=[...new Set(raw.rooms.map(v=>clean(v,100)))];
 const questions=raw.questions.map(q=>{
  valid(q&&Array.isArray(q.choices)&&q.choices.length===4);
  const choices=q.choices.map(c=>clean(c,300));valid(new Set(choices).size===4);
  return {prompt:clean(q.prompt,800),choices,correct:num(q.correct,0,3)}
 });
 return {title,code,rooms,minutes:draft&&!raw.minutes?null:num(raw.minutes,1,300),points:draft&&!raw.points?null:num(raw.points,1,1000),icon:num(raw.icon,0,8),questions}
}
function validateStudent(raw){
 valid(raw);
 const email=clean(raw.email,150).toLowerCase();valid(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
 return {name:clean(raw.name,80),room:clean(raw.room,100),number:String(num(+raw.number,1,999)),role:'student',email}
}
function examInfo(e){
 return {rooms:e.rooms||[],revision:e.revision||1,archived:!!e.archived,id:e.id,title:e.title,code:e.code,count:e.questions.length,points:e.points,minutes:e.minutes,icon:e.icon,open:e.open}
}
function withoutKey(e){return e.questions.map(({prompt,choices})=>({prompt,choices}))}
function newAttempt(e,user,uid,now){
 return {snapshot:{questions:e.questions,points:e.points},uid,id:e.id,start:now,end:now+e.minutes*60000,answers:e.questions.map(()=>null),submitted:0,score:null,room:user.room,name:user.name,number:user.number}
}
function evaluate(e,t,now,action,answers){
 e=t.snapshot||e;
 if(t.submitted)return t;
 const expired=now>=t.end;
 const next={...t};
 if(!expired&&['save','finish'].includes(action)){
  valid(Array.isArray(answers)&&answers.length===e.questions.length&&answers.every(x=>x===null||(Number.isInteger(x)&&x>=0&&x<4)));
  next.answers=answers.slice()
 }
 if(expired||action==='finish'){
  next.submitted=Math.min(now,t.end);
  const correct=e.questions.filter((q,k)=>q.correct===next.answers[k]).length;
  next.score=Math.round(100*correct*e.points/e.questions.length)/100
 }
 return next
}
function outcome(t){const {id,name,room,number,start,end,score,submitted}=t;return {id,name,room,number,start,end,score,submitted,points:t.snapshot?.points||null}}
module.exports={valid,validateStudent,validateExam,examInfo,newAttempt,evaluate,outcome,withoutKey};
