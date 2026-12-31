// Local simulation only. Production uses authenticated Firebase functions.
const demoStore=(()=>{
 const prefix='nrtechExam/final-v1',pool=prefix+'/members/';
 let memory,stored=true;
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[n%62]).join('');
 function seed(){
  const state={[pool+'teacher']:{name:'ครูผู้สอน',room:'ผู้ดูแลระบบ',role:'teacher'}};
  GROUPS.forEach((room,k)=>{state[pool+'demo'+k]={name:'นักเรียนทดลอง '+(k+1),room,number:'1',role:'student',email:'student'+(k+1)+'@example.invalid'}});
  return state
 }
 function read(){
  try{const data=localStorage.getItem(storeKey);if(data)return JSON.parse(data)}catch{stored=false}
  return memory??=seed()
 }
 function write(data){
  memory=data;try{localStorage.setItem(storeKey,JSON.stringify(data))}catch{stored=false;try{localStorage.removeItem(storeKey)}catch{}}
 }
 function roster(){return Object.entries(read()).filter(([k,s])=>k.startsWith(pool)&&s.role==='student'&&!s.disabled).map(([k,s])=>({...s,uid:k.slice(pool.length)}))}
 async function invoke(uid,data){
  const state=JSON.parse(JSON.stringify(read()));
  function doc(key){
   const ref={key,id:key.split('/').pop(),collection:k=>collection(key+'/'+k),
    get:async()=>({id:ref.id,ref,exists:!!state[key],data:()=>state[key]}),
    create:async v=>{if(state[key])throw Error('exists');state[key]=v},
    set:async(v,opts)=>{state[key]=opts?.merge?{...state[key],...v}:v},
    update:async v=>{state[key]={...state[key],...v}}};
   return ref
  }
  function collection(path){
   const query=(pred,sort)=>({get:async()=>{
    let keys=Object.keys(state).filter(k=>k.split('/').slice(0,-1).join('/')===path&&pred(state[k]));
    if(sort)keys.sort((x,y)=>state[y][sort]-state[x][sort]);
    return {docs:await Promise.all(keys.map(k=>doc(k).get()))}
   }});
   return {doc:(k=id())=>doc(path+'/'+k),...query(()=>true),
    where:(k,op,v)=>query(d=>op==='array-contains'?d[k]?.includes(v):d[k]===v),orderBy:k=>query(()=>true,k)}
  }
  const db={collection,runTransaction:fn=>fn({get:r=>r.get(),set:(r,d)=>state[r.key]=d,delete:r=>delete state[r.key],update:(r,d)=>state[r.key]={...state[r.key],...d}})};
  const check=(email,uid)=>{if(Object.entries(state).some(([k,s])=>k.startsWith(pool)&&k!==pool+uid&&s.email===email))throw Object.assign(Error(),{code:'auth/email-already-exists'})};
  const auth={createUser:async d=>{check(d.email);return {uid:id()}},updateUser:async(u,d)=>check(d.email,u),deleteUser:async()=>{}};
  const result=await demoHandler(db,auth,{auth:{uid},data});write(state);return JSON.parse(JSON.stringify(result))
 }
 return {invoke,roster,get stored(){return stored},reset:()=>write(seed())}
})();
