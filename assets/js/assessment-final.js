/* Al-Razi assessment edition. Static UI gating is not authentication or guaranteed form submission. */
'use strict';
const FINAL_TEACHER='razi_assessment_teacher_session_v1', FINAL_STORE='razi_assessment_sheet_v1', FINAL_SPEED_NOTES='razi_assessment_speed_notes_v1';
const FINAL_SUBJECTS={ar:'اللغة العربية',en:'اللغة الإنجليزية',math:'الرياضيات'};
const FINAL_SKILL_NAMES={ar_read:'الفهم والاستيعاب',ar_dict:'الإملاء',ar_listen:'الاستماع',ar_vocab:'المفردات',en_read:'فهم المقروء بالإنجليزية',en_dict:'الإملاء بالإنجليزية',en_listen:'الاستماع بالإنجليزية',en_vocab:'المفردات بالإنجليزية',math_ops:'الأعداد والعمليات',math_word:'المسائل الكلامية',math_speed:'سرعة الحساب'};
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
const finalState={subject:'all',cls:'all',focus:null,notice:'',studentViewing:new Map()};
function finalName(s){return String(s??'').normalize('NFC').replace(/[|\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();}
function finalTeacherOn(){try{return !session&&sessionStorage.getItem(FINAL_TEACHER)==='1';}catch{return false;}}
function finalTeacherSet(on){try{on?sessionStorage.setItem(FINAL_TEACHER,'1'):sessionStorage.removeItem(FINAL_TEACHER);}catch{}}
function finalButton(text,action,kind=''){const b=el('button',{cls:'btn '+kind,type:'button',text});b.onclick=action;return b;}
function finalLoginLinks(card){
 const rail=el('footer',{cls:'assessment-login-links'},el('a',{href:'rubric.html',text:'الاطلاع على الروبرك المختصر'}),finalButton('دخول المعلّم',()=>{session=null;chosenSubject=null;screen='teacherGate';render();},'assessment-teacher-link'));card.append(rail);
}
function finalGate(root){
 if(screen!=='teacherGate'){finalTeacherSet(false);screen='login';renderLogin(root);return;}
 const card=el('section',{cls:'main-card gate-card assessment-teacher-gate'},el('h2',{text:'دخول المعلّم'}));const message=el('p',{cls:'note',role:'status'}),label=el('label',{for:'assessment-teacher-pin',text:'رمز دخول المعلّم'}),pin=el('input',{type:'password',inputmode:'numeric',autocomplete:'off',id:'assessment-teacher-pin',dir:'ltr'}),f=el('form',{},label,pin,el('button',{cls:'btn mt',type:'submit',text:'دخول'}),message);
 f.onsubmit=async e=>{e.preventDefault();let ok;try{ok=await finalTeacherPinMatches(pin.value.trim());}catch(err){if(f.isConnected)message.textContent=err.message==='config'?'راجع إعداد رمز المعلّم في ملف «معلومات».':'افتح الموقع عبر رابط HTTPS الآمن للمعلّم.';return;}if(!f.isConnected)return;if(!ok){message.textContent='الرمز غير صحيح.';pin.value='';pin.focus();return;}session=null;chosenSubject=null;finalState.focus=null;finalTeacherSet(true);go('report','teacher');};
 card.append(f,finalButton('العودة لاختيار الصف والاسم',()=>{finalTeacherSet(false);screen='login';render();},'ghost'));root.append(card);
}
function finalBoot(){
 const page=document.body.dataset.page;screen='login';
 if(page==='report'){screen=finalTeacherOn()?'teacher':'teacherGate';render();return;}
 if(page==='test')try{const route=JSON.parse(sessionStorage.getItem('razi_v13_route')||'null');if(route?.page==='test'&&route.session&&Object.hasOwn(FINAL_SUBJECTS,route.subject)){
  const found=finalRoster().rows.get(finalRosterKey(route.session.cls,route.session.sid));if(found&&finalName(route.session.name)===found.normal){session={name:found.name,cls:found.cls,sid:found.sid};chosenSubject=route.subject;loadProg();const sk=skillById(route.extra),st=sk&&skillState(sk.id);if(sk&&sk.group===chosenSubject&&sk.type!=='aloud'&&(st?.status==='active'||sk.type==='speed'&&st?.status==='done')){testCtx={skill:sk,st};screen='test';}else screen='home';}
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
function finalCompact(g){
 const r=resultPayload(),ks=liveAssessmentSkills(g).filter(k=>k.type!=='speed'),marks=ks.map(k=>Number.isInteger(r.s[k.id])?String(r.s[k.id]):r.s[k.id]==='s'?'s':'_').join('');
 const errors=ks.map(k=>r.s[k.id]===9&&whole(r.m[k.id]?.e,0,100)?String(Math.min(2,r.m[k.id].e)):'_').join('');
 const rounds=g==='math'?minuteRounds(r.m.math_speed):[],speed=g!=='math'?'x':r.s.math_speed==='s'?'s':rounds.map(x=>x.correct.toString(36)).join('_')||'x';
 const h='razi-r-'+g+' | '+finalName(r.n)+' | '+finalName(r.c),body=b64urlEncode([String(r.i),r.d.replaceAll('-',''),marks,errors,speed,rounds[0]?.seconds||0].join('.'));return h+' | '+body+'.'+checksum(h+'|'+body);
}
function finalDecode(line){
 const m=String(line).trim().match(/^razi-r-(ar|en|math)\s*\|\s*([^|\n]{1,150})\s*\|\s*([^|\n]{1,48})\s*\|\s*([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{2})$/u);if(!m)return null;
 const [,g,name,cls,body,check]=m,h='razi-r-'+g+' | '+finalName(name)+' | '+finalName(cls),keys=liveAssessmentSkills(g).filter(k=>k.type!=='speed');if(!gradeOf(cls)||checksum(h+'|'+body)!==check)return null;
 try{
  const x=b64urlDecode(body).split('.');if(x.length!==6)return null;
  const [sid,date,marks,extra,speed,seconds]=x;if(!/^\d{1,24}$/.test(sid)||!/^20\d{6}$/.test(date)||!new RegExp('^[0-9s_]{'+keys.length+'}$').test(marks)||!new RegExp('^[012_]{'+keys.length+'}$').test(extra))return null;
  const d=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6);if(!dayValid(d))return null;
  const s={},meta={};keys.forEach((k,i)=>{s[k.id]=marks[i]==='s'?'s':marks[i]==='_'?null:+marks[i];if(marks[i]==='9'&&extra[i]!=='_')meta[k.id]={e:+extra[i]};});
  if(g!=='math'&&(speed!=='x'||seconds!=='0'))return null;
  if(g==='math'){
   if(speed==='s'&&seconds==='0')s.math_speed='s';else if(speed==='x'&&seconds==='0')s.math_speed=null;else{
    if(!/^[0-9a-z]{1,4}(?:_[0-9a-z]{1,4}){0,2}$/.test(speed)||!['60','90'].includes(seconds))return null;
    const scores=speed.split('_').map(x=>parseInt(x,36));if(scores.some(x=>x>6000)||seconds==='90'&&scores.length>2)return null;
    s.math_speed=null;meta.math_speed={mode:'minute',pool:'basic-v1',rounds:scores.map(correct=>({correct,seconds:+seconds}))};
   }
  }
  return {v:1,r:13,n:finalName(name),c:finalName(cls),i:sid,d,s,m:meta,subjectGroup:g};
 }catch{return null;}
}
function finalStudentResult(root){
 if(!session||!Object.hasOwn(FINAL_SUBJECTS,chosenSubject)||!subjectReady(chosenSubject)){screen=session?'home':'login';render();return;}
 const g=chosenSubject,code=finalCompact(g),url=finalForm(g),panel=el('main',{cls:'main-card subject-home final-student-result'},el('h2',{text:'تسليم نتيجة '+FINAL_SUBJECTS[g]}),el('p',{},session.name+' | الصف ',el('bdi',{dir:'ltr',text:session.cls})));root.append(panel);
 const status=el('p',{cls:'note',role:'status'}),field=el('textarea',{cls:'subject-result-code',readonly:'',rows:'3',dir:'ltr','aria-label':'كود تسليم نتيجة المادة'});field.value=code;
 const memoKey=JSON.stringify([session.sid,session.cls,g,code,url]),state=finalState.studentViewing.get(memoKey)||{};finalState.studentViewing.set(memoKey,state);
 const sequence=el('ol',{cls:'student-result-steps','aria-label':'خطوات تسليم النتيجة'},...['انسخ الكود','ألصقه في النموذج وأرسله','عُد هنا واعرض ملخّصك'].map((t,i)=>el('li',{},el('span',{'aria-hidden':'true',text:['١','٢','٣'][i]}),el('strong',{text:t}))));
 panel.append(sequence,field,finalButton('نسخ كود نتيجة المادة',async()=>{try{await navigator.clipboard.writeText(code);status.textContent='نُسخ الكود.';}catch{field.focus();field.select();status.textContent='الكود محدّد. انسخه من جهازك.';}}),status);
 if(!url)panel.append(el('p',{cls:'note',text:'لم يضبط المعلّم رابط التسليم المعتمد لهذه المادة بعد. احتفظ بالكود واطلب الرابط من المعلّم؛ الاطلاع الذاتي غير متاح حتى يضبط الرابط.'}));
 else{
  const link=el('a',{cls:'btn secondary',href:url,target:'_blank',rel:'noopener noreferrer',text:'فتح رابط تسليم النتيجة'}),confirm=el('input',{type:'checkbox',id:'after-submitting'}),pin=el('input',{type:'password',inputmode:'numeric',maxlength:'4',autocomplete:'off',id:'student-result-pin',dir:'ltr'}),message=el('p',{cls:'note',role:'status'}),go=el('button',{type:'submit',cls:'btn',text:'عرض نتيجة هذه المادة'}),out=el('div',{cls:'assessment-student-summary'});
  const after=el('label',{for:'after-submitting',cls:'assessment-check'},confirm,' أرسلت الكود عبر رابط التسليم وعدت إلى هذه الصفحة.'),label=el('label',{for:'student-result-pin',text:'رمز الاطلاع على النتيجة'}),form=el('form',{cls:'assessment-student-unlock'},label,pin,go,message);form.hidden=true;
  const open=finalButton('فتح الاطلاع على نتيجة المادة',()=>{if(!state.opened||!confirm.checked)return;form.hidden=false;pin.focus();},'secondary');
  const update=()=>{confirm.disabled=!state.opened;open.disabled=!state.opened||!confirm.checked;pin.disabled=open.disabled;go.disabled=open.disabled;if(open.disabled)form.hidden=true;};
  link.addEventListener('click',()=>{state.opened=true;update();});confirm.onchange=()=>{if(!confirm.checked)out.replaceChildren();update();};
  form.onsubmit=e=>{e.preventDefault();if(!state.opened||!confirm.checked)return;if(pin.value.trim()!==finalStudentPin()){message.textContent='رمز الاطلاع غير صحيح.';pin.value='';out.replaceChildren();return;}message.textContent='';const r=resultPayload(),cards=el('div',{cls:'assessment-student-skills'}),grade=gradeOf(session.cls);for(const k of liveAssessmentSkills(g)){
   const x=finalMeasurement({status:'current',snapshot:r},k,session.cls),value=finalMeasurementText(x),card=el('section',{cls:'assessment-profile-skill'},el('h4',{text:FINAL_SKILL_NAMES[k.id]}),el('p',{cls:'note',text:value}));
   card.append(finalScale(x,grade?RAZI.expected[grade]:null,k));if(k.type==='speed'){const rows=minuteRounds(r.m?.[k.id]);card.append(el('p',{cls:'note',text:finalTimedWords(x,rows)}));if(rows.length)card.append(finalTimedProgress(rows));}cards.append(card);
  }out.replaceChildren(el('h3',{text:'ملخّص نتيجتك لهذه المادة'}),cards,el('p',{cls:'note',text:'الفارق بخطوات على مستويات هذا الاختبار، وليس نسبةً من التعلم. يراجع المعلّم تفسير الدليل والتقرير التفصيلي.'}));};update();
  panel.append(link,el('p',{cls:'note',text:'التأكيد يدوي؛ لا تستطيع المنصة التحقق من أن النموذج الخارجي استلم ردّك.'}),after,open,form,out);
 }
 panel.append(el('p',{cls:'note',text:'الكود يحتوي على بيانات تقييم مرمّزة، لا مشفّرة. شاركه فقط عبر القناة المدرسية المعتمدة.'}),finalButton('العودة إلى المادة',()=>{screen='home';render();},'ghost'));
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
   const rounds=minuteRounds(m).filter(y=>y.correct<=6000);values[k.id]=v==='s'?'s':null;if(v==='s'||rounds.length)count++;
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
 if(codes.length>2500){finalState.notice='قسّم دفعة الاستيراد إلى دفعات لا تتجاوز ٢٥٠٠ كود.';return;}
 const db=finalCurrentDb(),seen=new Set(db.map(finalSnapId)),roster=finalRoster();let n=0,dupes=0,bad=0,old=0;
 for(const c of codes){
  if(c.startsWith('RAZI-S1-')){old++;continue;}
  const raw=c.startsWith('razi-r-')?finalDecode(c):/^RAZI[1234]-[A-Za-z0-9_-]{1,40000}$/u.test(c)?parseCode(c):null;if(!raw){bad++;continue;}
  const records=(raw.subjectGroup?[raw.subjectGroup]:Object.keys(FINAL_SUBJECTS)).map(g=>finalSnapshot(raw,g,roster)).filter(Boolean);if(!records.length){bad++;continue;}
  for(const x of records){const id=finalSnapId(x);if(seen.has(id)){dupes++;continue;}db.push(x);seen.add(id);n++;}
 }
 try{if(n)localStorage.setItem(FINAL_STORE,JSON.stringify(db));finalState.notice='أضيفت '+n+' نتيجة مادة، وتُجاهل '+dupes+' نسخة مكررة، ولم يُعتمد '+bad+' كود غير صالح أو غير مطابق للقائمة.'+(old?' لم تُدمج '+old+' من أكواد RAZI-S1 القديمة؛ تُقرأ في قسمها فقط.':'');}
 catch{finalState.notice='تعذّر حفظ الدفعة. لم تُضَف نتائج جديدة. راجع مساحة تخزين المتصفّح.';}
}
function finalImportControls(panel,empty){
 const imp=el('details',{cls:'assessment-import'},el('summary',{text:'استيراد أكواد النتائج من Microsoft Forms'}));imp.open=empty||!!finalState.notice;
 const tip=el('p',{cls:'note assessment-import-tip',text:'عنوان سؤال النموذج: «'+FINAL_IMPORT_QUESTION+'». نقرأ إجابات هذا السؤال فقط، ونطابقها مع القائمة المدرسية. المعالجة محلية، ولا يُرفع ملف الردود إلى الموقع.'});
 const ta=el('textarea',{id:'assessment-paste',rows:'4',dir:'auto',placeholder:'الصق الجدول أو عمود أكواد النتائج'}),fl=el('input',{id:'assessment-excel',type:'file',accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const run=el('button',{cls:'btn',type:'submit',text:'استيراد النص'}),upload=el('button',{cls:'btn secondary',type:'submit',text:'استيراد ملف Excel'});
 const form=el('form',{cls:'assessment-import-option'},el('label',{for:'assessment-paste',text:'١. الصق الردود دفعة واحدة'}),el('p',{cls:'note',text:'انسخ الجدول من Excel مع صف عناوين الأعمدة، أو انسخ عمود الأكواد وحده.'}),ta,run);
 const xl=el('form',{cls:'assessment-import-option'},el('label',{for:'assessment-excel',text:'٢. اختر ملف Excel من Microsoft Forms'}),el('p',{cls:'note',text:'نزّل ملف الردود بصيغة ‎.xlsx‎ من تبويب الردود، واختره هنا.'}),fl,upload);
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
 const rank=raziRank(v,gradeOf(cls),rec.r,m?.e);return rank===null?{type:'none'}:{type:'level',value:v,rank,e:m?.e};
}
function finalMeasurementText(x){return x.type==='level'?RAZI.classification[x.rank]:x.type==='timed'?x.best+' صحيحة في '+x.seconds+' ثانية':x.type==='conflict'?'دليل متعارض':x.type==='older'?'إصدار سابق غير مقارن':x.type==='skip'?'تمّ التخطي · لم تُقَس':x.type==='provisional'?'محاولة غير مكتملة':'لا توجد نتيجة مقاسة';}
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
 const diff=expected-x.value,steps=n=>n===1?'خطوة واحدة':n===2?'خطوتان':n+' خطوات';
 return {value:x.value,expected,diff,label:diff>0?'الفجوة: '+steps(diff)+' على سلّم الروبرك':diff<0?'فوق المستوى المتوقع (الفارق: '+steps(-diff)+')':'لا فجوة في المستوى عن المتوقع'};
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
const FINAL_TIMED_NOTE_LABELS={none:'لا ملاحظة بعد',steady:'إيقاع مناسب في هذه العيّنة',recheck:'تعثّر ملحوظ؛ أعد التحقق',conditions:'ظروف القياس تحتاج مراجعة'};
function finalTimedWords(x,rows){
 if(x.type==='skip')return 'لم يُجرَ هذا القياس؛ لا وصف للإيقاع.';
 if(x.type==='provisional')return 'القياس الزمني غير مكتمل. أعده في ظروف مناسبة قبل وصف الإيقاع.';
 if(x.type!=='timed')return 'لا يتوفر قياس زمني قابل للوصف.';
 if(x.best===0)return 'لم تُسجّل إجابة صحيحة في المحاولة المقاسة. تحقّق من فهم المطلوب أو ظروف القياس ثم أعد الفحص؛ هذا ليس حكمًا على الطالب.';
 const same=rows.filter(r=>r.seconds===x.seconds),n=same.length;
 return n>1?'رُصدت '+n+' محاولات بزمن '+x.seconds+' ثانية. راجع انتظام الأداء دون اشتراط سرعة عالية.':'رُصدت محاولة واحدة مدتها '+x.seconds+' ثانية. إذا بدا تعثّر واضح، أعد القياس قبل الحكم.';
}
function finalTimedNote(entry){
 const key=finalSnapId(entry),wrap=el('div',{cls:'assessment-timed-note'}),read=()=>{try{const x=JSON.parse(localStorage.getItem(FINAL_SPEED_NOTES)||'{}');return plainObj(x)?x:{};}catch{return {};}};
 const sel=el('select',{'aria-label':'ملاحظة المعلم عن إيقاع الحساب'}),readable=el('p',{cls:'assessment-note',role:'status'});
 for(const [v,text] of Object.entries(FINAL_TIMED_NOTE_LABELS))sel.append(el('option',{value:v,text}));
 function paint(){const val=read()[key];sel.value=Object.hasOwn(FINAL_TIMED_NOTE_LABELS,val)?val:'none';readable.textContent='ملاحظة المعلّم على هذه العيّنة: '+FINAL_TIMED_NOTE_LABELS[sel.value];}
 sel.onchange=()=>{if(!finalTeacherOn())return;try{const docs=read();docs[key]=sel.value;localStorage.setItem(FINAL_SPEED_NOTES,JSON.stringify(docs));paint();}catch{readable.textContent='تعذّر حفظ الملاحظة في المتصفّح.';}};paint();
 wrap.append(readable,el('p',{cls:'note',text:'وصف يكتبه المعلّم بعد مراجعة الظروف والدقة. لا توجد حدود رقمية معتمدة للتقدير اللفظي، وعدد الإجابات المحاوَلة غير مضمّن في الكود لحساب نسبة الدقة.'}),el('label',{cls:'assessment-timed-editor'},'تعديل الملاحظة ',sel));return wrap;
}
function finalTimedProgress(rows){
 const valid=Array.isArray(rows)?rows.filter(x=>whole(x.correct,0,6000)&&[60,90].includes(x.seconds)):[],box=el('div',{cls:'assessment-timed-private'});
 for(const secs of [60,90]){const sample=valid.filter(x=>x.seconds===secs);if(!sample.length)continue;const ceiling=Math.max(1,...sample.map(x=>x.correct));box.append(el('p',{cls:'note',text:'محاولات '+secs+' ثانية؛ أعلى قيمة في المجموعة '+ceiling+'، وليست حدًا للتقييم.'}));for(const [i,x] of sample.entries()){
  let p=el('progress',{value:x.correct,max:ceiling,'aria-label':'المحاولة '+(i+1)+': '+x.correct+' صحيحة في '+secs+' ثانية'});box.append(el('div',{cls:'assessment-timed-row'},el('span',{text:'محاولة '+(i+1)+' · '+x.correct+' صحيحة'}),p));}}
 return box;
}
function finalTCell(tag,text,opts={}){return el(tag,{...opts,text:String(text??'')});}
function finalScoreCard(label,value,note){return el('div',{cls:'assessment-metric'},el('span',{text:label}),el('strong',{text:String(value)}),el('small',{text:note}));}
function finalSummary(host,people,data,groups,scope){
 const n=finalCounts(people,data,groups),panel=el('section',{cls:'assessment-summary'},el('h3',{text:scope+' | ملخّص التغطية'}));
 panel.append(el('div',{cls:'assessment-metrics'},finalScoreCard('طلاب القائمة',n.total,'في النطاق المختار'),finalScoreCard('لديهم قياس في النطاق',n.coveredAny,'قياس صالح واحد على الأقل'),finalScoreCard('قياس مكتمل لكل المهارات المعروضة',n.coveredAll,'من قائمة الطلاب نفسها'),finalScoreCard('تحتاج مراجعة دليل',n.pendingReview,'تعارض، إصدار سابق، أو محاولة زمنية ناقصة')));
 panel.append(el('p',{cls:'note',text:'الإحصاءات للطلاب الموجودين في القائمة المحلية وللأكواد المعتمدة منها فقط. النقص أو التخطي ليس صفرًا؛ نسب بلوغ المتوقع تُحسب من النتائج المثبّتة لهذه المهارة، لا من كامل القائمة.'}));
 const selected=n.skills.filter(x=>x.k.type!=='speed'),cols=['المهارة','مقاس / بالقائمة','دعم مكثّف','دعم','يلبّي المتوقع','متميّز','بلغ المتوقع','دليل غير مكتمل'];
 const table=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),b=el('tbody');
 for(const a of selected){const m=a.level.reduce((v,x)=>v+x,0),met=a.level[2]+a.level[3];const pc=m?el('span',{cls:'assessment-rate'},el('span',{text:met+' من '+m}),el('bdi',{dir:'ltr',text:Math.round(100*met/m)+'%'})):el('span',{text:'غير متاح'});const tags=[a.notMeasured?'غير مقاس '+a.notMeasured:'',a.conflict?'متعارض '+a.conflict:'',a.older?'سابق '+a.older:''].filter(Boolean).join('، ')||'لا نقص';b.append(el('tr',{},finalTCell('th',FINAL_SKILL_NAMES[a.k.id],{scope:'row'}),finalTCell('td',m+' / '+n.total,{dir:'ltr','data-label':cols[1]}),...a.level.map((x,i)=>finalTCell('td',x,{'data-label':cols[i+2]})),el('td',{'data-label':cols[6]},pc),finalTCell('td',tags,{'data-label':cols[7]})));}
 if(selected.length){table.append(b);panel.append(el('div',{cls:'assessment-table-wrap'},table));}
 const timed=n.skills.find(x=>x.k.type==='speed');if(timed){const groups2=new Map();for(const x of timed.timed){const key=x.seconds+'|'+x.pool,arr=groups2.get(key)||[];arr.push(x.best);groups2.set(key,arr);}const block=el('section',{cls:'assessment-review'},el('h4',{text:'سرعة الحساب · مؤشر منفصل بلا مستوى صفّي'}));
  for(const [key,arr] of groups2){arr.sort((a,b)=>a-b);const middle=Math.floor(arr.length/2),median=arr.length%2?arr[middle]:(arr[middle-1]+arr[middle])/2,[seconds,pool]=key.split('|');block.append(el('p',{text:seconds+' ثانية'+(pool==='basic-v1'?' · العمليات الأساسية':' · نسخة سابقة من المؤقّت')+' | عدد الطلبة: '+arr.length+' | وسيط الصحيح: '+median}));}
  if(!groups2.size)block.append(el('p',{text:'لا توجد محاولات زمنية صالحة في هذا النطاق.'}));block.append(el('p',{cls:'note',text:'وقت عادي وممتد لا يُدمجان؛ لا تدخل السرعة في تصنيف المهارات ذي المستويات.'}));panel.append(block);
 }
 host.append(panel);
}
function finalSectionSummary(host,people,data,groups){
 const sec=el('details',{cls:'assessment-sections'},el('summary',{text:'نظرة على التغطية حسب الشعب'})),by=new Map();
 for(const p of people){let list=by.get(p.cls);if(!list){list=[];by.set(p.cls,list);}list.push(p);}
 const cols=['الشعبة','طلاب القائمة','أي دليل مقاس','تغطية كل المهارات المعروضة','دليل يحتاج مراجعة','التقرير'];const t=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
 for(const [cls,ps] of by){const x=finalCounts(ps,data,groups);body.append(el('tr',{},finalTCell('th',cls,{scope:'row',dir:'ltr'}),...([x.total,x.coveredAny,x.coveredAll,x.pendingReview].map((v,i)=>finalTCell('td',v,{'data-label':cols[i+1]}))),el('td',{'data-label':cols[5]},finalButton('فتح الشعبة',()=>{finalState.cls=cls;render();},'ghost'))));}
 t.append(body);sec.append(el('p',{cls:'note',text:'توزيع التغطية في الفلتر الحالي، لا ترتيب للشعب بحسب دقة المهارات.'}),t);host.append(sec);
}
function finalProfile(host,p,data,groups){
 const g=gradeOf(p.cls),by=data.byPerson.get(p.key)||{},scope=groups.map(x=>FINAL_SUBJECTS[x]).join('، ');
 const a=el('article',{cls:'assessment-profile'},el('h2',{text:'التقرير الفردي'}),el('p',{},el('strong',{text:p.name}),' | الصف ',el('bdi',{dir:'ltr',text:p.cls}),' | '+scope),el('p',{cls:'assessment-note',text:'التقرير يصف الأدلة الحالية لكل مهارة. تحقّق من الحالات المتعارضة أو غير المكتملة بعينة جديدة أو ملاحظة صفية قبل تثبيت قرار دعم. الفجوة فرق في ترتيب مستويات الروبرك، لا نسبة من التعلّم.'}));
 const proposals=[], review=[], strengths=[];
 for(const group of groups){const s=by[group],b=el('section',{cls:'assessment-subject-profile'},el('h3',{text:FINAL_SUBJECTS[group]}));if(s?.date)b.append(el('p',{cls:'note'},'آخر تاريخ مسجّل للمادة: ',el('bdi',{dir:'ltr',text:s.date})));
  if(s?.status==='conflict')b.append(el('p',{cls:'assessment-note',text:'وصلت نتائج مختلفة في التاريخ نفسه. أوقِف تفسير نتائج هذه المادة مؤقتًا وراجع العيّنات مع المعلّم.'}));
  if(s?.olderCount)b.append(el('p',{cls:'note',text:'نتائج سابقة غير مقارنة: '+s.olderCount+'؛ لا تُستخدم لإظهار تقدّم أو تراجع.'}));
  const keys=liveAssessmentSkills(group),cols=['المهارة','الدليل','التقييم الإرشادي','الموضع والفجوة'];const t=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
  for(const k of keys){const x=finalMeasurement(s,k,p.cls),name=FINAL_SKILL_NAMES[k.id];
   const value=x.type==='level'?(x.value?'المستوى '+x.value+' من ٩':'المستوى ٠ · لم يثبت الأول'):x.type==='timed'?finalMeasurementText(x):'لا يوجد مستوى مثبت';
   const visual=el('td',{'data-label':cols[3],cls:'assessment-skill-visual'},finalScale(x,RAZI.expected[g],k));if(k.type==='speed'){const rows=minuteRounds(s?.snapshot?.m[k.id]);visual.append(el('p',{cls:'note',text:finalTimedWords(x,rows)}));if(x.type==='timed')visual.append(finalTimedProgress(rows),finalTimedNote(s.snapshot));}
   body.append(el('tr',{},finalTCell('th',name,{scope:'row'}),...([value,finalMeasurementText(x)].map((v,i)=>finalTCell('td',v,{'data-label':cols[i+1]}))),visual));
   if(x.type==='level'&&x.rank<2){const level=Math.min(9,x.value+1),k0=k.type==='listen'?'listen':k.type==='vocab'?'vocab':k.id,row=ASSESSMENT_SUPPORT_MAP[k0]?.[level-1];if(row)proposals.push({name,group,level,x,row});}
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
 a.append(plan);host.append(a);
}
function finalSelect(name,label,options,value,change){const sel=el('select',{id:name});for(const [v,text] of options){const op=el('option',{value:v,text});sel.append(op);}sel.value=value;sel.onchange=()=>{change(sel.value);render();};return el('label',{for:name},el('span',{text:label}),sel);}
function finalTeacherReport(root){
 if(!finalTeacherOn()){screen='teacherGate';render();return;}const roster=finalRoster(),data=finalBuildDataset(roster),groups=finalGroups(),people=finalScopeStudents(roster);
 if(finalState.focus&&!people.some(x=>x.key===finalState.focus))finalState.focus=null;
 const scope=finalState.cls==='all'?'المدرسة حسب القائمة الحالية':'الشعبة '+finalState.cls;
 const panel=el('main',{cls:'main-card assessment-report'},el('h2',{text:'لوحة المعلّم | التقييم والتقارير'}));root.append(panel);
 const actions=el('div',{cls:'assessment-actions'},el('a',{href:'rubric.html',cls:'btn secondary',text:'الروبريك المختصر'}),finalButton('طباعة التقرير الظاهر / حفظ PDF',()=>window.print(),'secondary'),finalButton('خروج المعلّم',()=>{finalTeacherSet(false);finalState.focus=null;finalState.cls='all';finalState.subject='all';screen='login';render();},'ghost'));panel.append(actions);
 const lenses=el('div',{cls:'assessment-lenses'},finalSelect('assessment-scope','النطاق', [['all','المدرسة · كل الشعب'],...classKeys().map(x=>[x,'الشعبة '+x])],finalState.cls,x=>{finalState.cls=x;finalState.focus=null;}),finalSelect('assessment-subject','المادة',[['all','كل المواد'],['ar','العربية فقط'],['en','الإنجليزية فقط'],['math','الرياضيات فقط']],finalState.subject,x=>{finalState.subject=x;}));
 panel.append(lenses,el('p',{cls:'assessment-print-scope',text:scope+' | '+groups.map(g=>FINAL_SUBJECTS[g]).join('، ')}));
 if(finalState.focus){const person=roster.rows.get(finalState.focus);panel.append(finalButton('العودة للإحصاءات وقائمة الطلاب',()=>{finalState.focus=null;render();},'ghost'));finalProfile(panel,person,data,groups);return;}
 finalImportControls(panel,!people.some(x=>data.byPerson.has(x.key)));
 if(roster.ambiguous||data.stale)panel.append(el('p',{cls:'note',text:'استُبعدت سجلات غير واضحة من الحساب. التباس في القائمة: '+roster.ambiguous+'؛ سجلات محلية لا تطابق قائمة قابلة للاستخدام: '+data.stale+'.'}));
 finalSummary(panel,people,data,groups,scope);if(finalState.cls==='all')finalSectionSummary(panel,people,data,groups);
 const list=el('section',{cls:'assessment-students'},el('h3',{text:'تقارير الطلاب'})),filter=el('input',{type:'search',placeholder:'ابحث بالاسم أو الصف','aria-label':'بحث محلي عن طالب بالاسم أو الصف'}),out=el('div',{cls:'assessment-student-list'});list.append(filter,out);
 function draw(){const q=finalName(filter.value).toLowerCase(),subset=people.filter(x=>!q||finalName(x.name+' '+x.cls).toLowerCase().includes(q));out.replaceChildren();if(!subset.length){out.append(el('p',{cls:'note',text:'لا يوجد طالب مطابق في هذا النطاق.'}));return;}
  out.append(el('p',{cls:'note',text:'المطابقون: '+subset.length+(subset.length>100?'؛ تظهر أول ١٠٠ نتيجة. اختر الشعبة أو ابحث بالاسم.':'')}));
  for(const p of subset.slice(0,100)){const by=data.byPerson.get(p.key)||{},states=groups.map(g=>{const s=by[g];return FINAL_SUBJECTS[g]+': '+(s?.status==='current'?'نتيجة مستوردة':s?.status==='older'?'إصدار سابق':s?.status==='conflict'?'دليل متعارض':'لا تسليم');});out.append(el('div',{cls:'assessment-person'},el('div',{},el('strong',{text:p.name}),' | ',el('bdi',{dir:'ltr',text:p.cls}),el('p',{cls:'note',text:states.join(' · ')})),finalButton('فتح التقرير الفردي',()=>{finalState.focus=p.key;render();},'secondary')));}
 }
 filter.oninput=draw;draw();panel.append(list);
 const older=el('section',{cls:'assessment-legacy'});renderSubjectCodeReader(older);panel.append(older);
}
