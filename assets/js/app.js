/* ===== سجل المهارات ===== */
var MAX_LEVEL=9, READ_PASS={ar:70,en:70}, STREAK_TO_PASS=2, STRIKES_MAX=3;
var GROUPS=[
  {id:'ar',name:'مهارات اللغة العربية'},
  {id:'en',name:'مهارات اللغة الإنجليزية'},
  {id:'math',name:'مهارات الحساب'}
];
var SKILLS=[
  {id:'ar_read',group:'ar',name:'فهم النص المقروء',type:'read',lang:'ar'},
  {id:'ar_aloud',group:'ar',name:'القراءة الجهرية',type:'aloud',lang:'ar'},
  {id:'ar_dict',group:'ar',name:'الإملاء والكتابة من السماع',type:'dict',lang:'ar'},
  {id:'ar_listen',group:'ar',name:'فهم المسموع',type:'listen',lang:'ar'},
  {id:'ar_vocab',group:'ar',name:'المفردات: المرادفات والأضداد',type:'vocab',lang:'ar'},
  {id:'en_read',group:'en',name:'فهم النص المقروء بالإنجليزية',type:'read',lang:'en'},
  {id:'en_aloud',group:'en',name:'القراءة الجهرية بالإنجليزية',type:'aloud',lang:'en'},
  {id:'en_dict',group:'en',name:'الإملاء والكتابة من السماع بالإنجليزية',type:'dict',lang:'en'},
  {id:'en_listen',group:'en',name:'فهم المسموع بالإنجليزية',type:'listen',lang:'en'},
  {id:'en_vocab',group:'en',name:'المفردات الإنجليزية: المرادفات والأضداد',type:'vocab',lang:'en'},
  {id:'math_ops',group:'math',name:'أساسيات الحساب والحسّ العددي',type:'mathops',lang:'ar'},
  {id:'math_word',group:'math',name:'حلّ المسائل اللفظية',type:'mathword',lang:'ar'}
];
var names=['فهم القراءة','القراءة بصوت عالٍ','الإملاء (الكتابة مما تسمع)','فهم الاستماع','معاني الكلمات'];
var descriptions=['قراءة نص واختيار إجابته','قراءة جملة بالميكروفون','كتابة الحرف أو النص المسموع','الاستماع إلى نص وفهمه','فهم معنى الكلمة أو ضدها'];
SKILLS.forEach(function(k,i){if(i<10){k.name=names[i%5]+(i>=5?' (إنجليزي)':'');k.desc=descriptions[i%5];}else{k.name=i===10?'الأعداد والعمليات':'المسائل الكلامية';k.desc=i===10?'فهم الأعداد وإجراء العمليات':'اختيار العملية المناسبة لحل مسألة';}});
SKILLS.push({id:'math_speed',group:'math',name:'سرعة الحساب',desc:'كم مسألة تحلّ بشكل صحيح في دقيقة؟',type:'speed',lang:'ar'});
function skillById(id){for(var i=0;i<SKILLS.length;i++)if(SKILLS[i].id===id)return SKILLS[i];return null;}
function bankFor(skill){return BANK13[skill.id]||null;}

/* ===== الحالة والتخزين ===== */
var session=null, prog=null, screen='gate';
function progKey(){return 'razi_prog_v13_'+session.sid;}
function freshProg(){var p={skills:{},started:Date.now()};SKILLS.forEach(function(k){p.skills[k.id]={lvl:1,strikes:0,streak:0,achieved:0,stoppedAt:null,status:'active',used:{}};});p.skills.math_speed.speedMode='minute';return p;}
function saveProg(){try{localStorage.setItem(progKey(),JSON.stringify(prog));}catch(e){}}
function loadProg(){
  try{
    var saved=localStorage.getItem(progKey());
    if(saved){prog=JSON.parse(saved);var old=prog.skills.math_speed;if(old&&old.speedMode!=='minute'){prog.legacyMathSpeed=old;prog.skills.math_speed=freshProg().skills.math_speed;prog.skills.math_speed.speedMode='minute';saveProg();}return true;}

  }catch(e){}
  prog=freshProg();return false;
}
function skillState(id){return prog.skills[id];}
function allDone(){return SKILLS.every(function(k){var s=prog.skills[k.id];return s.status==='done'||s.status==='skipped';});}
function completionPoints(st){return st.status==='skipped'?0:st.speedMode==='minute'?(st.rounds?.length||0)*MAX_LEVEL/2:st.achieved;}
function groupProgress(gid){
  var ks=SKILLS.filter(function(k){return k.group===gid;}),sum=0;
  ks.forEach(function(k){var s=prog.skills[k.id];sum+=completionPoints(s)/MAX_LEVEL;});
  return Math.round(100*sum/ks.length);
}
function overallProgress(){
  var sum=0;SKILLS.forEach(function(k){var s=prog.skills[k.id];sum+=completionPoints(s)/MAX_LEVEL;});
  return Math.round(100*sum/SKILLS.length);
}

/* ===== كود النتيجة ===== */
var B64C='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function b64urlEncode(str){
  var bytes=new TextEncoder().encode(str),bin='';
  for(var i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(b64){
  b64=b64.replace(/-/g,'+').replace(/_/g,'/');while(b64.length%4)b64+='=';
  var bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function checksum(str){
  var bytes=new TextEncoder().encode(str),h=0;
  for(var i=0;i<bytes.length;i++)h=(h*31+bytes[i])%3721;
  return B64C[Math.floor(h/61)]+B64C[h%61];
}
function makeCode(){
  var s={};SKILLS.forEach(function(k){var st=prog.skills[k.id];s[k.id]=st.status==='skipped'?'s':st.status==='done'?(st.achieved||0):null;});
  var meta={};SKILLS.forEach(function(k){var st=prog.skills[k.id],logs=st.log||[],sp=logs.filter(x=>x.ok);meta[k.id]={e:st.errors9,h:st.rush||0,dict:logs.filter(x=>!x.ok&&x.rule).reduce((acc,x)=>(acc[x.rule]=(acc[x.rule]||0)+1,acc),{}),ms:k.type==='speed'&&sp.length?Math.round(sp.reduce((sum,x)=>sum+x.ms,0)/sp.length):null};});
  meta.math_speed={mode:'minute',rounds:(prog.skills.math_speed.rounds||[]).map(x=>({correct:x.correct,seconds:x.seconds}))};
  s.math_speed=prog.skills.math_speed.status==='skipped'?'s':null;
  var payload={v:1,r:13,m:meta,c:session.cls,n:session.name,i:session.sid,d:new Date().toISOString().slice(0,10),s:s};
  var json=JSON.stringify(payload);
  return 'الاسم: '+session.name+'\nالصف: '+session.cls+'\nرقم الطالب: '+session.sid+'\n'+'RAZI1-'+b64urlEncode(json)+checksum(json);
}
function parseCode(code){
  code=String(code).trim().split(/\r?\n/).pop().trim();
  var m=code.match(/^RAZI1-([A-Za-z0-9\-_]+?)([A-Za-z0-9\-_]{2})$/);
  if(!m)return null;
  try{var json=b64urlDecode(m[1]);if(checksum(json)!==m[2])return null;var p=JSON.parse(json);if(!p||p.v!==1||!p.s)return null;return p;}catch(e){return null;}
}

/* ===== العرض الرئيسي ===== */
function render(){
  stopTestAudio();stopTestAudio=function(){};
  if('speechSynthesis' in window)window.speechSynthesis.cancel();
  var root=$('#app');root.innerHTML='';
  if(screen==='gate')renderGate(root);
  else if(screen==='login')renderLogin(root);
  else if(screen==='home')renderHome(root);
  else if(screen==='test')renderTest(root);
  else if(screen==='results')renderResults(root);
  else if(screen==='teacher')renderTeacher(root);
  else if(screen==='report')renderIndividualReport(root);
  window.scrollTo(0,0);
}

/* ===== بوابة الدخول ===== */
var GATE_CODES={student:'4034',teacher:'131991'};
function renderGate(root){
  var card=el('div',{cls:'main-card gate-card'});
  card.appendChild(el('h2',{text:'منصة مدرسة الرازي لقياس المهارات',cls:'center'}));
  card.appendChild(el('p',{cls:'center muted',text:'اختر نوع الدخول، ثم أدخل الرمز الخاص بك'}));
  var row=el('div',{cls:'gate-roles'});
  var stB=el('button',{cls:'btn big',text:'دخول الطالب'});
  var teB=el('button',{cls:'btn big secondary',text:'دخول المعلم'});
  row.append(stB,teB);card.appendChild(row);
  var form=el('div',{cls:'gate-form'});card.appendChild(form);
  function open(role){
    form.innerHTML='';
    form.appendChild(el('label',{text:role==='student'?'رمز الطالب':'رمز المعلم'}));
    var inp=el('input',{type:'password',inputmode:'numeric',autocomplete:'off'});inp.dir='ltr';inp.style.textAlign='center';
    var go=el('button',{cls:'btn mt',text:'دخول'});
    var err=el('p',{cls:'note gate-err'});
    function submit(){
      if(inp.value.trim()===GATE_CODES[role]){if(role==='student'){screen='login';render();}else go('report','teacher');}
      else{err.textContent='الرمز غير صحيح، حاول مرة أخرى.';inp.value='';inp.focus();}
    }
    go.addEventListener('click',submit);
    inp.addEventListener('keydown',function(e){if(e.key==='Enter')submit();});
    form.append(inp,go,err);inp.focus();
  }
  stB.addEventListener('click',function(){open('student');});
  teB.addEventListener('click',function(){open('teacher');});
  root.appendChild(card);
}

/* ===== شاشة الدخول ===== */
function classKeys(){return Object.keys(window.PQ_CLASSES||{}).filter(x=>gradeOf(x)).sort();}
function parseRosterEntry(entry){
  var m=String(entry).match(/^\s*(.+?)\s*\((\d+)\)\s*$/);
  if(m)return {name:m[1].trim(),id:m[2]};
  return {name:String(entry).trim(),id:String(Math.abs(hashCode(String(entry))))};
}
function hashCode(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h;}

function renderLogin(root){
  var card=el('div',{cls:'main-card'});
  if(!window.PQ_CLASSES||!classKeys().length){
    card.appendChild(el('h2',{text:'ملف الطلاب غير موجود',cls:'center'}));
    card.appendChild(el('p',{cls:'mt muted',text:'ضع ملف students.js بجانب ملف المنصة ثم أعد فتح الصفحة، أو حمّله هنا:'}));
    var fi=el('input',{type:'file',accept:'.js,.txt'});
    fi.style.marginTop='12px';
    fi.addEventListener('change',function(){
      var f=fi.files[0];if(!f)return;var r=new FileReader();
      r.onload=function(){try{localStorage.setItem('razi_students_js',r.result);}catch(e){}
        try{(0,eval)(r.result);render();}catch(err){alert('تعذر قراءة الملف');}};
      r.readAsText(f);
    });
    card.appendChild(fi);root.appendChild(card);return;
  }
  card.appendChild(el('h2',{text:'تسجيل الدخول',cls:'center'}));
  card.appendChild(el('p',{cls:'center muted',text:'اختر صفك ثم اسمك من القائمة'}));
  card.appendChild(el('label',{text:'الصف'}));
  var csel=el('select');csel.appendChild(el('option',{value:'',text:'— اختر الصف —'}));
  classKeys().forEach(function(c){csel.appendChild(el('option',{value:c,text:'الصف '+c}));});
  card.appendChild(csel);
  card.appendChild(el('label',{text:'الاسم'}));
  var nsel=el('select');nsel.disabled=true;nsel.appendChild(el('option',{value:'',text:'— اختر الصف أولًا —'}));
  card.appendChild(nsel);
  var startBtn=el('button',{cls:'btn big mt',text:'ابدأ'});startBtn.disabled=true;
  csel.addEventListener('change',function(){
    nsel.innerHTML='';startBtn.disabled=true;
    if(!csel.value){nsel.disabled=true;nsel.appendChild(el('option',{value:'',text:'— اختر الصف أولًا —'}));return;}
    nsel.disabled=false;nsel.appendChild(el('option',{value:'',text:'— اختر اسمك —'}));
    (window.PQ_CLASSES[csel.value]||[]).forEach(function(entry){
      var st=parseRosterEntry(entry);
      nsel.appendChild(el('option',{value:st.id,text:st.name}));
    });
  });
  nsel.addEventListener('change',function(){startBtn.disabled=!nsel.value;});
  startBtn.addEventListener('click',function(){
    var entry=(window.PQ_CLASSES[csel.value]||[]).filter(function(e){return parseRosterEntry(e).id===nsel.value;})[0];
    var st=parseRosterEntry(entry);
    session={cls:csel.value,name:st.name,sid:st.id};
    loadProg();screen='home';render();
  });
  card.appendChild(startBtn);
  card.appendChild(el('p',{cls:'note center',text:'لتجاوز كل مستوى، أجب عن سؤالين متتاليين إجابة صحيحة. تبدأ كل مهارة من المستوى الأول. تظل نتائج الإصدارات السابقة محفوظة دون إعادة تصنيفها.'}));
  card.appendChild(el('p',{cls:'note center',text:'ملاحظة: اختبارا القراءة الجهرية والاستماع والإملاء يعملان بشكل أفضل في متصفح كروم مع سماعة ومايكروفون.'}));
  var fl=el('div',{cls:'footer-link'});
  var tl=el('button',{cls:'btn ghost',text:'رجوع لاختيار نوع الدخول'});
  tl.addEventListener('click',function(){screen='gate';render();});
  fl.appendChild(tl);card.appendChild(fl);
  root.appendChild(card);
}

/* ===== الشاشة الرئيسية ===== */
function renderHome(root){
  var card=el('div',{cls:'main-card'});
  var head=el('div',{cls:'test-head'});
  head.appendChild(el('h2',{text:'أهلًا '+session.name}));
  head.appendChild(el('span',{cls:'lvl-pill',text:'الصف '+session.cls}));
  card.appendChild(head);
  var op=overallProgress();
  card.appendChild(el('p',{cls:'muted',text:'نسبة الإنجاز الكلية: '+op+'٪'}));
  var bar=el('div',{cls:'pbar mt'+(allDone()?' done':'')});bar.appendChild(el('span'));bar.firstChild.style.width=op+'%';
  card.appendChild(bar);

  GROUPS.forEach(function(g){
    var ks=SKILLS.filter(function(k){return k.group===g.id;});
    var gc=el('div',{cls:'group-card'});
    var h3=el('h3');h3.appendChild(el('span',{text:g.name}));
    h3.appendChild(el('span',{cls:'group-pct',text:groupProgress(g.id)+'٪'}));
    gc.appendChild(h3);
    var gb=el('div',{cls:'pbar'});gb.appendChild(el('span'));gb.firstChild.style.width=groupProgress(g.id)+'%';
    gc.appendChild(gb);
    ks.forEach(function(k){
      var st=prog.skills[k.id];
      var row=el('div',{cls:'skill-row'});
      row.appendChild(el(st.status==='active'?'button':'span',{cls:'nm skill-name',type:st.status==='active'?'button':null,text:k.name.replace(/ بالإنجليزية$|الإنجليزية:/,'').replace(/^المفردات المرادفات/,'المفردات: المرادفات')}));
      var stTxt,stBadge;
      if(k.type==='speed'&&st.status==='done'){stTxt='محاولتان مكتملتان';stBadge=el('span',{cls:'badge b-done',text:'مكتمل'});}
      else if(k.type==='speed'&&st.rounds?.length){stTxt='محاولة مكتملة من 2';stBadge=el('span',{cls:'badge b-prog',text:'جارٍ'});}
      else if(st.status==='done'&&st.stoppedAt){stTxt='توقف عند المستوى '+st.stoppedAt;stBadge=el('span',{cls:'badge b-done',text:'مكتمل'});}
      else if(st.status==='done'){stTxt='أتمّ كل المستويات';stBadge=el('span',{cls:'badge b-done',text:'مكتمل'});}
      else if(st.status==='skipped'){stTxt='تم تخطيه';stBadge=el('span',{cls:'badge b-skip',text:'مخطي'});}
      else if(st.achieved>0||st.strikes>0||Object.keys(st.used).length){stTxt='المستوى '+st.lvl+' من '+MAX_LEVEL;stBadge=el('span',{cls:'badge b-prog',text:'جارٍ'});}
      else {stTxt='لم يبدأ';stBadge=el('span',{cls:'badge b-new',text:'جديد'});}
      row.appendChild(stBadge);row.appendChild(el('small',{cls:'skill-desc',text:k.desc}));
      var mini=el('div',{cls:'mini'});var mb=el('div',{cls:'pbar'});mb.appendChild(el('span'));
      mb.firstChild.style.width=Math.round(100*completionPoints(st)/MAX_LEVEL)+'%';
      mini.appendChild(mb);row.appendChild(mini);
      row.appendChild(el('span',{cls:'st',text:stTxt}));
      if(st.status==='active'){row.addEventListener('click',function(){startSkill(k.id);});}
      else {row.classList.add('locked');}
      gc.appendChild(row);
    });
    card.appendChild(gc);
  });

  var foot=el('div',{cls:'mt center'});
  if(allDone()){
    var rb=el('button',{cls:'btn gold big',text:'عرض النتائج'});
    rb.addEventListener('click',function(){go('report','results');});
    foot.appendChild(rb);
    foot.appendChild(el('p',{cls:'note',text:'أتممت كل الاختبارات. اضغط الزر لنسخ كود النتيجة وإرساله.'}));
  }else{
    foot.appendChild(el('p',{cls:'muted',text:'أكمل كل المهارات لتفعيل زر عرض النتائج.'}));
  }
  var sw=el('button',{cls:'btn ghost',text:'تغيير الطالب'});
  sw.addEventListener('click',function(){session=null;screen='login';render();});
  foot.appendChild(sw);
  card.appendChild(foot);
  root.appendChild(card);
}

function go(page, view, extra){
 if(location.protocol==='file:'){screen=view;render();return;}
 try{sessionStorage.setItem('razi_v13_route',JSON.stringify({page:page,view:view,session:session,extra:extra||null}));}catch(e){screen=view;render();return;}
 location.assign(page+'.html');
}
