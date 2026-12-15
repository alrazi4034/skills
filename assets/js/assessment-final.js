/* Al-Razi assessment edition. Static UI gating is not authentication or guaranteed form submission. */
'use strict';
const FINAL_TEACHER='razi_assessment_teacher_session_v1', FINAL_STORE='razi_assessment_sheet_v1', FINAL_SPEED_NOTES='razi_assessment_speed_notes_v1';
const FINAL_LOCAL_BANDS=Object.freeze({"5":[1,4,7],"6":[2,5,7],"7":[3,6,8],"8":[4,7,8]});
const FINAL_SUBJECTS={ar:'اللغة العربية',en:'اللغة الإنجليزية',math:'الرياضيات'};
const FINAL_SKILL_NAMES={ar_read:'الفهم والاستيعاب',ar_dict:'الإملاء',ar_listen:'الاستماع',ar_vocab:'المفردات',en_read:'الفهم والاستيعاب بالإنجليزية',en_dict:'الإملاء بالإنجليزية',en_listen:'الاستماع بالإنجليزية',en_vocab:'المفردات بالإنجليزية',math_ops:'الأعداد والعمليات',math_word:'المسائل الكلامية',math_speed:'سرعة الحساب'};
function finalStudentPin(){const s=window.RAZI_FORM_INFO?.studentResultPin;return typeof s==='string'&&/^\d{4}$/u.test(s.trim())?s.trim():'4034';}
async function finalTeacherPinMatches(pin){
 const override=window.RAZI_FORM_INFO?.teacherEntryPin;
 if(override!==undefined&&override!==''){
  const v=String(override).trim();if(!/^\d{4,12}$/u.test(v)||v===finalStudentPin())throw Error('config');return pin===v;
 }
 if(!crypto.subtle)throw Error('https');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('razi-static-entry-v1:'+pin));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')===EXISTING_TEACHER_PIN_CHECK;
}
const plainObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const bounded=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const whole=(x,a=0,b=1e9)=>Number.isInteger(x)&&bounded(x,a,b);
const sized=(s,a=0,b=360)=>typeof s==='string'&&s.length>=a&&s.length<=b;
const dayValid=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const finalState={subject:'all',cls:'all',focus:null,notice:'',studentViewing:new Map(),tab:'classes',rating:'all',query:''};
const FINAL_LOCAL_NOTE='الروبريك المحلي لمدرسة الرازي. التصنيف يوجّه الدعم ولا يغيّر نتيجة القياس أو يمثّل معيارًا وطنيًا أو دوليًا.';
const FINAL_AGGREGATE_NOTE='التقدير العام لتوجيه الدعم، وليس مستوى مقاسًا للمادة. يظهر عند قياس كل المهارات الأساسية، ويأخذ أدنى تقدير بينها مع أسماء المهارات التي حدّدته. سرعة الحساب منفصلة.';
function finalLocalRank(value,grade,edition){const b=FINAL_LOCAL_BANDS[grade];return edition!==13||!b||!whole(value,0,9)?null:value>=b[2]?3:value>=b[1]?2:value>b[0]?1:0;}
function finalExpected(grade){return FINAL_LOCAL_BANDS[grade]?.[1]??null;}
function finalWesternText(s){return String(s).replace(/[\u0660-\u0669\u06f0-\u06f9]/gu,n=>String(n.charCodeAt(0)&15));}
function finalWesternize(root){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.closest('textarea,script,style'))continue;const s=finalWesternText(n.data);if(s!==n.data)n.data=s;}}
function finalWatchWestern(){const root=document.querySelector('#app');if(!root)return;new MutationObserver(entries=>{for(const e of entries)if(e.type==='characterData'){const n=e.target;if(!n.parentElement?.closest('textarea,script,style')){const s=finalWesternText(n.data);if(s!==n.data)n.data=s;}}else for(const n of e.addedNodes){if(n.nodeType===Node.ELEMENT_NODE)finalWesternize(n);else if(n.nodeType===Node.TEXT_NODE&&!n.parentElement?.closest('textarea,script,style')){const s=finalWesternText(n.data);if(s!==n.data)n.data=s;}}}).observe(root,{subtree:true,childList:true,characterData:true});}

function finalName(s){return String(s??'').normalize('NFC').replace(/[|\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();}
function finalTeacherOn(){try{return !session&&sessionStorage.getItem(FINAL_TEACHER)==='1';}catch{return false;}}
function finalTeacherSet(on){try{on?sessionStorage.setItem(FINAL_TEACHER,'1'):sessionStorage.removeItem(FINAL_TEACHER);}catch{}}
function finalButton(text,action,kind=''){const b=el('button',{cls:'btn '+kind,type:'button',text});b.onclick=action;return b;}
function finalLoginLinks(card){
 const rail=el('footer',{cls:'assessment-login-links'},el('a',{href:'rubric.html',text:'الاطلاع على الروبريك المختصر'}),finalButton('دخول المعلّم',()=>{session=null;chosenSubject=null;screen='teacherGate';render();},'assessment-teacher-link'));card.append(rail);
}
function finalGate(root){
 if(screen!=='teacherGate'){finalTeacherSet(false);screen='login';renderLogin(root);return;}
 const card=el('section',{cls:'main-card gate-card assessment-teacher-gate'},el('h2',{text:'دخول المعلّم'}));const message=el('p',{cls:'note',role:'status'}),label=el('label',{for:'assessment-teacher-pin',text:'رمز دخول المعلّم'}),pin=el('input',{type:'password',inputmode:'numeric',autocomplete:'off',id:'assessment-teacher-pin',dir:'ltr'}),f=el('form',{},label,pin,el('button',{cls:'btn mt',type:'submit',text:'دخول'}),message);
 f.onsubmit=async e=>{e.preventDefault();let ok;try{ok=await finalTeacherPinMatches(pin.value.trim());}catch(err){if(f.isConnected)message.textContent=err.message==='config'?'راجع إعداد رمز المعلّم في ملف «معلومات».':'افتح الموقع عبر رابط HTTPS الآمن للمعلّم.';return;}if(!f.isConnected)return;if(!ok){message.textContent='الرمز غير صحيح.';pin.value='';pin.focus();return;}session=null;chosenSubject=null;finalState.focus=null;finalTeacherSet(true);go('report','teacher');};
 card.append(f,finalButton('العودة لاختيار الصف والاسم',()=>{finalTeacherSet(false);screen='login';render();},'ghost'));root.append(card);
}
function finalRememberStudentView(){
 if(document.body.dataset.page!=='test'||!session||!['home','test','subjectResult','subjectSummary'].includes(screen))return;
 try{sessionStorage.setItem('razi_v13_route',JSON.stringify({page:'test',view:screen,session,subject:chosenSubject,extra:screen==='test'?(testCtx?.skill?.id||null):null}));}catch{}
}
// Larger progress snapshots can outgrow a browser's localStorage limit. Try a lossless
// alternate representation of this SAME record, never deleting unrelated data or evidence.
const FINAL_PROGRESS_PREFIX='RZP1:',FINAL_PROGRESS_CODE_LIMIT=65536,FINAL_PROGRESS_MAX_BYTES=16000000;
function finalCompressProgress(json){
 const bytes=new TextEncoder().encode(json);if(!bytes.length||bytes.length>FINAL_PROGRESS_MAX_BYTES)return null;
 const pairs=new Map(),codes=[];let next=256,w=bytes[0];
 for(let i=1;i<bytes.length;i++){const b=bytes[i],k=w*256+b,v=pairs.get(k);if(v!==undefined){w=v;continue;}codes.push(w);if(next<FINAL_PROGRESS_CODE_LIMIT)pairs.set(k,next++);w=b;}
 codes.push(w);if(FINAL_PROGRESS_PREFIX.length+Math.ceil(codes.length*8/3)>=json.length)return null;
 let binary='';for(let i=0;i<codes.length;i+=4096){const part=[];for(const c of codes.slice(i,i+4096))part.push(c>>>8,c&255);binary+=String.fromCharCode(...part);}
 return FINAL_PROGRESS_PREFIX+btoa(binary);
}
function finalExpandProgress(raw){
 if(!raw.startsWith(FINAL_PROGRESS_PREFIX))return raw;
 const binary=atob(raw.slice(FINAL_PROGRESS_PREFIX.length));if(!binary.length||binary.length%2||binary.length>FINAL_PROGRESS_MAX_BYTES*2)throw Error('progress-codec');
 const prefix=new Uint16Array(FINAL_PROGRESS_CODE_LIMIT),suffix=new Uint8Array(FINAL_PROGRESS_CODE_LIMIT),stack=new Uint8Array(FINAL_PROGRESS_CODE_LIMIT+1);
 let result=new Uint8Array(Math.min(FINAL_PROGRESS_MAX_BYTES,Math.max(1024,binary.length*2))),size=0,next=256,prev=-1,first=0;
 function byte(b){if(size===FINAL_PROGRESS_MAX_BYTES)throw Error('progress-size');if(size===result.length){const buf=new Uint8Array(Math.min(FINAL_PROGRESS_MAX_BYTES,result.length*2));buf.set(result);result=buf;}result[size++]=b;}
 for(let i=0;i<binary.length;i+=2){let code=(binary.charCodeAt(i)<<8)|binary.charCodeAt(i+1),w=code,j=0;
  if(w===next&&prev>=0&&next<FINAL_PROGRESS_CODE_LIMIT){stack[j++]=first;w=prev;}else if(w>=next)throw Error('progress-codec');
  while(w>=256){if(j>=stack.length-1)throw Error('progress-codec');stack[j++]=suffix[w];w=prefix[w];}first=w;stack[j++]=w;while(j)byte(stack[--j]);
  if(prev>=0&&next<FINAL_PROGRESS_CODE_LIMIT){prefix[next]=prev;suffix[next++]=first;}prev=code;
 }
 return new TextDecoder('utf-8',{fatal:true}).decode(result.subarray(0,size));
}
function finalProgressWrite(key,json,prior){
 // Keep compatibility with existing JSON saves unless quota really requires compression.
 try{localStorage.setItem(key,json);return json;}catch(e){if(e?.name!=='QuotaExceededError'&&e?.name!=='NS_ERROR_DOM_QUOTA_REACHED'&&e?.code!==22&&e?.code!==1014)throw e;}
 const compact=finalCompressProgress(json);if(!compact||localStorage.getItem(key)!==prior)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
 if(finalExpandProgress(compact)!==json)throw Error('progress-codec');
 localStorage.setItem(key,compact);return compact;
}
function finalRetryProgress(){
 if(progSourceUnknown){
  // Do not write the empty placeholder produced by a failed initial read.
  loadProg(screen==='test'&&testCtx?.skill?.id==='math_speed');if(!progSourceUnknown&&!progInvalidStored&&!progWriteIssue){screen='home';testCtx=null;render();}else finalShowProgressNotice();return false;
 }
 return saveProg();
}
function finalShowProgressNotice(){
 const root=document.querySelector('#app');if(!root)return;
 root.querySelector('#progress-save-notice')?.remove();if(!session||!progWriteIssue||!['home','test','subjectResult','subjectSummary'].includes(screen))return;
 const cause=progStorageCause==='quota'?'مساحة حفظ المتصفّح ممتلئة.':progStorageCause==='denied'?'المتصفّح لا يسمح بتخزين تقدّم الاختبار الآن.':'تعذّر الوصول إلى مساحة حفظ التقدّم في المتصفّح.';
 const copy={changed:'حُمّل آخر تقدّم محفوظ. لم يُسجَّل التعديل من هذه الشاشة. أغلق أي تبويب آخر للاختبار، ثم تابع من هنا.',io:cause+' اترك الصفحة مفتوحة، ولا تمسح بيانات الموقع. أعد المحاولة قبل المغادرة.',unreadable:'تعذّرت قراءة التقدّم المحفوظ. لم يُستبدل السجلّ؛ راجع المعلّم قبل بدء محاولة جديدة.'};
 const node=el('div',{id:'progress-save-notice',cls:'feedback info',role:'alert'},el('p',{text:copy[progWriteIssue]}));
 if(progWriteIssue==='io')node.append(finalButton('إعادة محاولة الحفظ',()=>{if(finalRetryProgress())render();},'secondary'));
 const card=root.querySelector('.main-card');(card||root).prepend(node);
}
function finalReloadStudentProgress(notice='',force=false){
 if(!session||!['home','test','subjectResult','subjectSummary'].includes(screen)||progWriteIssue==='io'&&!force)return;
 let latest;try{latest=localStorage.getItem(progKey());}catch(err){markProgIssue(err);return;}
 if(!force&&latest===progStorageRaw)return;
 const k=screen==='test'?testCtx?.skill:null;
 loadProg(k?.id==='math_speed');if(notice&&!progWriteIssue)progWriteIssue=notice;
 if(k){const st=skillState(k.id);if(st?.status==='active'||k.type==='speed'&&st?.status==='done'&&st.speedRound)testCtx={skill:k,st};else screen='home';}
 if(screen==='subjectResult'&&!finalAllReady()||screen==='subjectSummary'&&(!chosenSubject||!subjectReady(chosenSubject)))screen='home';
 render();
}
function finalBoot(){
 finalWatchWestern();
 const page=document.body.dataset.page;screen='login';
 if(page==='report'){screen=finalTeacherOn()?'teacher':'teacherGate';render();return;}
 window.addEventListener('beforeunload',e=>{if(!session||!progUnsaved)return;e.preventDefault();e.returnValue='';});
 window.addEventListener('pageshow',e=>{if(e.persisted)finalReloadStudentProgress();});
 window.addEventListener('storage',e=>{if(session&&e.key===progKey()&&screen!=='test')finalReloadStudentProgress();});
 if(page==='test')try{const route=JSON.parse(sessionStorage.getItem('razi_v13_route')||'null');if(route?.page==='test'&&route.session&&(route.subject===null||Object.hasOwn(FINAL_SUBJECTS,route.subject))){
  const found=finalRoster().rows.get(finalRosterKey(route.session.cls,route.session.sid));
  if(found&&finalName(route.session.name)===found.normal){
   session={name:found.name,cls:found.cls,sid:found.sid};chosenSubject=route.subject;loadProg(route.view==='test'&&route.extra==='math_speed');screen='home';
   const sk=skillById(route.extra),st=sk&&skillState(sk.id);
   if(route.view==='test'&&sk&&sk.group===chosenSubject&&sk.type!=='aloud'&&(st?.status==='active'||sk.type==='speed'&&st?.status==='done')){testCtx={skill:sk,st};screen='test';}
   else if(route.view==='subjectResult'&&finalAllReady())screen='subjectResult';
   else if(route.view==='subjectSummary'&&chosenSubject&&subjectReady(chosenSubject))screen='subjectSummary';
  }
 }}catch{}
 render();
}
function finalRosterKey(cls,sid){return JSON.stringify([String(cls),String(sid)]);}
function finalRoster(){
 const rows=new Map(),ambiguous=new Set();for(const cls of classKeys())for(const entry of (Array.isArray(window.PQ_CLASSES[cls])?window.PQ_CLASSES[cls]:[])){
  const p=parseRosterEntry(entry);if(!p.name||!/^\d{1,24}$/.test(String(p.id)))continue;
  const id=finalRosterKey(cls,p.id),normal=finalName(p.name),old=rows.get(id);if(old&&old.normal!==normal){ambiguous.add(id);continue;}if(!old)rows.set(id,{key:id,cls,sid:String(p.id),name:p.name,normal});
 }
 for(const x of ambiguous)rows.delete(x);return {rows,ambiguous:ambiguous.size};
}
function finalForm(g){
 try{const value=window.RAZI_FORM_INFO?.[g];if(typeof value!=='string'||!value.trim())return null;const u=new URL(value.trim());
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['forms.office.com','forms.microsoft.com','forms.cloud.microsoft'].includes(u.hostname)&&u.pathname!=='/'?u.href:null;
 }catch{return null;}
}
function finalSubjectFields(r,g){
 const ks=liveAssessmentSkills(g).filter(k=>k.type!=='speed'),marks=ks.map(k=>Number.isInteger(r.s[k.id])?String(r.s[k.id]):r.s[k.id]==='s'?'s':'_').join('');
 const errors=ks.map(k=>r.s[k.id]===9&&whole(r.m[k.id]?.e,0,100)?String(Math.min(2,r.m[k.id].e)):'_').join('');
 const rounds=g==='math'?minuteRounds(r.m.math_speed):[],speed=g!=='math'?'x':r.s.math_speed==='s'?'s':rounds.map(x=>x.correct.toString(36)).join('_')||'x';
 const fields=[String(r.i),r.d.replaceAll('-',''),marks,errors,speed,rounds[0]?.seconds||0];
 if(g==='math'&&r.s.math_speed!=='s'&&rounds.some(x=>x.countVersion===1))fields.push(rounds.map(x=>x.countVersion===1?'a'+x.submitted.toString(36)+(x.interrupted?'y':'n'):'-').join('_'));
 return fields;
}
function finalPackResult(g,r,fields){
 const h='razi-r-'+g+' | '+finalName(r.n)+' | '+finalName(r.c),body=b64urlEncode(fields.join('.'));return h+' | '+body+'.'+checksum(h+'|'+body);
}
function finalCompact(g){const r=resultPayload();return finalPackResult(g,r,finalSubjectFields(r,g));}
const FINAL_RESULT_GROUPS=Object.freeze(['ar','en','math']);
function finalAllReady(){return !!session&&!!prog&&FINAL_RESULT_GROUPS.every(g=>subjectReady(g))&&(prog.skills.math_speed.status==='skipped'||minuteRounds({mode:'minute',rounds:prog.skills.math_speed.rounds}).length>0);}
function finalAllCode(){
 if(!finalAllReady()||progInvalidStored||progWriteIssue==='io'||!saveProg())return null;
 const r=resultPayload(),parts=FINAL_RESULT_GROUPS.map(g=>finalSubjectFields(r,g).slice(2).join('~')),signature=parts.join('.');
 let d=prog.allResultStamp?.signature===signature&&dayValid(prog.allResultStamp?.date)?prog.allResultStamp.date:null;
 if(!d){d=r.d;prog.allResultStamp={signature,date:d};if(!saveProg())return null;}
 return finalAllEnvelope(r,String(r.i),d.replaceAll('-',''),parts);
}
function finalAllEnvelope(r,sid,date,parts){
 const n=finalName(r.n),c=finalName(r.c),head='RAZI-C2-ALL | '+n+' | '+c;
 // Keep an Arabic name from reversing the visual order of a section such as 7-2.
 const display='RAZI-C2-ALL | \u2067'+n+'\u2069 | \u2066'+c+'\u2069';
 const labels=['AR','EN','MATH'],rows=parts.map((part,i)=>labels[i]+' | '+b64urlEncode((i===0?sid+'.'+date+'.':'')+part));
 const block=[head,...rows].join('\n');return [display,...rows].join('\n')+'.'+checksum(block);
}
function finalAllDecode(code){
 const rows=String(code).trim().split(/\r?\n/u).map(v=>v.trim());if(rows.length!==4)return null;
 const h=rows[0].match(/^RAZI-C2-ALL\s*\|\s*([^|\n]{1,150})\s*\|\s*([^|\n]{1,48})$/u),a=rows[1].match(/^AR\s*\|\s*([A-Za-z0-9_-]{4,180})$/u),e=rows[2].match(/^EN\s*\|\s*([A-Za-z0-9_-]{4,120})$/u),m=rows[3].match(/^MATH\s*\|\s*([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{2})$/u);if(!h||!a||!e||!m)return null;
 const n=finalName(h[1]),c=finalName(h[2]),block=['RAZI-C2-ALL | '+n+' | '+c,'AR | '+a[1],'EN | '+e[1],'MATH | '+m[1]].join('\n');if(checksum(block)!==m[2])return null;
 try{
  const ar=b64urlDecode(a[1]).split('.');if(ar.length!==3)return null;
  const [sid,date,arPart]=ar,parts=[arPart,b64urlDecode(e[1]),b64urlDecode(m[1])];
  const results=FINAL_RESULT_GROUPS.map((g,i)=>finalDecode(finalPackResult(g,{n,c},[sid,date,...parts[i].split('~')])));
  if(results.some(x=>!x)||results.some((x,i)=>liveAssessmentSkills(FINAL_RESULT_GROUPS[i]).some(k=>k.type==='speed'?x.s[k.id]!=='s'&&!x.m[k.id]?.rounds?.length:x.s[k.id]===null)))return null;
  return results;
 }catch{return null;}
}
function finalAllAction(card){
 const complete=FINAL_RESULT_GROUPS.filter(g=>subjectReady(g)).length,ready=finalAllReady();
 const btn=finalButton('النتائج العامة',()=>{if(!finalAllReady())return;screen='subjectResult';render();},'big mt final-all-code');btn.disabled=!ready;
 card.append(btn);
 if(!ready)card.append(el('p',{cls:'note',text:complete===3?'أكمل جولة سرعة الحساب أو تخطَّها لفتح النتائج العامة.':'تظهر النتائج العامة وكود واحد بعد انتهاء المواد الثلاث. المواد المنتهية: '+complete+' من 3.'}));
}
function finalSubjectAction(card,g){
 const btn=finalButton('نتيجة هذه المادة',()=>{if(!subjectReady(g))return;screen='subjectSummary';render();},'secondary mt final-subject-summary');btn.disabled=!subjectReady(g);card.append(btn);
 if(btn.disabled)card.append(el('p',{cls:'note',text:'يتاح ملخّص هذه المادة بعد إنهاء مهاراتها.'}));
}
function finalDecorate(root){
 const card=root.querySelector('.main-card');if(!card)return;
 if(screen==='login'&&card.matches('.student-entry-card')&&card.querySelector('.student-welcome')){
  const pair=el('div',{cls:'razi-welcome-pair'}),art=el('aside',{cls:'razi-welcome-art','aria-hidden':'true'},el('img',{src:'assets/img/assessment-welcome.svg',alt:'',width:'460',height:'375'}),el('p',{text:'القراءة · الاستماع · الحساب'}));
  card.before(pair);pair.append(card,art);return;
 }
 const title=card.querySelector(':scope > h2, :scope > .test-head > h2');if(title){title.classList.add('razi-decor-heading');}
}
function finalDecode(line){
 const m=String(line).trim().match(/^razi-r-(ar|en|math)\s*\|\s*([^|\n]{1,150})\s*\|\s*([^|\n]{1,48})\s*\|\s*([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{2})$/u);if(!m)return null;
 const [,g,name,cls,body,check]=m,h='razi-r-'+g+' | '+finalName(name)+' | '+finalName(cls),keys=liveAssessmentSkills(g).filter(k=>k.type!=='speed');if(!gradeOf(cls)||checksum(h+'|'+body)!==check)return null;
 try{
  const x=b64urlDecode(body).split('.');if(x.length!==6&&(x.length!==7||g!=='math'))return null;
  const [sid,date,marks,extra,speed,seconds,counts]=x;if(!/^\d{1,24}$/.test(sid)||!/^20\d{6}$/.test(date)||!new RegExp('^[0-9s_]{'+keys.length+'}$').test(marks)||!new RegExp('^[012_]{'+keys.length+'}$').test(extra))return null;
  const d=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6);if(!dayValid(d))return null;
  const s={},meta={};keys.forEach((k,i)=>{s[k.id]=marks[i]==='s'?'s':marks[i]==='_'?null:+marks[i];if(marks[i]==='9'&&extra[i]!=='_')meta[k.id]={e:+extra[i]};});
  if(g!=='math'&&(speed!=='x'||seconds!=='0'))return null;
  if(g==='math'){
   if(counts!==undefined&&(speed==='x'||speed==='s'||seconds!=='60'))return null;
   if(speed==='s'&&seconds==='0')s.math_speed='s';else if(speed==='x'&&seconds==='0')s.math_speed=null;else{
    if(!/^[0-9a-z]{1,4}(?:_[0-9a-z]{1,4}){0,2}$/.test(speed)||!['60','90'].includes(seconds))return null;
    const scores=speed.split('_').map(x=>parseInt(x,36));if(scores.some(x=>x>6000)||seconds==='90'&&scores.length>2)return null;
    const rounds=scores.map(correct=>({correct,seconds:+seconds}));
    if(counts!==undefined){const tokens=counts.split('_');if(tokens.length!==rounds.length||tokens.every(t=>t==='-'))return null;
     for(const [i,t] of tokens.entries()){if(t==='-')continue;const v=t.match(/^a([0-9a-z]{1,4})([yn])$/);if(!v)return null;const submitted=parseInt(v[1],36);
      if(!whole(submitted,rounds[i].correct,6000))return null;Object.assign(rounds[i],{countVersion:1,submitted,interrupted:v[2]==='y'});
     }
    }
    s.math_speed=null;meta.math_speed={mode:'minute',pool:'basic-v1',rounds};
   }
  }
  return {v:1,r:13,n:finalName(name),c:finalName(cls),i:sid,d,s,m:meta,subjectGroup:g};
 }catch{return null;}
}
function finalStudentSummaryContent(groups){
 const r=resultPayload(),sections=[],grade=gradeOf(session.cls);
 for(const g of groups){const cards=el('div',{cls:'assessment-student-skills'});
  for(const k of liveAssessmentSkills(g)){
   const x=finalMeasurement({status:'current',snapshot:r},k,session.cls),value=finalMeasurementText(x),card=el('section',{cls:'assessment-profile-skill'},el('h5',{text:FINAL_SKILL_NAMES[k.id]}),el('p',{cls:'note',text:value}));
   card.append(finalScale(x,grade?finalExpected(grade):null,k));if(k.type==='speed'){const rows=minuteRounds(r.m?.[k.id]);card.append(el('p',{cls:'note',text:finalTimedWords(x)}));if(rows.length&&['timed','provisional'].includes(x.type))card.append(finalTimedAttempts(rows));}cards.append(card);
  }
  sections.push(el('section',{cls:'final-student-subject'},el('h4',{text:FINAL_SUBJECTS[g]}),cards));
 }
 return [...sections,el('p',{cls:'note',text:'الفارق بخطوات على مستويات هذا الاختبار، وليس نسبةً من التعلم. يراجع المعلّم تفسير الدليل والتقرير التفصيلي.'})];
}
function finalStudentSubjectSummary(root){
 const g=chosenSubject;if(!session||!g||!subjectReady(g)){screen=session?'home':'login';render();return;}
 const panel=el('main',{cls:'main-card subject-home final-subject-result'},el('h2',{text:'نتيجة '+FINAL_SUBJECTS[g]}),el('p',{cls:'note',text:'ملخّص لهذه المادة فقط. يُسلَّم كود واحد من النتائج العامة بعد انتهاء المواد الثلاث.'}));root.append(panel);
 const out=el('div',{cls:'assessment-student-summary'});
 if(progInvalidStored||!saveProg())panel.append(el('p',{cls:'note',text:'يتاح الملخّص بعد التحقق من حفظ التقدّم.'}));
 else{
  const pin=el('input',{id:'subject-summary-pin',type:'password',inputmode:'numeric',maxlength:'4',autocomplete:'off',dir:'ltr'}),status=el('p',{cls:'note',role:'status'}),form=el('form',{cls:'assessment-subject-unlock'},el('label',{for:'subject-summary-pin',text:'رمز الاطلاع على النتيجة'}),pin,el('button',{type:'submit',cls:'btn',text:'عرض ملخّص المادة'}),status);
  form.onsubmit=e=>{e.preventDefault();if(pin.value.trim()!==finalStudentPin()){status.textContent='رمز الاطلاع غير صحيح.';pin.value='';out.replaceChildren();return;}status.textContent='';out.replaceChildren(...finalStudentSummaryContent([g]));};panel.append(form);
 }
 panel.append(out,finalButton('العودة إلى المادة',()=>{screen='home';render();},'ghost'));
}
function finalStudentResult(root){
 if(!finalAllReady()){screen=session?'home':'login';render();return;}
 const code=finalAllCode();
 if(!code){root.append(el('section',{cls:'main-card'},el('p',{text:'يظهر كود النتيجة بعد التحقق من حفظ التقدّم.'}),finalButton('العودة إلى المواد',()=>{chosenSubject=null;screen='home';render();},'ghost')));return;}
 const url=finalForm('all'),panel=el('main',{cls:'main-card subject-home final-student-result'},el('h2',{text:'تسليم نتائج المواد الثلاث'}),el('p',{},session.name+' | الصف ',el('bdi',{dir:'ltr',text:session.cls})));root.append(panel);
 const status=el('p',{cls:'note',role:'status'}),field=el('textarea',{cls:'subject-result-code',readonly:'',rows:'4',wrap:'off',dir:'ltr','aria-label':'كود تسليم نتائج المواد الثلاث'});field.value=code;
 const memoKey=JSON.stringify([session.sid,session.cls,code,url]),state=finalState.studentViewing.get(memoKey)||{};finalState.studentViewing.set(memoKey,state);
 const sequence=el('ol',{cls:'student-result-steps','aria-label':'خطوات تسليم النتيجة'},...(url?['انسخ الكود','ألصقه في النموذج وأرسله مرة واحدة','عُد هنا واعرض ملخّصك']:['انسخ الكود كاملًا','أرسله مرة واحدة عبر القناة المدرسية المعتمدة']).map((t,i)=>el('li',{},el('span',{'aria-hidden':'true',text:['1','2','3'][i]}),el('strong',{text:t}))));
 panel.append(sequence,el('p',{cls:'note',text:'رمز مدرسة الرازي، ثم الاسم والصف، وتحته سطر لكل مادة. انسخ الأسطر الأربعة معًا.'}),field,finalButton('نسخ كود النتيجة الموحّد',async()=>{try{await navigator.clipboard.writeText(code);status.textContent='نُسخ الكود.';}catch{field.focus();field.select();status.textContent='الكود محدّد. انسخه من جهازك.';}}),status);
 if(!url)panel.append(el('p',{cls:'note',text:'لم يُضبط رابط التسليم الموحّد بعد. احتفظ بالكود وأرسله مرة واحدة عبر القناة المدرسية التي يحدّدها المعلّم. يتاح الاطلاع هنا بعد ضبط النموذج.'}));
 else{
  const link=el('a',{cls:'btn secondary',href:url,target:'_blank',rel:'noopener noreferrer',text:'فتح رابط تسليم النتيجة'}),confirm=el('input',{type:'checkbox',id:'after-submitting'}),pin=el('input',{type:'password',inputmode:'numeric',maxlength:'4',autocomplete:'off',id:'student-result-pin',dir:'ltr'}),message=el('p',{cls:'note',role:'status'}),go=el('button',{type:'submit',cls:'btn',text:'عرض ملخّص المواد الثلاث'}),out=el('div',{cls:'assessment-student-summary'});
  const after=el('label',{for:'after-submitting',cls:'assessment-check'},confirm,' أرسلت الكود عبر رابط التسليم وعدت إلى هذه الصفحة.'),label=el('label',{for:'student-result-pin',text:'رمز الاطلاع على النتيجة'}),form=el('form',{cls:'assessment-student-unlock'},label,pin,go,message);form.hidden=true;
  const open=finalButton('فتح الاطلاع على النتائج',()=>{if(!state.opened||!confirm.checked)return;form.hidden=false;pin.focus();},'secondary');
  const update=()=>{confirm.disabled=!state.opened;open.disabled=!state.opened||!confirm.checked;pin.disabled=open.disabled;go.disabled=open.disabled;if(open.disabled)form.hidden=true;};
  link.addEventListener('click',()=>{state.opened=true;update();});confirm.onchange=()=>{if(!confirm.checked)out.replaceChildren();update();};
  form.onsubmit=e=>{e.preventDefault();if(!state.opened||!confirm.checked)return;if(pin.value.trim()!==finalStudentPin()){message.textContent='رمز الاطلاع غير صحيح.';pin.value='';out.replaceChildren();return;}message.textContent='';out.replaceChildren(el('h3',{text:'ملخّص نتائج المواد الثلاث'}),...finalStudentSummaryContent(FINAL_RESULT_GROUPS));};update();
  panel.append(link,el('p',{cls:'note',text:'التأكيد يدوي؛ لا تستطيع المنصة التحقق من أن النموذج الخارجي استلم ردّك.'}),after,open,form,out);
 }
 panel.append(el('p',{cls:'note',text:'الكود يحتوي على بيانات تقييم مرمّزة، لا مشفّرة. شاركه فقط عبر القناة المدرسية المعتمدة.'}),finalButton('العودة إلى المواد',()=>{chosenSubject=null;screen='home';render();},'ghost'));
}
function finalCurrentDb(){try{const x=JSON.parse(localStorage.getItem(FINAL_STORE)||'[]');return Array.isArray(x)?x:[];}catch{return [];}}
function finalSnapshot(raw,g,roster){
 if(!plainObj(raw)||!plainObj(raw.s)||!Object.hasOwn(FINAL_SUBJECTS,g)||!dayValid(raw.d)||!Number.isInteger(raw.r)||raw.r<1||raw.r>13)return null;
 const person=roster.rows.get(finalRosterKey(raw.c,raw.i));if(!person||person.normal!==finalName(raw.n))return null;
 if(raw.subjectGroup&&raw.subjectGroup!==g||raw.subjects&&!raw.subjects[g])return null;
 const d=raw.subjects?.[g]||raw.d;if(!dayValid(d))return null;
 const values={},meta={};let count=0;
 for(const k of liveAssessmentSkills(g)){
  const v=raw.s[k.id],m=raw.m?.[k.id];
  if(k.type==='speed'){
   const rounds=minuteRounds(m).filter(y=>y.correct<=6000).map(y=>minuteCanonicalRound({...y,countVersion:raw.r===13&&m?.pool==='basic-v1'&&y.seconds===60?y.countVersion:undefined}));values[k.id]=v==='s'?'s':null;if(v==='s'||rounds.length)count++;
   if(rounds.length)meta[k.id]={mode:'minute',pool:m?.pool==='basic-v1'?'basic-v1':'legacy-minute',rounds};
  }else{
   values[k.id]=v==='s'?'s':whole(v,0,9)?v:null;if(values[k.id]!==null)count++;
   if(v===9&&whole(m?.e,0,100))meta[k.id]={e:Math.min(2,m.e)};
  }
 }
 return count?{key:person.key,n:person.name,c:person.cls,i:person.sid,r:raw.r,d,g,s:values,m:meta}:null;
}
function finalSnapId(x){return JSON.stringify([x.key,x.g,x.r,x.d,x.s,x.m]);}
function finalBuildDataset(roster){
 const byPerson=new Map();let stale=0;
 function add(raw){if(!raw||typeof raw!=='object')return;const marked=raw.g||raw.subjectGroup;
  const groups=marked?[marked]:Object.keys(FINAL_SUBJECTS);let n=0;for(const g of groups){const x=finalSnapshot(raw,g,roster);if(!x)continue;n++;
   let by=byPerson.get(x.key);if(!by){by={};byPerson.set(x.key,by);}let list=by[g];if(!list){list=new Map();by[g]=list;}list.set(finalSnapId(x),x);
  }if(!n)stale++;
 }
 for(const x of finalCurrentDb())add(x);
 for(const x of Object.values(teacherStore()))add(x);
 for(const [key,person] of byPerson){for(const g of Object.keys(person)){
  const list=[...person[g].values()],live=list.filter(x=>x.r===13),other=list.filter(x=>x.r!==13).length;
  if(!live.length){person[g]={status:'older',date:list.map(x=>x.d).sort().at(-1),olderCount:other};continue;}
  const newest=live.map(x=>x.d).sort().at(-1), recent=live.filter(x=>x.d===newest);
  person[g]=recent.length!==1?{status:'conflict',date:newest,versions:recent.length,olderCount:other}:{status:'current',date:newest,snapshot:recent[0],olderCount:other};
 }}
 return {byPerson,stale};
}
function finalImport(codes){
 if(!finalTeacherOn())return;
 if(!codes.length){finalState.notice='عمود الأكواد موجود لكن لا توجد فيه ردود غير فارغة.';return;}
 if(codes.length>2500){finalState.notice='قسّم دفعة الاستيراد إلى دفعات لا تتجاوز 2500 كود.';return;}
 const db=finalCurrentDb(),seen=new Set(db.map(finalSnapId)),roster=finalRoster();let n=0,dupes=0,bad=0,old=0;
 for(const c of codes){
  if(c.startsWith('RAZI-S1-')){old++;continue;}
  let records;
  if(c.startsWith('RAZI-C2-ALL')){
   const rows=finalAllDecode(c);records=rows?.map(raw=>finalSnapshot(raw,raw.subjectGroup,roster));
   if(!records||records.length!==3||records.some(x=>!x)){bad++;continue;}
  }else{
   const raw=c.startsWith('razi-r-')?finalDecode(c):/^RAZI[1234]-[A-Za-z0-9_-]{1,40000}$/u.test(c)?parseCode(c):null;if(!raw){bad++;continue;}
   records=(raw.subjectGroup?[raw.subjectGroup]:Object.keys(FINAL_SUBJECTS)).map(g=>finalSnapshot(raw,g,roster)).filter(Boolean);if(!records.length){bad++;continue;}
  }
  for(const x of records){const id=finalSnapId(x);if(seen.has(id)){dupes++;continue;}db.push(x);seen.add(id);n++;}
 }
 try{if(n)localStorage.setItem(FINAL_STORE,JSON.stringify(db));finalState.notice='أضيفت '+n+' نتيجة مادة، وتُجاهل '+dupes+' نسخة مكررة، ولم يُعتمد '+bad+' كود غير صالح أو غير مطابق للقائمة.'+(old?' لم تُدمج '+old+' من أكواد RAZI-S1 القديمة؛ تُقرأ في قسمها فقط.':'');}
 catch{finalState.notice='تعذّر حفظ الدفعة. لم تُضَف نتائج جديدة. راجع مساحة تخزين المتصفّح.';}
}
function finalImportControls(panel,empty){
 const imp=el('details',{cls:'assessment-import'},el('summary',{text:'استيراد أكواد النتائج أو ملف Microsoft Forms'}));imp.open=empty||!!finalState.notice;
 const tip=el('p',{cls:'note assessment-import-tip',text:'عنوان سؤال النموذج: «'+FINAL_IMPORT_QUESTION+'». نقرأ هذا العمود فقط ونطابقه مع القائمة المدرسية. الكود الموحّد يستورد المواد الثلاث، وتبقى أكواد المواد السابقة مقبولة. المعالجة محلية، ولا يُرفع ملف الردود إلى الموقع.'});
 const ta=el('textarea',{id:'assessment-paste',rows:'4',dir:'auto',placeholder:'الصق الجدول أو عمود أكواد النتائج'}),fl=el('input',{id:'assessment-excel',type:'file',accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const run=el('button',{cls:'btn',type:'submit',text:'استيراد النص'}),upload=el('button',{cls:'btn secondary',type:'submit',text:'استيراد ملف Excel'});
 const form=el('form',{cls:'assessment-import-option'},el('label',{for:'assessment-paste',text:'1. الصق الردود دفعة واحدة'}),el('p',{cls:'note',text:'انسخ الجدول من Excel مع صف عناوين الأعمدة، أو الصق الكود الموحّد كاملًا بأسطره الأربعة.'}),ta,run);
 const xl=el('form',{cls:'assessment-import-option'},el('label',{for:'assessment-excel',text:'2. اختر ملف Excel من Microsoft Forms'}),el('p',{cls:'note',text:'نزّل ملف الردود بصيغة ‎.xlsx‎ من تبويب الردود، واختره هنا.'}),fl,upload);
 const message=el('p',{cls:'note assessment-import-status',role:'status',text:finalState.notice});imp.append(tip,el('div',{cls:'assessment-import-grid'},form,xl),message);panel.append(imp);
 function notice(s){finalState.notice=s;message.textContent=s;}
 form.onsubmit=e=>{e.preventDefault();if(!finalTeacherOn()||!ta.value.trim()){notice('الصق الردود أو أكواد النتائج أولاً.');return;}try{const codes=finalCodeFromText(ta.value);finalImport(codes);render();}catch(err){notice(finalImportError(err));}};
 xl.onsubmit=async e=>{e.preventDefault();if(!finalTeacherOn())return;const f=fl.files?.[0];if(!f){notice('اختر ملف Excel قبل الاستيراد.');return;}if(!/\.xlsx$/iu.test(f.name)){notice('الملف المطلوب بصيغة ‎.xlsx‎.');return;}if(f.size>FINAL_XLS_MAX_BYTES){notice(finalImportError(Error('size')));return;}
  upload.disabled=true;run.disabled=true;fl.disabled=true;notice('تجري قراءة عمود الأكواد في هذا المتصفّح…');
  try{const codes=await finalCodesFromXlsx(await f.arrayBuffer());if(!finalTeacherOn()||!xl.isConnected)return;finalImport(codes);render();}catch(err){if(xl.isConnected)notice(finalImportError(err));}
  finally{upload.disabled=false;run.disabled=false;fl.disabled=false;}
 };
}
function finalGroups(){return finalState.subject==='all'?Object.keys(FINAL_SUBJECTS):[finalState.subject];}
function finalMeasurement(s,k,cls){
 if(!s)return {type:'none'};if(s.status==='conflict')return {type:'conflict'};if(s.status==='older')return {type:'older'};
 const rec=s.snapshot,v=rec.s[k.id],m=rec.m[k.id];if(k.type==='speed'){
  if(v==='s')return {type:'skip'};const rounds=minuteRounds(m),best=minuteBest(m);return best!==null?{type:'timed',best,seconds:rounds[0].seconds,pool:m.pool}:rounds.length?{type:'provisional'}:{type:'none'};
 }
 if(v==='s')return {type:'skip'};if(!whole(v,0,9))return {type:'none'};
 const rank=finalLocalRank(v,gradeOf(cls),rec.r);return rank===null?{type:'none'}:{type:'level',value:v,rank,e:m?.e};
}
function finalMeasurementText(x){return x.type==='level'?RAZI.classification[x.rank]:x.type==='timed'?finalTimedCount(x.best,x.seconds):x.type==='conflict'?'دليل متعارض':x.type==='older'?'إصدار سابق غير مقارن':x.type==='skip'?'تمّ التخطي · لم تُقَس':x.type==='provisional'?'محاولة غير مكتملة':'لا توجد نتيجة مقاسة';}
function finalScopeStudents(roster){return [...roster.rows.values()].filter(x=>finalState.cls==='all'||x.cls===finalState.cls).sort((a,b)=>a.cls.localeCompare(b.cls,'ar',{numeric:true})||a.name.localeCompare(b.name,'ar'));}
function finalCounts(people,data,groups){
 const active=liveAssessmentSkills().filter(k=>groups.includes(k.group)),skills=active.map(k=>({k,level:[0,0,0,0],timed:[],notMeasured:0,older:0,conflict:0}));
 let coveredAny=0,coveredAll=0,pendingReview=0;
 for(const p of people){const by=data.byPerson.get(p.key)||{};let measured=0,review=false;
  for(const s of skills){const x=finalMeasurement(by[s.k.group],s.k,p.cls);
   if(x.type==='level'){s.level[x.rank]++;measured++;}else if(x.type==='timed'){s.timed.push(x);measured++;}else{if(x.type==='older')s.older++;else if(x.type==='conflict')s.conflict++;else s.notMeasured++;}
   review ||= x.type==='conflict'||x.type==='older'||x.type==='provisional';
  }
  if(measured)coveredAny++;if(measured===skills.length)coveredAll++;if(review)pendingReview++;
 }
 return {total:people.length,skills,coveredAny,coveredAll,pendingReview};
}
function finalGap(x,expected){
 if(x.type!=='level'||!whole(expected,1,9))return null;
 const diff=expected-x.value,steps=n=>n===1?'1 خطوة':n===2?'2 خطوة':n+' خطوات';
 return {value:x.value,expected,diff,label:diff>0?'الفجوة: '+steps(diff)+' على سلّم الروبريك':diff<0?'فوق المستوى المتوقع (الفارق: '+steps(-diff)+')':'لا فجوة في المستوى عن المتوقع'};
}
function finalScale(x,expected,k){
 const info=finalGap(x,expected),root=el('div',{cls:'assessment-scale-box'});
 if(!info){root.append(el('p',{cls:'note',text:x.type==='timed'?'مؤشر زمني مستقل؛ لا توجد فجوة مستوى لهذه المهارة.':'لا يمكن حساب فجوة مستوى من هذا الدليل.'}));return root;}
 const a=info.value/9*100,b=info.expected/9*100;
 const track=el('div',{cls:'assessment-scale',dir:'ltr',role:'img','aria-label':'المقاس '+info.value+'، المتوقع '+info.expected+'، '+info.label});
 const bar=el('span',{cls:'assessment-scale-line'}),ticks=el('div',{cls:'assessment-scale-ticks','aria-hidden':'true'});
 for(let i=0;i<=9;i++){const t=el('span',{text:String(i)});t.style.left=(i/9*100)+'%';ticks.append(t);}
 const fixed=el('span',{cls:'assessment-expected-pin','aria-hidden':'true'}),found=el('span',{cls:'assessment-observed-pin','aria-hidden':'true'});fixed.style.left=b+'%';found.style.left=a+'%';
 if(info.diff>0){const marked=el('span',{cls:'assessment-gap-segment','aria-hidden':'true'});marked.style.left=a+'%';marked.style.width=(b-a)+'%';track.append(bar,marked);}else track.append(bar);
 track.append(ticks,fixed,found);root.append(track,el('div',{cls:'assessment-scale-key'},el('span',{cls:'assessment-key-observed',text:'المقاس '+info.value}),el('span',{cls:'assessment-key-expected',text:'المتوقع '+info.expected})),el('strong',{cls:info.diff>0?'assessment-gap-warn':'assessment-gap-clear',text:info.label}));return root;
}
const FINAL_TIMED_OBSERVATIONS={pauses:'توقّفات متكررة قبل الإجابة',restarts:'إعادة البدء في أكثر من مسألة',interrupted:'انقطاع أثناء المحاولة'};
function finalTimedCount(n,seconds){return n+' إجابة صحيحة في '+seconds+' ثانية';}
function finalTimedPct(correct,submitted){return submitted?((Math.floor(correct*1000/submitted)/10).toFixed(1).replace(/\.0$/,''))+'%':'غير متاحة';}
function finalTimedEvidence(row){return row.countVersion===1?row.correct+' من '+row.submitted+' · '+(row.submitted?'\u2066'+finalTimedPct(row.correct,row.submitted)+'\u2069 دقّة':'لا إجابات مُرسلة')+' · '+row.seconds+' ثانية':finalTimedCount(row.correct,row.seconds);}
function finalTimedWords(x){
 if(x.type==='skip')return 'لم يُجرَ هذا القياس.';
 if(x.type==='provisional')return 'هذا السجل الزمني السابق غير مكتمل؛ يُعرض العدد والزمن دون مقارنة.';
 if(x.type!=='timed')return 'لا يوجد قياس زمني حالي صالح للعرض.';
 return 'الملخّص يعرض تسجيل المحاولة من دون استنتاج التعثّر من العدد.';
}
function finalTimedNotes(){try{const x=JSON.parse(localStorage.getItem(FINAL_SPEED_NOTES)||'{}');return plainObj(x)?x:{};}catch{return {};}}
function finalTimedObservation(entry){
 const rows=minuteRounds(entry?.m?.math_speed),raw=entry&&finalTimedNotes()[finalSnapId(entry)];
 return entry&&rows.length&&plainObj(raw)&&raw.v===2&&whole(raw.round,1,rows.length)&&Object.hasOwn(FINAL_TIMED_OBSERVATIONS,raw.event)?{round:raw.round,event:raw.event,text:'المحاولة '+raw.round+': '+FINAL_TIMED_OBSERVATIONS[raw.event]}:null;
}
function finalMinutePilot(subject,grade){
 const rule=RAZI_MINUTE_COMPOSITE,snap=subject?.snapshot,m=snap?.m?.math_speed,first=minuteRounds(m)[0];
 if(![5,6,7,8].includes(grade)||subject?.status!=='current'||snap?.r!==13||snap.s?.math_speed==='s'||m?.pool!=='basic-v1'||first?.seconds!==60)return {type:'unrated'};
 const row=minuteCanonicalRound(first),obs=finalTimedObservation(snap);
 if(row.interrupted||obs?.event==='interrupted'&&obs.round===1)return {type:'interrupted',row};
 if(row.countVersion!==1)return {type:'legacy',row};
 if(row.submitted<rule.minSubmitted)return {type:'sparse',row};
 const scaled=row.correct*100,n=row.submitted,c=row.correct;
 const rank=c>=rule.excellentCorrect&&scaled>=rule.excellentPct*n?3:c>=rule.meetsCorrect&&scaled>=rule.meetsPct*n?2:c<rule.intensiveBelowCorrect&&scaled<rule.intensiveBelowPct*n?0:1;
 return {type:'rated',rank,row};
}
function finalMinutePilotLabel(p){return p.type==='rated'?RAZI.classification[p.rank]:p.type==='interrupted'?'غير مقيّمة: محاولة منقطعة':p.type==='legacy'?'غير مقيّمة: لا يتوفر إجمالي الإجابات':p.type==='sparse'?'غير مقيّمة: عينة محدودة':'غير مقيّمة: لا توجد محاولة قابلة للمقارنة';}
function finalMinutePilotBadge(p){
 const cls=p.type==='rated'?'assessment-rank-'+p.rank:'assessment-evidence-older';
 const box=el('div',{cls:'assessment-rating-box assessment-minute-pilot'},el('span',{cls:'assessment-rating '+cls,text:finalMinutePilotLabel(p)}));
 if(p.row)box.append(el('small',{text:'المحاولة 1: '+finalTimedEvidence(p.row)}));
 return box;
}
function finalTimedNote(entry,updated){
 const key=finalSnapId(entry),rows=minuteRounds(entry.m?.math_speed),wrap=el('div',{cls:'assessment-timed-note'}),readable=el('p',{cls:'assessment-note',role:'status'}),message=el('p',{cls:'note',role:'status'});
 const round=el('select',{'aria-label':'المحاولة التي شاهدها المعلّم'}),event=el('select',{'aria-label':'ما لاحظه المعلّم مباشرة'});
 round.append(el('option',{value:'',text:'اختر المحاولة التي شاهدتها'}));for(const [i,row] of rows.entries())round.append(el('option',{value:String(i+1),text:'المحاولة '+(i+1)+' · '+finalTimedCount(row.correct,row.seconds)}));
 event.append(el('option',{value:'',text:'اختر ما لاحظته'}));for(const [v,text] of Object.entries(FINAL_TIMED_OBSERVATIONS))event.append(el('option',{value:v,text}));
 const del=finalButton('حذف الملاحظة من التقرير',()=>{if(!finalTeacherOn())return;try{const docs=finalTimedNotes();delete docs[key];localStorage.setItem(FINAL_SPEED_NOTES,JSON.stringify(docs));paint();updated?.();message.textContent='حُذفت الملاحظة من هذا التقرير.';}catch{message.textContent='تعذّر حذف الملاحظة.';}},'ghost');
 const save=finalButton('حفظ ملاحظة هذه المحاولة',()=>{if(!finalTeacherOn()||!whole(+round.value,1,rows.length)||!Object.hasOwn(FINAL_TIMED_OBSERVATIONS,event.value))return;
  try{const docs=finalTimedNotes();docs[key]={v:2,round:+round.value,event:event.value};localStorage.setItem(FINAL_SPEED_NOTES,JSON.stringify(docs));paint();updated?.();message.textContent='حُفظت ملاحظة المعلّم في هذا المتصفّح.';}catch{message.textContent='تعذّر حفظ الملاحظة في المتصفّح.';}},'secondary');
 function state(){save.disabled=!round.value||!event.value;message.textContent='';}
 function paint(){const obs=finalTimedObservation(entry),prior=finalTimedNotes()[key];round.value=obs?String(obs.round):'';event.value=obs?.event||'';del.hidden=!obs;
  readable.textContent=obs?'ملاحظة المعلّم المسجّلة: '+obs.text:typeof prior==='string'&&prior!=='none'?'ملاحظة سابقة عامة لم تُعرض؛ لا تُعتمد دون مشاهدة وتوثيق محاولة محدّدة.':'لا توجد ملاحظة مباشرة مسجّلة لهذه العيّنة.';state();}
 round.onchange=event.onchange=state;paint();
 wrap.append(readable,el('p',{cls:'note',text:'سجّل ما شاهدته مباشرة فقط. العدد وحده لا يدلّ على تعثّر أو إتقان. الأكواد السابقة قد لا تتضمّن إجمالي الإجابات المُرسلة.'}),el('div',{cls:'assessment-timed-editor'},el('label',{},'المحاولة ',round),el('label',{},'الملاحظة ',event),save,del,message));return wrap;
}
function finalTimedAttempts(rows){
 const valid=Array.isArray(rows)?rows.filter(x=>whole(x.correct,0,6000)&&[60,90].includes(x.seconds)):[],box=el('ul',{cls:'assessment-timed-private'});
 for(const [i,x] of valid.entries())box.append(el('li',{text:'المحاولة '+(i+1)+': '+finalTimedEvidence(x)+(x.seconds===90?' (وقت ممتد)':x.interrupted?' (منقطعة)':'')}));return box;
}
function finalTCell(tag,text,opts={}){return el(tag,{...opts,text:String(text??'')});}
function finalScoreCard(label,value,note){return el('div',{cls:'assessment-metric'},el('span',{text:label}),el('strong',{text:String(value)}),el('small',{text:note}));}
function finalSummary(host,people,data,groups,scope){
 const n=finalCounts(people,data,groups),panel=el('section',{cls:'assessment-summary'},el('h3',{text:scope+' | ملخّص التغطية'}));
 panel.append(el('div',{cls:'assessment-metrics'},finalScoreCard('طلاب القائمة',n.total,'في النطاق المختار'),finalScoreCard('لديهم قياس في النطاق',n.coveredAny,'قياس صالح واحد على الأقل'),finalScoreCard('قياس مكتمل لكل المهارات المعروضة',n.coveredAll,'من قائمة الطلاب نفسها'),finalScoreCard('تحتاج مراجعة دليل',n.pendingReview,'تعارض، إصدار سابق، أو محاولة زمنية ناقصة')));
 panel.append(el('p',{cls:'note',text:'الإحصاءات للطلاب الموجودين في القائمة المحلية وللأكواد المعتمدة منها فقط. النقص أو التخطي ليس صفرًا؛ نسب بلوغ المتوقع المحلي تُحسب من النتائج المثبّتة لهذه المهارة، لا من كامل القائمة.'}));
 const selected=n.skills.filter(x=>x.k.type!=='speed'),cols=['المهارة','مقاس / بالقائمة','دعم مكثّف','دعم','يلبّي المتوقع','متميّز','بلغ المتوقع','دليل غير مكتمل'];
 const table=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),b=el('tbody');
 for(const a of selected){const m=a.level.reduce((v,x)=>v+x,0),met=a.level[2]+a.level[3];const pc=m?el('span',{cls:'assessment-rate'},el('span',{text:met+' من '+m}),el('bdi',{dir:'ltr',text:Math.round(100*met/m)+'%'})):el('span',{text:'غير متاح'});const tags=[a.notMeasured?'غير مقاس '+a.notMeasured:'',a.conflict?'متعارض '+a.conflict:'',a.older?'سابق '+a.older:''].filter(Boolean).join('، ')||'لا نقص';b.append(el('tr',{},finalTCell('th',finalSkillLabel(a.k),{scope:'row'}),finalTCell('td',m+' / '+n.total,{dir:'ltr','data-label':cols[1]}),...a.level.map((x,i)=>finalTCell('td',x,{'data-label':cols[i+2]})),el('td',{'data-label':cols[6]},pc),finalTCell('td',tags,{'data-label':cols[7]})));}
 if(selected.length){table.append(b);panel.append(el('div',{cls:'assessment-table-wrap'},table));}
 const timed=n.skills.find(x=>x.k.type==='speed');if(timed){const groups2=new Map();for(const x of timed.timed){const key=x.seconds+'|'+x.pool,arr=groups2.get(key)||[];arr.push(x.best);groups2.set(key,arr);}const block=el('section',{cls:'assessment-review'},el('h4',{text:'سرعة الحساب · مؤشر منفصل بلا مستوى صفّي'}));
  for(const [key,arr] of groups2){arr.sort((a,b)=>a-b);const middle=Math.floor(arr.length/2),median=arr.length%2?arr[middle]:(arr[middle-1]+arr[middle])/2,[seconds,pool]=key.split('|');block.append(el('p',{text:seconds+' ثانية'+(pool==='basic-v1'?' · العمليات الأساسية':' · نسخة سابقة من المؤقّت')+' | عدد الطلبة: '+arr.length+' | وسيط الصحيح: '+median}));}
  if(!groups2.size)block.append(el('p',{text:'لا توجد محاولات زمنية صالحة في هذا النطاق.'}));block.append(el('p',{cls:'note',text:'الوقت العادي والممتد لا يُدمجان. يصف الوسيط العدد فقط؛ يُعرض التقدير التجريبي المركّب للمحاولة الأولى في جدول الصفوف والتقرير الفردي.'}));panel.append(block);
 }
 host.append(panel);
}
function finalSectionSummary(host,people,data,groups){
 const sec=el('details',{cls:'assessment-sections'},el('summary',{text:'نظرة على التغطية حسب الشعب'})),by=new Map();
 for(const p of people){let list=by.get(p.cls);if(!list){list=[];by.set(p.cls,list);}list.push(p);}
 const cols=['الشعبة','طلاب القائمة','أي دليل مقاس','تغطية كل المهارات المعروضة','دليل يحتاج مراجعة','التقرير'];const t=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
 for(const [cls,ps] of by){const x=finalCounts(ps,data,groups);body.append(el('tr',{},finalTCell('th',cls,{scope:'row',dir:'ltr'}),...([x.total,x.coveredAny,x.coveredAll,x.pendingReview].map((v,i)=>finalTCell('td',v,{'data-label':cols[i+1]}))),el('td',{'data-label':cols[5]},finalButton('فتح الشعبة',()=>{finalState.cls=cls;finalState.tab='classes';finalState.rating='all';render();},'ghost'))));}
 t.append(body);sec.append(el('p',{cls:'note',text:'توزيع التغطية في الفلتر الحالي، لا ترتيب للشعب بحسب دقة المهارات.'}),t);host.append(sec);
}
const FINAL_SAMPLE_POINTS={ar_read:'نص عربي جديد',en_read:'نص إنجليزي جديد',ar_dict:'إملاء عربي من تسجيل واضح',en_dict:'إملاء إنجليزي من تسجيل واضح',ar_listen:'تسجيل عربي مستقل',en_listen:'تسجيل إنجليزي مستقل',ar_vocab:'كلمات عربية جديدة في سياق',en_vocab:'كلمات إنجليزية جديدة في سياق',math_ops:'مثال جديد من نفس عائلة العمليات',math_word:'مسألة جديدة من نفس العائلة'};
const FINAL_SAMPLE_OBJECTIVES={ar_read:'يختار الإجابة ويشير إلى دليلها في النص.',en_read:'يختار الإجابة ويشير إلى قرينة في النص الإنجليزي.',ar_dict:'يكتب ما سمعه من دون عرض نصّ الإجابة.',en_dict:'يكتب ما سمعه، مع تثبيت سياسة البدائل.',ar_listen:'يجيب عن المقطع بعد التأكد من وضوحه.',en_listen:'يجيب عن تسجيل واضح دون عرض النص.',ar_vocab:'يختار معنى كلمة ويشير إلى قرينة.',en_vocab:'يختار المعنى من السياق لا من معرفة مثل.',math_ops:'يحل المثال ويبيّن خطوة من طريقته.',math_word:'يحدّد العملية ويشرح النتيجة بوحدتها.'};
function finalSkillObjective(k,x){
 if(k.type==='speed'){
  if(x.type==='timed')return {kind:'مؤشر وصفي',point:'العدد والزمن فقط؛ لا حكم من العدد.',goal:'لا هدف سرعة للطالب. عند الحاجة، يسجّل المعلّم ما شاهده في محاولة محدّدة.',short:'لا هدف سرعة؛ يُوثَّق ما شاهده المعلّم عند الحاجة.'};
  return {kind:'استكمال دليل',point:'التحقّق من السجلّ وظروفه عند الحاجة',goal:'إذا لزم قياس جديد، يُسجّل المعلّم الزمن وعدد الإجابات الصحيحة دون تقدير سرعة.',short:'عند الحاجة تُوثَّق محاولة جديدة دون تقدير سرعة.'};
 }
 if(x.type!=='level'){
  const recheck=x.type==='conflict'?'أعد القياس من عيّنة مستقلة قبل أي تقدير. ':x.type==='older'?'استعمل عيّنة من الإصدار الحالي. ':'اجمع عيّنة قصيرة عند مستوى بداية مناسب. ';
  return {kind:'استكمال دليل',point:FINAL_SAMPLE_POINTS[k.id],goal:recheck+FINAL_SAMPLE_OBJECTIVES[k.id],short:FINAL_SAMPLE_OBJECTIVES[k.id]};
 }
 const lev=Math.min(9,x.value+1),map=k.type==='listen'?'listen':k.type==='vocab'?'vocab':k.id,row=ASSESSMENT_SUPPORT_MAP[map]?.[lev-1],short=ASSESSMENT_COMPACT_GOALS[map]?.[lev-1];if(!row)return null;
 const culture=k.id==='en_vocab'&&lev===9;
 const point=culture?'معنى التعبير من قرائن السياق':row[0],goal=culture?'يفسّر معنى تعبير جديد من قرائن واضحة في النص دون أن يحتاج إلى معرفته من قبل.':row[2],action=culture?'قارن تفسيرين محتملين واطلب ذكر القرينة التي تدعم التفسير المناسب.':row[1];
 return {kind:x.rank<2?'أولوية دعم':x.value===9?'تثبيت اختياري':'إثراء اختياري',level:lev,point,goal,short,action};
}
function finalSkillStatus(k,x){
 if(x.type==='timed')return finalMeasurementText(x)+' في أفضل محاولة مسجّلة؛ لا تقدير مستوى.';
 if(x.type!=='level')return finalMeasurementText(x)+'.';
 if(x.value===0)return 'المستوى 0؛ لم يثبت المستوى الأول.';
 const map=k.type==='listen'?'listen':k.type==='vocab'?'vocab':k.id;
 const base=k.id==='en_vocab'&&x.value===9?'معنى التعبير من قرائن السياق':ASSESSMENT_SUPPORT_MAP[map]?.[x.value-1]?.[0];
 return 'المستوى '+x.value+(base?'؛ بؤرته في الروبريك: '+base:'.');
}
function finalObjectiveBullet(label,text){return el('li',{},el('strong',{text:label+': '}),text);}
function finalSkillAction(k,x){const a=finalSkillObjective(k,x),b=el('div',{cls:'assessment-skill-objective'});if(!a)return b;
 b.append(el('span',{cls:'assessment-objective-kind',text:a.kind+(a.level?' · مستوى '+a.level:'')}),el('ul',{cls:'assessment-objective-bullets'},finalObjectiveBullet('الوضع الحالي',finalSkillStatus(k,x)),finalObjectiveBullet('نقطة العمل',a.point),finalObjectiveBullet('الهدف القابل للملاحظة',a.goal)));return b;}
function finalCompactObjective(k,x,a){return a?el('ul',{cls:'assessment-a4-objective'},finalObjectiveBullet('الوضع الحالي',finalSkillStatus(k,x)),finalObjectiveBullet(a.kind==='أولوية دعم'?'نقطة التحسين':a.kind==='استكمال دليل'?'العينة المطلوبة':'توسّع اختياري',a.point),finalObjectiveBullet(a.kind==='استكمال دليل'?'ما نتحقق منه':'الهدف',a.short)):el('span',{text:'—'});}
function finalProfile(host,p,data,groups){
 const g=gradeOf(p.cls),by=data.byPerson.get(p.key)||{},scope=groups.map(x=>FINAL_SUBJECTS[x]).join('، ');
 const a=el('article',{cls:'assessment-profile'},el('h2',{text:'التقرير الفردي'}),el('p',{},el('strong',{text:p.name}),' | الصف ',el('bdi',{dir:'ltr',text:p.cls}),' | '+scope),el('p',{cls:'assessment-note',text:'التقرير يصف الأدلة الحالية لكل مهارة. تحقّق من الحالات المتعارضة أو غير المكتملة بعينة جديدة أو ملاحظة صفية قبل تثبيت قرار دعم. الفجوة فرق في ترتيب مستويات الروبريك، لا نسبة من التعلّم.'}));
 const proposals=[], review=[], strengths=[];
 for(const group of groups){const s=by[group],b=el('section',{cls:'assessment-subject-profile'},el('h3',{text:FINAL_SUBJECTS[group]}));b.append(el('div',{cls:'assessment-subject-overall'},finalOverallBadge(finalSubjectOverall(p,s,group)),el('span',{cls:'note',text:'تقدير عام لتوجيه الدعم؛ لا يمثّل مستوى المادة.'})));if(s?.date)b.append(el('p',{cls:'note'},'آخر تاريخ مسجّل للمادة: ',el('bdi',{dir:'ltr',text:s.date})));
  if(s?.status==='conflict')b.append(el('p',{cls:'assessment-note',text:'وصلت نتائج مختلفة في التاريخ نفسه. أوقِف تفسير نتائج هذه المادة مؤقتًا وراجع العيّنات مع المعلّم.'}));
  if(s?.olderCount)b.append(el('p',{cls:'note',text:'نتائج سابقة غير مقارنة: '+s.olderCount+'؛ لا تُستخدم لإظهار تقدّم أو تراجع.'}));
  const keys=liveAssessmentSkills(group),cols=['المهارة','الدليل','التقدير المحلي','الموضع والفجوة','نقطة العمل والهدف'];const t=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
  for(const k of keys){const x=finalMeasurement(s,k,p.cls),name=finalSkillLabel(k);
   const value=x.type==='level'?(x.value?'المستوى '+x.value+' من 9':'المستوى 0 · لم يثبت الأول'):x.type==='timed'?finalMeasurementText(x):'لا يوجد مستوى مثبت';
   const visual=el('td',{'data-label':cols[3],cls:'assessment-skill-visual'},finalScale(x,finalExpected(g),k)),ratingCell=el('td',{'data-label':cols[2]});
   if(k.type==='speed'){
    ratingCell.append(finalMinutePilotBadge(finalMinutePilot(s,g)));
    const rows=minuteRounds(s?.snapshot?.m[k.id]);visual.append(el('p',{cls:'note',text:finalTimedWords(x)}));
    if(rows.length&&['timed','provisional'].includes(x.type))visual.append(finalTimedAttempts(rows));
    if(x.type==='timed')visual.append(finalTimedNote(s.snapshot,()=>{ratingCell.replaceChildren(finalMinutePilotBadge(finalMinutePilot(s,g)));host.querySelector('.assessment-a4')?.replaceWith(finalPrintIndividual(p,data));}));
   }else ratingCell.textContent=finalMeasurementText(x);
   body.append(el('tr',{},finalTCell('th',name,{scope:'row'}),finalTCell('td',value,{'data-label':cols[1]}),ratingCell,visual,el('td',{'data-label':cols[4],cls:'assessment-objective-cell'},finalSkillAction(k,x))));
   if(x.type==='level'&&x.rank<2){const a=finalSkillObjective(k,x);if(a)proposals.push({name,group,level:a.level,x,row:[a.point,a.action,a.goal]});}
   else if(x.type==='level')strengths.push(name);
   else if(x.type!=='timed')review.push({name,x});
  }
  t.append(body);b.append(el('div',{cls:'assessment-table-wrap'},t));a.append(b);
 }
 const plan=el('section',{cls:'assessment-support-plan'},el('h3',{text:'خطة الدعم المقترحة للمعلّم'}),el('p',{cls:'note',text:'اقتراح للمراجعة، وليس دروسًا للطالب أو حكمًا نهائيًا. الهدف الأول هو المستوى التالي للمهارة المقاسة دون المتوقع؛ راجعه قبل اعتماده، ثم تحقّق بدليل مستقل.'}));
 for(const t of proposals.sort((a,b)=>a.x.rank-b.x.rank||a.level-b.level)){
  const section=el('article',{cls:'assessment-plan-skill'},el('h4',{text:t.name+' | مستوى مقترح '+t.level}),el('p',{cls:'note',text:t.x.rank===0?'أولوية مراجعة ودعم مركّز (أدلة المحاولة الحالية).':'أولوية دعم بعد مراجعة الأدلة.'}));
  section.append(el('dl',{},el('dt',{text:'المهارة المستهدفة'}),el('dd',{text:t.row[0]}),el('dt',{text:'خطوة تعليمية مقترحة'}),el('dd',{text:t.row[1]}),el('dt',{text:'ما يتحقق منه المعلّم'}),el('dd',{text:t.row[2]})));plan.append(section);
 }
 if(!proposals.length)plan.append(el('p',{cls:'note',text:'لا توجد أدلة مقاسة كافية لتحديد هدف دعم في النطاق المعروض، أو أن الأدلة المقاسة لبّت المتوقع. راجع تفاصيل المهارات أعلاه.'}));
 if(review.length){const list=el('ul');for(const v of review)list.append(el('li',{},el('strong',{text:v.name}),' · '+finalMeasurementText(v.x)));plan.append(el('section',{cls:'assessment-review'},el('h4',{text:'مراجعة أو استكمال دليل، بلا تعيين مستوى تلقائي'}),list,el('p',{cls:'note',text:'تحقّق من وضوح التسجيل وطريقة الإدخال وظروف المحاولة. إذا تعارضت العينات أو نقصت، قدّم فحصًا قصيرًا جديدًا أو راجع عيّنة عمل صفية.'})));}
 if(strengths.length)plan.append(el('p',{},el('strong',{text:'أدلة تلبّي المتوقع أو تزيد عليه: '}),strengths.join('، ')));
 a.append(plan);host.append(a,finalPrintIndividual(p,data));
}
function finalSelect(name,label,options,value,change){const sel=el('select',{id:name});for(const [v,text] of options){const op=el('option',{value:v,text});sel.append(op);}sel.value=value;sel.onchange=()=>{change(sel.value);render();};return el('label',{for:name},el('span',{text:label}),sel);}
const FINAL_SHORT_SUBJECTS={ar:'العربية',en:'الإنجليزية',math:'الرياضيات'};
const FINAL_SHORT_SKILLS={ar_read:'الفهم والاستيعاب',ar_dict:'الإملاء',ar_listen:'الاستماع',ar_vocab:'المفردات',en_read:'الفهم والاستيعاب',en_dict:'الإملاء',en_listen:'الاستماع',en_vocab:'المفردات',math_ops:'الأعداد والعمليات',math_word:'المسائل الكلامية',math_speed:'سرعة الحساب'};
function finalSkillLabel(k){return FINAL_SKILL_NAMES[k.id];}
const FINAL_EVIDENCE_LABELS={none:'لا نتيجة مسجّلة',older:'إصدار سابق',conflict:'دليل متعارض',incomplete:'دليل غير مكتمل'};
function finalSubjectOverall(p,s,g){
 const ks=liveAssessmentSkills(g).filter(k=>k.type!=='speed'),scores=ks.map(k=>({k,x:finalMeasurement(s,k,p.cls)})),valid=scores.filter(x=>x.x.type==='level');
 if(!s||s.status==='older'||s.status==='conflict')return {type:s?.status||'none',total:ks.length,measured:0};
 if(valid.length!==ks.length)return {type:'incomplete',total:ks.length,measured:valid.length,drivers:scores.filter(z=>z.x.type!=='level').map(z=>FINAL_SHORT_SKILLS[z.k.id])};
 const rank=Math.min(...valid.map(z=>z.x.rank));return {type:'rated',rank,total:ks.length,measured:valid.length,drivers:valid.filter(z=>z.x.rank===rank).map(z=>FINAL_SHORT_SKILLS[z.k.id])};
}
function finalOverallBadge(r,details=true){
 const caption=r.type==='rated'?RAZI.classification[r.rank]:FINAL_EVIDENCE_LABELS[r.type];
 const b=el('span',{cls:'assessment-rating '+(r.type==='rated'?'assessment-rank-'+r.rank:'assessment-evidence-'+r.type),text:caption});
 if(!details)return b;
 const a=el('div',{cls:'assessment-rating-box'},b);
 if(r.drivers?.length)a.append(el('small',{text:(r.type==='rated'?'يحدده: ':'لم تُقَس: ')+r.drivers.join('، ')}));
 if(r.type==='incomplete')a.append(el('small',{text:'مقاس: '+r.measured+' من '+r.total}));return a;
}
function finalRatingFits(r,filter){return filter==='all'||(r.type==='rated'&&filter==='rank-'+r.rank)||r.type===filter;}
function finalClasses(panel,people,data,groups){
 const rows=people.flatMap(p=>{const by=data.byPerson.get(p.key);if(!by||!groups.some(g=>by[g]))return [];return [{p,ratings:groups.map(g=>finalSubjectOverall(p,by[g],g))}];});
 const block=el('section',{cls:'assessment-classes',id:'assessment-classes-panel','aria-labelledby':'assessment-classes-title'},el('div',{cls:'assessment-classes-head'},el('h3',{id:'assessment-classes-title',text:'نتائج الصفوف والشُّعَب'}),el('span',{cls:'assessment-register-count',text:'طلاب بنتائج مسجّلة: '+rows.length})));
 const search=el('input',{id:'assessment-search',type:'search',placeholder:'اكتب اسم الطالب أو الشعبة','aria-label':'البحث باسم الطالب أو الشعبة'});search.value=finalState.query;
 block.append(el('p',{cls:'note',text:FINAL_AGGREGATE_NOTE}),el('label',{for:'assessment-search',cls:'assessment-search-label'},el('span',{text:'البحث في النتائج المسجّلة'}),search));
 const out=el('div',{cls:'assessment-class-results'});block.append(out);panel.append(block);
 function draw(){
  const q=finalName(finalWesternText(search.value)).toLowerCase();finalState.query=search.value;
  const filtered=rows.filter(z=>(!q||finalWesternText(z.p.normal+' '+z.p.cls).toLowerCase().includes(q))&&z.ratings.some(r=>finalRatingFits(r,finalState.rating)));
  out.replaceChildren(el('p',{cls:'note assessment-match-count',role:'status',text:'المطابقون: '+filtered.length+(filtered.length>100?'؛ هذه أول 100 نتيجة. ضيّق البحث للاطلاع على البقية.':'')}));
  if(!filtered.length){out.append(el('p',{cls:'assessment-empty',text:rows.length?'لا توجد نتائج تطابق الفلاتر الحالية.':'لا توجد نتائج مسجّلة في هذا النطاق. استورد أكواد النتائج أو غيّر نطاق العرض.'}));return;}
  const minute=groups.includes('math'),minuteHeading='سرعة الحساب · تقدير تجريبي';const heads=['الطالب والشعبة',...groups.map(g=>FINAL_SHORT_SUBJECTS[g]),...(minute?[minuteHeading]:[]),'التقرير'];const table=el('table',{cls:'report assessment-grid assessment-class-table','aria-label':'الطلاب ذوو النتائج المسجّلة'},el('thead',{},el('tr',{},...heads.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
  for(const {p,ratings} of filtered.slice(0,100)){
   const label=el('th',{scope:'row'},el('strong',{text:p.name}),el('small',{},'الشعبة ',el('bdi',{dir:'ltr',text:finalWesternText(p.cls)})));
   body.append(el('tr',{'data-person':p.key},label,...ratings.map((r,i)=>el('td',{'data-label':heads[i+1]},finalOverallBadge(r))),...(minute?[el('td',{'data-label':minuteHeading},finalMinutePilotBadge(finalMinutePilot(data.byPerson.get(p.key)?.math,gradeOf(p.cls))))]:[]),el('td',{'data-label':'التقرير'},finalButton('فتح التقرير الفردي',()=>{finalState.focus=p.key;render();},'secondary assessment-open-student'))));
  }table.append(body);out.append(el('div',{cls:'assessment-class-table-wrap'},table));
 }
 search.oninput=draw;draw();
}
function finalPrintGap(x,expected){
 const d=finalGap(x,expected);if(!d)return el('span',{text:'غير متاح'});
 const pin=el('i',{cls:'assessment-print-dot'}),target=el('i',{cls:'assessment-print-target'});pin.style.left=(d.value/9*100)+'%';target.style.left=(expected/9*100)+'%';
 return el('span',{cls:'assessment-print-gap'},el('span',{cls:'assessment-print-track',dir:'ltr','aria-hidden':'true'},target,pin),el('bdi',{dir:'ltr',text:d.diff===0?'0':d.diff>0?String(d.diff):'+'+Math.abs(d.diff)}));
}
function finalPrintIndividual(p,dataset){
 const by=dataset.byPerson.get(p.key)||{},expected=finalExpected(gradeOf(p.cls)),root=el('article',{cls:'assessment-a4',dir:'rtl','aria-label':'نسخة طباعة من صفحة واحدة'}),all=Object.keys(FINAL_SUBJECTS),needs=[];
 const top=el('header',{cls:'assessment-a4-head'},el('div',{},el('p',{text:'مدرسة الرازي | منصة تقييم المهارات الأساسية'}),el('h1',{text:'التقرير الفردي للطالب'})),el('aside',{},el('strong',{text:p.name}),el('p',{},'الشعبة ',el('bdi',{dir:'ltr',text:finalWesternText(p.cls)}),' · رقم الطالب ',el('bdi',{dir:'ltr',text:p.sid}))));root.append(top);
 const titles=['المهارة','التقدير المحلي / الدليل','الفجوة*','الوضع الحالي · نقطة العمل · الهدف'];
 const table=el('table',{cls:'assessment-a4-table'},el('colgroup',{},...[17,18,10,55].map(w=>el('col',{style:'width:'+w+'%'}))),el('thead',{},el('tr',{},...titles.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
 const timed=finalMeasurement(by.math,liveAssessmentSkills('math').find(k=>k.type==='speed'),p.cls);
 for(const g of all){const s=by[g],r=finalSubjectOverall(p,s,g);body.append(el('tr',{cls:'assessment-a4-subject'},el('th',{colspan:'4'},el('div',{},el('strong',{text:FINAL_SUBJECTS[g]}),finalOverallBadge(r,false),el('small',{},'آخر تسجيل: ',el('bdi',{dir:'ltr',text:s?.date||'لا يوجد'}),' · '+r.measured+' من '+r.total+' مهارات مقاسة')))));
  for(const k of liveAssessmentSkills(g).filter(k=>k.type!=='speed')){
   const x=finalMeasurement(s,k,p.cls),name=FINAL_SHORT_SKILLS[k.id],goal=finalSkillObjective(k,x);
   if(x.type!=='level'&&s)needs.push(FINAL_SHORT_SUBJECTS[g]+' · '+name);
   body.append(el('tr',{},finalTCell('th',name,{scope:'row'}),el('td',{},x.type==='level'?finalOverallBadge({type:'rated',rank:x.rank},false):el('span',{text:finalMeasurementText(x)})),el('td',{},finalPrintGap(x,expected)),el('td',{},finalCompactObjective(k,x,goal))));
  }
 }table.append(body);root.append(table);
 const timedRows=by.math?.status==='current'&&['timed','provisional'].includes(timed.type)?minuteRounds(by.math.snapshot?.m.math_speed):[];
 const obs=timed.type==='timed'?finalTimedObservation(by.math.snapshot):null;
 const pilot=finalMinutePilot(by.math,gradeOf(p.cls)),shown=pilot.row||timedRows[0];
 const speedLine=el('div',{},el('strong',{text:'سرعة الحساب: '+finalMinutePilotLabel(pilot)}),...(shown?[' | '+finalTimedEvidence(shown)+(shown.seconds===90?' (وقت ممتد)':'')]:[]));
 root.append(el('section',{cls:'assessment-a4-speed'},speedLine,...(obs?[el('div',{text:'ملاحظة المعلّم: '+obs.text})]:[])));
 if(needs.length)root.append(el('p',{cls:'assessment-print-review',text:'مهارات تحتاج مراجعة الدليل: '+needs.length+'. استكملها قبل اتخاذ قرار.'}));
 root.append(el('footer',{cls:'assessment-a4-foot'},el('p',{text:'* فرق خطوات على السلّم: المتوقع للصف '+expected+'، والنقطة هي المقاس والمعيّن هو المتوقع. علامة + تعني فوق المتوقع. التقدير العام مبني على أدنى تقدير بين المهارات الأساسية عند اكتمالها، وليس مستوى مقاسًا للمادة.'}),el('p',{text:'هذا تقدير محلي يوجّه الدعم، لا معيار دولي ولا حكم نهائي. التقرير للاستخدام المدرسي.'})));return root;
}
function finalTeacherReport(root){
 if(!finalTeacherOn()){screen='teacherGate';render();return;}const roster=finalRoster(),data=finalBuildDataset(roster),groups=finalGroups(),people=finalScopeStudents(roster);
 if(finalState.focus&&!people.some(x=>x.key===finalState.focus))finalState.focus=null;
 const scope=finalState.cls==='all'?'المدرسة حسب القائمة الحالية':'الشعبة '+finalWesternText(finalState.cls);
 const panel=el('main',{cls:'main-card assessment-report'+(finalState.focus?' assessment-individual-mode':'' )},el('h2',{text:'لوحة المعلّم | التقييم والتقارير'}));root.append(panel);
 const actions=el('div',{cls:'assessment-actions'},el('a',{href:'rubric.html',cls:'btn secondary',text:'الروبريك المختصر'}),finalState.focus||finalState.tab==='stats'?finalButton(finalState.focus?'طباعة التقرير الفردي | A4':'طباعة الإحصائيات',()=>window.print(),'secondary'):null,finalButton('خروج المعلّم',()=>{finalTeacherSet(false);Object.assign(finalState,{focus:null,cls:'all',subject:'all',tab:'classes',rating:'all',query:''});screen='login';render();},'ghost'));panel.append(actions);
 if(!finalState.focus){const tabs=el('nav',{cls:'assessment-tabs','aria-label':'أقسام لوحة المعلّم'});for(const [id,label] of [['classes','الصفوف'],['stats','الإحصائيات']]){const b=finalButton(label,()=>{finalState.tab=id;render();},'assessment-tab');b.setAttribute('aria-pressed',String(finalState.tab===id));tabs.append(b);}panel.append(tabs);}
 const lenses=el('div',{cls:'assessment-lenses'},finalState.focus?null:finalSelect('assessment-scope','النطاق',[['all','كل الصفوف والشعب'],...classKeys().map(x=>[x,'الشعبة '+finalWesternText(x)])],finalState.cls,x=>{finalState.cls=x;finalState.focus=null;}),finalSelect('assessment-subject','المادة',[['all','كل المواد'],['ar','العربية فقط'],['en','الإنجليزية فقط'],['math','الرياضيات فقط']],finalState.subject,x=>{finalState.subject=x;}),!finalState.focus&&finalState.tab==='classes'?finalSelect('assessment-rating','التقدير العام للدعم',[['all','كل التقديرات'],...RAZI.classification.map((x,i)=>['rank-'+i,x]),['incomplete','دليل غير مكتمل'],['conflict','دليل متعارض'],['older','إصدار سابق']],finalState.rating,x=>{finalState.rating=x;}):null);
 panel.append(lenses,el('p',{cls:'assessment-print-scope',text:scope+' | '+groups.map(g=>FINAL_SUBJECTS[g]).join('، ')}));
 if(finalState.focus){const p=roster.rows.get(finalState.focus);panel.append(finalButton('العودة إلى الصفوف',()=>{finalState.focus=null;finalState.tab='classes';render();},'ghost assessment-back-classes'));finalProfile(panel,p,data,groups);return;}
 panel.append(el('p',{cls:'note assessment-local-caption',text:FINAL_LOCAL_NOTE}));
 if(finalState.tab==='stats'){
  finalSummary(panel,people,data,groups,scope);if(finalState.cls==='all')finalSectionSummary(panel,people,data,groups);return;
 }
 finalImportControls(panel,!people.some(x=>data.byPerson.has(x.key)));
 if(roster.ambiguous||data.stale)panel.append(el('p',{cls:'note',text:'استُبعدت سجلات غير واضحة من الحساب. التباس في القائمة: '+roster.ambiguous+'؛ سجلات محلية لا تطابق قائمة قابلة للاستخدام: '+data.stale+'.'}));
 if(groups.length>1)panel.append(el('p',{cls:'note assessment-filter-rule',text:'عند اختيار كل المواد، يظهر الطالب إذا طابق التقدير المختار في مادة واحدة على الأقل. ولتصفية مادة بعينها، اخترها أولًا.'}));
 finalClasses(panel,people,data,groups);
 const older=el('section',{cls:'assessment-legacy'});renderSubjectCodeReader(older);panel.append(older);
}
