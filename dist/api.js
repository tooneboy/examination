const CFG=window.EXAM_CONFIG, demo=CFG.mode==='demo', storeKey='examroom.th.demo.3';
let role='', firebaseUser, authMod, auth, callable, volatile;
let demoUid='';
function localCall(action,data={}){return demoStore.invoke(demoUid,{action,...data})}
async function initBackend(){
 if(demo)return false;
 if(CFG.mode==='hosting'){const r=await fetch('/__/firebase/init.json',{cache:'no-store'});if(!r.ok)throw Error('ไม่พบการตั้งค่า Firebase Hosting');CFG.firebase=await r.json()}
 if(!['hosting','firebase'].includes(CFG.mode)||!CFG.firebase.apiKey)throw Error('ยังไม่ได้ตั้งค่า Firebase Web App ให้ครบใน config.js');
 const cdn='https://www.gstatic.com/firebasejs/11.10.0/firebase-';
 const [sdk,authLib,fns]=await Promise.all(['app','auth','functions'].map(k=>import(cdn+k+'.js')));
 const app=sdk.initializeApp(CFG.firebase);
 authMod=authLib;auth=authLib.getAuth(app);
 await authLib.setPersistence(auth,authLib.browserSessionPersistence);
 await auth.authStateReady();
 callable=fns.httpsCallable(fns.getFunctions(app,CFG.region),'finalExamApi',{timeout:25000});
 return !!auth.currentUser
}
async function api(action,data={}){
 try{if(demo)return await localCall(action,data);
 return (await callable({action,...data})).data}
 catch(e){
  const messages={'functions/already-exists':'มีบัญชีนี้แล้ว โปรดตรวจสอบอีเมล','functions/permission-denied':'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งาน กรุณาติดต่อครูผู้สอน','functions/unauthenticated':'กรุณาเข้าสู่ระบบอีกครั้ง','functions/not-found':'ไม่พบข้อมูลหรือยังไม่ได้เปิดใช้ฟังก์ชันสอบ','functions/failed-precondition':'ตรวจสอบสถานะการสอบ เวลา คะแนน และจำนวนคำถาม แล้วอัปเดตข้อมูลอีกครั้ง','functions/invalid-argument':'กรุณาตรวจสอบข้อมูลและตัวเลือกอีกครั้ง'};
  if(e.message==='invalid-argument')throw Error('ตรวจสอบห้องเรียน เวลา คะแนน และตัวเลือกที่ไม่ซ้ำกัน');
  throw Error(messages[e.code]||'ติดต่อระบบสอบไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง')
 }
}
