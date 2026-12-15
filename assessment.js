/* Al-Razi shared app and rubric */

/* ===== أدوات مساعدة ===== */
function $(s){return document.querySelector(s);}
function el(tag,attrs){var e=document.createElement(tag);if(attrs)for(var k in attrs){if(k==='text')e.textContent=attrs[k];else if(k==='html')e.innerHTML=attrs[k];else if(k==='cls')e.className=attrs[k];else e.setAttribute(k,attrs[k]);}for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c==null)continue;if(typeof c==='string')c=document.createTextNode(c);e.appendChild(c);}return e;}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function rnd(n){return Math.floor(Math.random()*n);}
function rndRange(a,b){return a+rnd(b-a+1);}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

/* ===== تطبيع النص ونسبة الدقة ===== */
var AR_DIAC=/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g;
function normArRead(s){ /* للمطابقة الصوتية: متساهل مع الهمزات والألف المقصورة */
  return String(s).replace(AR_DIAC,'')
    .replace(/[أإآٱا]/g,'ا').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ة/g,'ه')
    .replace(/[^\u0621-\u064A0-9\s]/g,' ').replace(/\s+/g,' ').trim();
}
function normArDict(s){
  return String(s).normalize('NFC').replace(AR_DIAC,'').replace(/[أإآٱ]/g,'ا')
    .replace(/[ىي]/g,'ي')
    .replace(/[^\u0621-\u064A0-9\s]/g,' ').trim().split(/\s+/)
    .map(function(word){return word.replace(/ة$/,'ه');}).join(' ');
}
function normEn(s){
  return String(s).toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9'\s]/g,' ').replace(/\s+/g,' ').trim();
}
// English read-aloud only: explicit sound-confusion pairs, no general fuzzy spelling.
// Pairs are symmetric but not transitive; omitted or unrelated words still count.
var EN_READ_PAIRS=new Map();
(function(){
  var pairs=['desk/disk','desk/disc','disk/disc','desks/disks','desks/discs','disks/discs'];
  pairs.forEach(function(pair){var p=pair.split('/');
    if(!EN_READ_PAIRS.has(p[0]))EN_READ_PAIRS.set(p[0],new Set());
    if(!EN_READ_PAIRS.has(p[1]))EN_READ_PAIRS.set(p[1],new Set());
    EN_READ_PAIRS.get(p[0]).add(p[1]);EN_READ_PAIRS.get(p[1]).add(p[0]);
  });
})();
function sameReadWord(a,b,lang){
  return a===b||(lang==='en'&&EN_READ_PAIRS.has(a)&&EN_READ_PAIRS.get(a).has(b));
}
function lcsLen(a,b,lang){
  var m=a.length,n=b.length;if(!m||!n)return 0;
  var prev=new Array(n+1).fill(0),cur=new Array(n+1).fill(0);
  for(var i=1;i<=m;i++){for(var j=1;j<=n;j++){cur[j]=sameReadWord(a[i-1],b[j-1],lang)?prev[j-1]+1:Math.max(prev[j],cur[j-1]);}var t=prev;prev=cur;cur=t;}
  return prev[n];
}
function accuracy(target,said,lang){
  var nt=lang==='ar'?normArRead(target):normEn(target);
  var ns=lang==='ar'?normArRead(said):normEn(said);
  var tw=nt.split(' ').filter(Boolean),sw=ns.split(' ').filter(Boolean);
  if(!tw.length)return 0;
  if(!sw.length)return 0;
  var m=lcsLen(tw,sw,lang);
  return Math.round(100*m/Math.max(tw.length,sw.length));
}

/* ===== النطق (TTS) ===== */
function pickVoice(lang){
  if(!('speechSynthesis' in window))return null;
  var vs=speechSynthesis.getVoices();
  var pref=lang==='ar'?['ar-SA','ar']:['en-US','en-GB','en'];
  for(var p=0;p<pref.length;p++){for(var i=0;i<vs.length;i++){if(vs[i].lang&&vs[i].lang.toLowerCase().indexOf(pref[p].toLowerCase())===0)return vs[i];}}
  return null;
}
function speak(text,lang,rate){
  return new Promise(function(res){
    if(!('speechSynthesis' in window)){res(false);return;}
    try{speechSynthesis.cancel();}catch(e){}
    var u=new SpeechSynthesisUtterance(text);
    u.lang=lang==='ar'?'ar-SA':'en-US';
    u.rate=rate||0.9;
    var v=pickVoice(lang);if(v)u.voice=v;
    var done=false;function fin(ok){if(!done){done=true;res(ok);}}
    u.onend=function(){fin(true);};u.onerror=function(){fin(false);};
    setTimeout(function(){fin(false);},Math.max(8000,text.length*300));
    try{speechSynthesis.speak(u);}catch(e){fin(false);}
  });
}
function ttsAvailable(){return ('speechSynthesis' in window);}

/* ===== التعرف على الكلام (نموذج جوجل في كروم) ===== */
function srAvailable(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition);}
function recognitionSession(lang, events){
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  var rec=null, prefix='', parts=[], ended=false, stopping=false, running=false, announced=false;
  var timer=null, flush=null, restart=null;
  function transcript(){return [prefix].concat(parts).join(' ').replace(/\s+/g,' ').trim();}
  function finish(err){if(ended)return;ended=true;clearTimeout(timer);clearTimeout(flush);clearTimeout(restart);
    if(err)events.error(err);else events.done(transcript());}
  function submit(){finish(transcript()?null:'no-speech');}
  function stop(){
    if(ended||stopping)return;stopping=true;clearTimeout(restart);events.finishing();
    if(!running){submit();return;}
    flush=setTimeout(function(){submit();try{rec.abort();}catch(e){}},2500);
    try{rec.stop();}catch(e){submit();}
  }
  function startSegment(){
    if(ended||stopping)return;
    try{
      rec=new SR();var current=rec;
      rec.lang=lang==='ar'?'ar-SA':'en-US';rec.interimResults=true;rec.maxAlternatives=1;rec.continuous=true;
      rec.onstart=function(){if(ended||stopping||rec!==current)return;running=true;
        if(!announced){announced=true;events.started();timer=setTimeout(stop,90000);}};
      rec.onresult=function(ev){if(ended||rec!==current)return;parts.length=ev.results.length;
        for(var i=ev.resultIndex;i<ev.results.length;i++)parts[i]=ev.results[i][0].transcript.trim();
        events.update(transcript());};
      rec.onerror=function(ev){if(ev.error==='no-speech')return;
        if(stopping&&transcript())submit();else finish(ev.error||'error');};
      rec.onend=function(){if(ended||rec!==current)return;running=false;
        if(stopping){submit();return;}
        prefix=transcript();parts=[];
        if(!announced){finish('no-speech');return;}
        restart=setTimeout(startSegment,300);};
      rec.start();
    }catch(e){finish('error');}
  }
  return {start:startSegment,stop:stop,cancel:function(){ended=true;clearTimeout(timer);clearTimeout(flush);clearTimeout(restart);if(rec)try{rec.abort();}catch(e){}}};
}
function matchedWords(target, heard, lang){
  var norm=lang==='ar'?normArRead:normEn;
  var expected=target.trim().split(/\s+/).map(norm), got=norm(heard).split(' ').filter(Boolean);
  var m=expected.length,n=got.length,dp=Array.from({length:m+1},function(){return Array(n+1).fill(0);});
  for(var i=m-1;i>=0;i--)for(var j=n-1;j>=0;j--)dp[i][j]=sameReadWord(expected[i],got[j],lang)?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
  var match=Array(m).fill(false);i=0;j=0;
  while(i<m&&j<n){if(sameReadWord(expected[i],got[j],lang)){match[i]=true;i++;j++;}else if(dp[i+1][j]>=dp[i][j+1])i++;else j++;}
  return match;
}

function raziDict(s,lang,level){
 s=String(s).normalize('NFC').trim();
 if(lang==='en')return s.toLowerCase().replace(/[’‘]/g,"'").replace(/[.,!?;:]+$/,'').trim().replace(/\s+/g,' ');
 s=s.replace(AR_DIAC,'').replace(/[^\u0621-\u064a0-9\s]/g,' ').trim().replace(/\s+/g,' ');
 if(level<=4)s=s.replace(/[أإآٱ]/g,'ا').replace(/ئ/g,'ي').replace(/ؤ/g,'و');
 if(level<=2)s=s.replace(/ى/g,'ي').replace(/ة(?= |$)/g,'ه');
 return s;
}
function initMeasure(st){st.log=st.log||[];st.seen=st.seen||{};st.regular=st.regular||0;st.rush=st.rush||0;st.strikes=st.strikes||0;st.streak=st.streak||0;return st;}
function neededCorrect(st){return st.assessmentRule==='first-error'&&!st.firstCountedMiss?1:STREAK_TO_PASS;}
function measure(st,row,mayConfirm,grade,type){
 initMeasure(st);st.log.push(row);
 function pass(){st.achieved=st.lvl;if(st.lvl===9){st.errors9=st.strikes;st.status='done';st.stoppedAt=null;}else{st.lvl++;st.regular=0;st.strikes=0;st.streak=0;}delete st.confirm;}
 function stop(){delete st.confirm;st.achieved=Math.max(st.achieved||0,confirmedPlacementLevel(st));st.status='done';st.stoppedAt=st.lvl;}
 if(row.rushed){st.rush++;return;}
 if(st.confirm){st.confirm.n++;if(!row.ok)st.confirm.wrong++;if(st.confirm.n===RAZI.limits.confirm){st.strikes+=st.confirm.wrong;if(st.confirm.wrong)stop();else{st.confirmedFloor=Math.max(confirmedPlacementLevel(st),st.lvl);pass();}}return;}
 st.regular++;if(row.ok)st.streak++;else {st.strikes++;st.streak=0;if(st.assessmentRule==='first-error')st.firstCountedMiss=true;}
 if(st.streak>=neededCorrect(st)){pass();return;}
 if(st.strikes>=3||st.regular>=(type==='speed'?RAZI.limits.speed:RAZI.limits.regular)){
   if(!st.confirmUsed&&st.achieved<RAZI.expected[grade]&&mayConfirm&&type!=='speed'){st.confirmUsed=true;st.confirm={n:0,wrong:0};}else stop();
 }
}
function csvFile(name,rows){
 var text=rows.map(row=>row.map(value=>{var x=String(value??'');if(typeof value==='string'&&/^\s*[=+\-@\t\r]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
 var url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));var a=el('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}


;

function frac(n,d){return n+'/'+d;}
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b){var t=a%b;a=b;b=t;}return a||1;}
function fracStr(n,d){var g=gcd(n,d);n/=g;d/=g;return d===1?String(n):frac(n,d);}
var COUNT_NOUN={pen:{single:'قلمًا',plural:'أقلام',one:'قلم واحد',two:'قلمان'},box:{single:'علبةً',plural:'علب',one:'علبة واحدة',two:'علبتان'},card:{single:'بطاقةً',plural:'بطاقات',one:'بطاقة واحدة',two:'بطاقتان'},aed:{single:'درهمًا',plural:'دراهم',one:'درهم واحد',two:'درهمان'}};
function counted(n,key){var x=COUNT_NOUN[key];return n===1?x.one:n===2?x.two:n+' '+(n>=3&&n<=10?x.plural:x.single);}
function genPack(family,q,answer,errors,visual,line){
 var canonical=x=>typeof x==='number'?String(+x.toFixed(8)):String(x),a=canonical(answer),numeric=/^-?\d+(?:\.\d+)?$/.test(a),dp=a.split('.')[1]?.length||0,opts=[numeric?Number(a).toFixed(dp):a], key=y=>{if(/^-?\d+\/\d+$/.test(y)){var [n,d]=y.split('/').map(Number);return String(+(n/d).toFixed(8));}return y;},seen=new Set([key(opts[0])]);errors.forEach(x=>{var y=canonical(x);if(numeric){if(!/^-?\d+(?:\.\d+)?$/.test(y)||dp===0&&!Number.isInteger(Number(y)))return;y=Number(y).toFixed(dp);}var k=key(y);if(!seen.has(k)){seen.add(k);opts.push(y);}});
 if(opts.length<4)return null;const correct=opts[0];opts=shuffle(opts.slice(0,4));return {family,q,answer,mcq:{options:opts,answer:opts.indexOf(correct)},visual,line};
}
function pickMathDistinct(k,st,avoid,seen){
 const excluded=new Set(avoid||[]);
 const first=k.type==='mathops'&&st.lvl<=2&&!st.log?.some(r=>r.lvl===st.lvl)&&!excluded.size;
 for(let i=0;i<300;i++){
  const x=i===0&&first?generateMathOpening(st.lvl):generateMath(k.type,st.lvl);
  if(!excluded.has(x.family)&&!seen(x))return x;
 }
 return null;
}
function balancedDisplayPack(pack){
 const option=String(pack.options[pack.answer]);if(!/^-?\d+(?:\.\d+)?$/.test(option))return pack;
 if(!pack.options.every(v=>/^-?\d+(?:\.\d+)?$/.test(String(v))))return pack;
 const dp=option.split('.')[1]?.length||0;
 if(pack.options.every(x=>(String(x).split('.')[1]?.length||0)===dp))return pack;
 const ans=Number(option), step=10**(-dp), used=new Set([ans.toFixed(dp)]);
 const options=pack.options.map((v,i)=>{
  if(i===pack.answer)return ans.toFixed(dp);
  let n=Number(v),s=n.toFixed(dp);
  if(!used.has(s)){used.add(s);return s;}
  for(const d of [1,-1,2,-2,3,-3,4,-4]){s=(n+step*d).toFixed(dp);if(!used.has(s)){used.add(s);return s;}}
  return s;
 });
 return {...pack,options};
}


;

function generateMathOpening(level){
 var choices=level===1?[OPS13[0][0],OPS13[0][1]]:[missingTerm100];
 var item=null;while(!item)item=choices[rnd(choices.length)]();return item;
}
function generateMath(type,level){if(type==='speed')return generateSpeed(level);var pool=(type==='mathops'?OPS13:WORD13)[level-1],item=null;while(!item)item=pool[rnd(pool.length)]();if(item.answer===undefined)item.answer=item.mcq.options[item.mcq.answer];return item;}


;

'use strict';
var RAZI={edition:13,expected:{5:6,6:7,7:8,8:9},urgent:{5:3,6:4,7:5,8:6},excellent:{5:8,6:9,7:9,8:9},excellentMaxMistakes:{7:1,8:1},levelGrades:[0,1,1,2,3,4,5,6,7,8],classification:['بحاجة إلى دعم مكثّف','بحاجة إلى دعم','يلبّي المتوقع','أداء متميّز'],limits:{regular:6,speed:5,confirm:2,rushFree:3,rushEarlyMs:2000,rushMs:3000},speedSeconds:[5,6,10,6,6,6,10,12,15],scienceMathInEnglish:false};
RAZI.notes={language:'قد يشير تزامن صعوبة الفهم والمفردات إلى حاجة لدعم الفهم اللغوي.',decoding:'قد يحتاج الطالب دعم الطلاقة وفك الرموز حين يكون فهم الاستماع مناسبًا.',general:'صعوبة القراءة والاستماع معًا قد تشير إلى حاجة لدعم لغوي أوسع.',words:'قد تكون لغة المسألة عاملًا في الصعوبة رغم سلامة الأعداد والعمليات.',speed:'الدقة مناسبة، وقد يحتاج الطالب دعم الطلاقة الحسابية ضمن الزمن.'};
function gradeOf(cls){var s=String(cls).replace(/[٠-٩۰-۹]/g,d=>'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10);var m=s.match(/^\s*(?:الصف\s+)?([5-8])(?=\D|$)/);return m?+m[1]:0;}
function raziRank(value,grade,edition,mistakes){if(edition!==RAZI.edition||!Number.isInteger(value)||value<0||value>9||!RAZI.expected[grade])return null; if(value>=RAZI.excellent[grade]&&(!Object.hasOwn(RAZI.excellentMaxMistakes,grade)||(Number.isInteger(mistakes)&&mistakes>=0&&mistakes<=RAZI.excellentMaxMistakes[grade])))return 3; if(value>=RAZI.expected[grade])return 2; return value<=RAZI.urgent[grade]?0:1;}
/* إعدادات التقوية فقط. لا تغيّر الامتحان أو نتيجة القياس. */
RAZI.reinforcement={activePlans:2,largeGap:3,finalFraction:0.8,stageMinutes:[3,5,7,3],reviewIntervals:[1,3,7]};


;

function hear(s,q,o){return {say:s,q,o:o.split("|"),a:0};}

;

/* ===== سجل المهارات ===== */
var MAX_LEVEL=9, READ_PASS={ar:70,en:70}, STREAK_TO_PASS=2, STRIKES_MAX=3;
var GROUPS=[
  {id:'ar',name:'مهارات اللغة العربية'},
  {id:'en',name:'مهارات اللغة الإنجليزية'},
  {id:'math',name:'مهارات الحساب'}
];
var SKILLS=[
  {id:'ar_read',group:'ar',name:'الفهم والاستيعاب',type:'read',lang:'ar'},
  {id:'ar_aloud',group:'ar',name:'القراءة الجهرية',type:'aloud',lang:'ar'},
  {id:'ar_dict',group:'ar',name:'الإملاء والكتابة من السماع',type:'dict',lang:'ar'},
  {id:'ar_listen',group:'ar',name:'فهم المسموع',type:'listen',lang:'ar'},
  {id:'ar_vocab',group:'ar',name:'المفردات: المرادفات والأضداد',type:'vocab',lang:'ar'},
  {id:'en_read',group:'en',name:'Reading Comprehension',type:'read',lang:'en'},
  {id:'en_aloud',group:'en',name:'القراءة الجهرية بالإنجليزية',type:'aloud',lang:'en'},
  {id:'en_dict',group:'en',name:'الإملاء والكتابة من السماع بالإنجليزية',type:'dict',lang:'en'},
  {id:'en_listen',group:'en',name:'فهم المسموع بالإنجليزية',type:'listen',lang:'en'},
  {id:'en_vocab',group:'en',name:'المفردات الإنجليزية: المرادفات والأضداد',type:'vocab',lang:'en'},
  {id:'math_ops',group:'math',name:'أساسيات الحساب والحسّ العددي',type:'mathops',lang:'ar'},
  {id:'math_word',group:'math',name:'حلّ المسائل اللفظية',type:'mathword',lang:'ar'}
];
var names=['الفهم والاستيعاب','القراءة الجهرية','الإملاء','الاستماع','المفردات'];
var englishSkillNames=['الفهم والاستيعاب بالإنجليزية','Reading Aloud','Dictation','Listening','Vocabulary'];
var descriptions=['قراءة نص واختيار إجابته','قراءة جملة بالميكروفون','كتابة الحرف أو النص المسموع','الاستماع إلى نص وفهمه','فهم معنى الكلمة أو ضدها'];
SKILLS.forEach(function(k,i){if(i<10){k.name=i>=5?englishSkillNames[i%5]:names[i%5];k.desc=descriptions[i%5];}else{k.name=i===10?'الأعداد والعمليات':'المسائل الكلامية';k.desc=i===10?'فهم الأعداد وإجراء العمليات':'اختيار العملية المناسبة لحل مسألة';}});
SKILLS.push({id:'math_speed',group:'math',name:'سرعة الحساب',desc:'كم مسألة تحلّ بشكل صحيح في دقيقة؟',type:'speed',lang:'ar'});
function skillById(id){for(var i=0;i<SKILLS.length;i++)if(SKILLS[i].id===id)return SKILLS[i];return null;}
const SEPARATE_BANK_RELEASE='separate-v1';
function bankFor(skill){
 if(skill.type==='read'||skill.type==='aloud')return window.RAZI_LEGACY_INLINE?.[skill.id]||null;
 return window.RAZI_TEST_BANKS?.[skill.id]?.levels||null;
}
function knownTestBank(k){return k.group==='math'?!!window.RAZI_TEST_BANKS?.[k.id]:k.type==='read'?readBankSet(k.lang).length===9:bankFor(k)?.length===9;}
function pinReadBank(st){
 if(st.bankRelease==null)st.bankRelease=st.pending||st.log?.length||st.recovery||st.readPlacement||st.achieved||st.regular||st.strikes?'v13-legacy':SEPARATE_BANK_RELEASE;
 return st.bankRelease;
}

/* ===== الحالة والتخزين ===== */
var session=null, prog=null, screen='gate';
var progStorageKey=null,progStorageRaw=null,progStoredJson=null,progWriteIssue='',progRecoveryPending=false,progInvalidStored=false,progSourceUnknown=false,progUnsaved=false,progStorageCause='',progCheckpointRaw=null,progSavePending=false,progLoadGeneration=0,progPendingLaunch=null;
function progKey(){return 'razi_prog_v13_'+session.sid;}
function freshProg(){var p={skills:{},started:Date.now()};SKILLS.forEach(function(k){p.skills[k.id]={lvl:1,strikes:0,streak:0,achieved:0,stoppedAt:null,status:'active',used:{},assessmentRule:'first-error'};});p.skills.math_speed.speedMode='minute';p.skills.math_speed.speedPool='basic-v1';return p;}
// Never replace progress with a stale snapshot from another open assessment view.
function markProgIssue(e){
 progWriteIssue='io';progStorageCause=e?.name==='QuotaExceededError'||e?.name==='NS_ERROR_DOM_QUOTA_REACHED'||e?.code===22||e?.code===1014?'quota':e?.name==='SecurityError'||e?.name==='NotAllowedError'?'denied':'';finalShowProgressNotice();
}
function saveProg(){
 const key=progKey();
 if(progInvalidStored){progWriteIssue='unreadable';finalShowProgressNotice();return false;}
 if(progSourceUnknown||progWriteIssue==='conflict'||progSavePending){finalShowProgressNotice();return false;}
 try{
  const data=JSON.stringify(prog);progUnsaved=data!==progStoredJson;
  if(progStorageKey!==key||localStorage.getItem(key)!==progStorageRaw){
   if(progCheckpointRaw!==null){progWriteIssue='conflict';finalShowProgressNotice();return false;}
   progWriteIssue='changed';finalShowProgressNotice();
   if(!progRecoveryPending){progRecoveryPending=true;queueMicrotask(()=>{progRecoveryPending=false;if(session&&progKey()===key)finalReloadStudentProgress('changed',true);});}
   return false;
  }
  if(progUnsaved&&progCheckpointRaw!==null){finalQueueCheckpoint(key);return false;}
  if(progUnsaved){const raw=finalProgressWrite(key,data,progStorageRaw);if(localStorage.getItem(key)!==raw)throw Error('progress-verify');progStorageRaw=raw;progStoredJson=data;}
  progUnsaved=false;progStorageCause='';
  if(progWriteIssue==='io'){progWriteIssue='';finalShowProgressNotice();}
  return true;
 }catch(e){if(progUnsaved&&(e?.name==='QuotaExceededError'||e?.name==='NS_ERROR_DOM_QUOTA_REACHED'||e?.code===22||e?.code===1014)){finalQueueCheckpoint(key);return false;}markProgIssue(e);return false;}
}
function loadProg(resumeSpeed=false,checkpoint=null){
 const key=progKey();progStorageKey=key;progStorageRaw=progStoredJson=progCheckpointRaw=null;progInvalidStored=progSourceUnknown=progUnsaved=false;progWriteIssue=progStorageCause='';
 try{progStorageRaw=localStorage.getItem(key);}catch(e){prog=freshProg();progSourceUnknown=true;markProgIssue(e);return false;}
 if(checkpoint&&(typeof checkpoint.raw!=='string'||checkpoint.base!==progStorageRaw)){prog=freshProg();progSourceUnknown=true;progWriteIssue='conflict';return false;}
 if(progStorageRaw===null&&!checkpoint){prog=freshProg();return false;}
 try{
  progCheckpointRaw=checkpoint?.raw??null;progStoredJson=finalExpandProgress(progCheckpointRaw??progStorageRaw);const existing=JSON.parse(progStoredJson);if(!existing||!existing.skills||typeof existing.skills!=='object'||Array.isArray(existing.skills))throw Error('invalid progress');
  prog=existing;
  // Older records may not know every skill. Add missing entries in memory, preserving existing evidence.
  const defaults=freshProg().skills;for(const k of SKILLS){if(!Object.hasOwn(prog.skills,k.id))prog.skills[k.id]=defaults[k.id];else if(!prog.skills[k.id]||typeof prog.skills[k.id]!=='object'||Array.isArray(prog.skills[k.id]))throw Error('invalid skill');}
  const old=prog.skills.math_speed;let changed=false;
  if(resumeSpeed&&old.speedRound?.countVersion===1&&!old.speedRound.interrupted){old.speedRound.interrupted=true;changed=true;}
  if(old.speedMode!=='minute'||old.speedPool!=='basic-v1'){
   if(old.speedMode==='minute')prog.legacyMinuteMathSpeed=old;else prog.legacyMathSpeed=old;
   prog.skills.math_speed=defaults.math_speed;changed=true;
  }else if(reconcileMinuteMath(old))changed=true;
  if(changed)saveProg();return true;
 }catch(e){prog=freshProg();progInvalidStored=true;progWriteIssue='unreadable';return false;}
}
function skillState(id){return prog.skills[id];}
function allDone(){return SKILLS.every(function(k){var s=prog.skills[k.id];return s.status==='done'||s.status==='skipped';});}
function completionPoints(st){return st.status==='skipped'?0:st.speedMode==='minute'?(st.rounds?.length?MAX_LEVEL:0):st.achieved;}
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
function resultPayload(){
  if(reconcileMinuteMath(prog.skills.math_speed))saveProg();
  var s={};SKILLS.forEach(function(k){var st=prog.skills[k.id];s[k.id]=st.status==='skipped'?'s':st.status==='done'?(st.achieved||0):null;});
  var meta={};SKILLS.forEach(function(k){var st=prog.skills[k.id],logs=st.log||[],sp=logs.filter(x=>x.ok);meta[k.id]={e:st.errors9,h:st.rush||0,dict:logs.filter(x=>!x.ok&&x.rule).reduce((acc,x)=>(acc[x.rule]=(acc[x.rule]||0)+1,acc),{}),ms:k.type==='speed'&&sp.length?Math.round(sp.reduce((sum,x)=>sum+x.ms,0)/sp.length):null};});
  meta.math_speed={mode:'minute',pool:'basic-v1',rounds:(prog.skills.math_speed.rounds||[]).map(minuteCanonicalRound)};
  s.math_speed=prog.skills.math_speed.status==='skipped'?'s':null;
  return {v:1,r:13,m:meta,c:session.cls,n:session.name,i:session.sid,d:new Date().toISOString().slice(0,10),s:s};
}
var RESULT_FORMS_LIMIT=4000;
function encodeResult(p){
  var ids=RESULT_SKILLS, levels=ids.map(id=>p.s[id]===null?'_':p.s[id]).join('');
  // Top-level wrong counts can distinguish "متميّز" from meeting expectations. No question or answer history is exported.
  var topErrors=[];for(var j=0;j<ids.length-1;j++)if(p.s[ids[j]]===9&&p.m[ids[j]]?.e!=null)topErrors.push(j,p.m[ids[j]].e);
  var date=Number(p.d.replaceAll('-',''));
  var raw=JSON.stringify([p.n,p.c,String(p.i),date,levels,topErrors,p.m.math_speed.rounds.flatMap(({correct,seconds})=>[correct,seconds])]);
  return 'RAZI4-'+b64urlEncode(raw)+checksum(raw);
}
function unpackSummary(a){
 if(!Array.isArray(a)||a.length!==7)return null;
 var [n,c,i,d,levels,topErrors,rounds]=a;
 if(!Array.isArray(topErrors)||topErrors.length%2||topErrors.length>2*(RESULT_SKILLS.length-1)||typeof levels!=='string')return null;
 var mapped=[];for(var j=0;j<topErrors.length;j+=2){var idx=topErrors[j],count=topErrors[j+1];if(!Number.isInteger(idx)||idx<0||idx>=RESULT_SKILLS.length-1||levels[idx]!=='9'||!Number.isInteger(count)||count<0)return null;mapped.push([idx,count,0,-1]);}
 var rec=unpackNumericResult([n,c,i,d,levels,mapped,rounds]);if(!rec)return null;
 rec.summaryOnly=true;for(var id of RESULT_SKILLS.slice(0,-1)){var row=rec.m[id];rec.m[id]=row.e===undefined?{}:{e:row.e};}return rec;
}
var RESULT_SKILLS=['ar_read','ar_aloud','ar_dict','ar_listen','ar_vocab','en_read','en_aloud','en_dict','en_listen','en_vocab','math_ops','math_word','math_speed'];
// Stable table, independent of the ordering in the question bank. Unknown labels retain their exact text.
var RESULT_RULES=['كتابة الحروف','كلمات قصيرة','مقاطع وتهجئة','تهجئة الكلمات في جملة','الحروف الأصلية للكلمة','التاء المربوطة','أل الشمسية والقمرية','الألف اللينة','همزة القطع والوصل','الضاد والظاء','الهمزة المتوسطة','الهمزة المتطرفة','التنوين','الهمزات المختلطة','الأفعال المعتلة','واو الجماعة وألفها وأسماء الموصول'];
function encodeNumericResult(p,summaryOnly){
 var nums=[];
 for(var j=0;j<RESULT_SKILLS.length-1;j++){
  var m=p.m[RESULT_SKILLS[j]]||{},pairs=Object.entries(m.dict||{}).flatMap(([k,v])=>{var idx=RESULT_RULES.indexOf(k);return [idx<0?k:idx,v];});
  if(!summaryOnly&&(m.e!=null||m.h||pairs.length||m.ms!=null))nums.push([j,m.e??-1,m.h||0,m.ms??-1,...pairs]);
 }
 var levels=RESULT_SKILLS.map(id=>p.s[id]===null?'_':p.s[id]).join('');
 var date=p.d[0]==='2'?Number(p.d.replaceAll('-','')):p.d;
 var raw=JSON.stringify([p.n,p.c,String(p.i),date,levels,nums,p.m.math_speed.rounds.flatMap(({correct,seconds})=>[correct,seconds])]);
 return (summaryOnly?'RAZIS-':'RAZI3-')+b64urlEncode(raw)+checksum(raw);
}
function unpackNumericResult(a){
 if(!Array.isArray(a)||a.length!==7)return null;
 var [n,c,i,d,l,meta,r]=a,ds=String(d);
 if(typeof l!=='string'||l.length!==RESULT_SKILLS.length||!/^[0-9_s]+$/.test(l)||!Array.isArray(meta)||meta.length>RESULT_SKILLS.length-1||!Array.isArray(r)||r.length>6||r.length%2)return null;
 if(typeof d==='number'){if(!/^\d{8}$/.test(ds))return null;d=ds.slice(0,4)+'-'+ds.slice(4,6)+'-'+ds.slice(6);}
 var mapped=[];
 for(const row of meta){if(!Array.isArray(row)||row.length<4||row.length%2)return null;var [j,e,h,ms,...pairs]=row,p=[];for(var z=0;z<pairs.length;z+=2){var k=pairs[z];if(Number.isInteger(k)&&k>=0&&k<RESULT_RULES.length)k=RESULT_RULES[k];else if(typeof k!=='string')return null;if(p.some(([prior])=>prior===k))return null;p.push([k,pairs[z+1]]);}mapped.push([j,e===-1?null:e,h,Object.fromEntries(p),ms===-1?null:ms]);}
 return unpackResult([n,c,i,d,Array.from(l,x=>x==='_'?null:x==='s'?x:Number(x)),mapped,Array.from({length:r.length/2},(_,j)=>r.slice(j*2,j*2+2))]);
}
function makeCode(){return encodeResult(resultPayload());}
function unpackResult(a){
  if(!Array.isArray(a)||a.length!==7)return null;
  var [n,c,i,d,levels,annotated,rounds]=a;
  if([n,c,i,d].some(x=>typeof x!=='string'||!x.length)||!gradeOf(c)||!/^\d+$/.test(i)||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Array.isArray(levels)||levels.length!==RESULT_SKILLS.length||!levels.every(x=>x===null||x==='s'||Number.isInteger(x)&&x>=0&&x<=9)||!Array.isArray(annotated)||annotated.length>RESULT_SKILLS.length-1||!Array.isArray(rounds)||rounds.length>3)return null;
  const s={},m={},indices=new Set();RESULT_SKILLS.forEach((id,j)=>{s[id]=levels[j];m[id]={h:0,dict:{},ms:null};});
  for(const x of annotated){if(!Array.isArray(x)||x.length!==5)return null;const [j,e,h,dict,ms]=x;if(!Number.isInteger(j)||j<0||j>=RESULT_SKILLS.length-1||indices.has(j)||!Number.isInteger(h)||h<0||e!==null&&(!Number.isInteger(e)||e<0)||ms!==null&&(!Number.isFinite(ms)||ms<0)||!dict||typeof dict!=='object'||Array.isArray(dict)||Object.entries(dict).some(([k,v])=>['__proto__','prototype','constructor'].includes(k)||!Number.isInteger(v)||v<0))return null;indices.add(j);m[RESULT_SKILLS[j]]={...(e===null?{}:{e}),h,dict,ms};}
  if(!rounds.every(x=>Array.isArray(x)&&x.length===2&&Number.isInteger(x[0])&&x[0]>=0&&[60,90].includes(x[1]))||rounds.length===3&&rounds.some(x=>x[1]!==60))return null;
  m.math_speed={mode:'minute',pool:'basic-v1',rounds:rounds.map(([correct,seconds])=>({correct,seconds}))};return {v:1,r:13,n,c,i,d,s,m};
}
function parseCode(code){
  code=String(code).trim().split(/\r?\n/).pop().trim();
  var m=code.match(/^RAZI([1234])-([A-Za-z0-9\-_]+?)([A-Za-z0-9\-_]{2})$/);
  if(!m)return null;
  try{var json=b64urlDecode(m[2]);if(checksum(json)!==m[3])return null;var p=JSON.parse(json);if(m[1]==='4')return unpackSummary(p);if(m[1]==='3')return unpackNumericResult(p);if(m[1]==='2')return unpackResult(p);if(!p||p.v!==1||!p.s)return null;return p;}catch(e){return null;}
}

/* ===== العرض الرئيسي ===== */
function render(){
  stopTestAudio();stopTestAudio=function(){};
  if('speechSynthesis' in window)window.speechSynthesis.cancel();
  document.body.dataset.ui=['login','home','test','results','subjectResult','subjectSummary'].includes(screen)?'student':'teacher';
  var root=$('#app');root.innerHTML='';finalApplyLocale();
  if(screen==='gate'||screen==='teacherGate')finalGate(root);
  else if(screen==='login')renderLogin(root);
  else if(screen==='home')renderHome(root);
  else if(screen==='test')renderTest(root);
  else if(screen==='results')finalStudentResult(root);
  else if(screen==='subjectResult')finalStudentResult(root);
  else if(screen==='subjectSummary')finalStudentSubjectSummary(root);
  else if(screen==='teacher'||screen==='report'){if(finalTeacherOn())finalTeacherReport(root);else{screen='teacherGate';finalGate(root);}}
  finalRememberStudentView();
  finalShowProgressNotice();
  finalDecorate(root);
  finalWesternize(root);
  window.scrollTo(0,0);
}

/* ===== بوابة الدخول ===== */
const EXISTING_TEACHER_PIN_CHECK='69afd9410f5b2c4699cbade7c51f3645166b3feed0be739d826f31ac204cd056';
let planRemeasure=null; // Deprecated, no student plan route is exposed in this edition.

/* ===== شاشة الدخول ===== */
function classKeys(){return Object.keys(window.PQ_CLASSES||{}).filter(x=>gradeOf(x)).sort();}
function parseRosterEntry(entry){
  var m=String(entry).match(/^\s*(.+?)\s*\((\d+)\)\s*$/);
  if(m)return {name:m[1].trim(),id:m[2]};
  return {name:String(entry).trim(),id:String(Math.abs(hashCode(String(entry))))};
}
function hashCode(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h;}

function renderLogin(root){
  var card=el('div',{cls:'main-card student-entry-card'});
  if(!window.PQ_CLASSES||!classKeys().length){card.append(el('h2',{text:'قائمة الطلاب غير متاحة'}),el('p',{cls:'note',text:'اطلب من المعلّم التحقق من قائمة هذه المدرسة، ثم أعد تحميل الصفحة.'}));finalLoginLinks(card);root.append(card);return;}
  card.append(el('div',{cls:'student-welcome'},el('span',{cls:'student-kicker',text:'اختبار المهارات'}),el('h2',{text:'أهلًا بك!'}),el('p',{text:'اختر صفّك واسمك لتبدأ.'})));
  card.appendChild(el('label',{for:'student-class',text:'١. اختر صفّك'}));
  var csel=el('select',{id:'student-class'});csel.appendChild(el('option',{value:'',text:'— اختر الصف —'}));
  classKeys().forEach(function(c){csel.appendChild(el('option',{value:c,text:'الصف '+String.fromCharCode(0x2066)+c+String.fromCharCode(0x2069)}));});
  card.appendChild(csel);
  card.appendChild(el('label',{for:'student-name',text:'٢. اختر اسمك'}));
  var nsel=el('select',{id:'student-name'});nsel.disabled=true;nsel.appendChild(el('option',{value:'',text:'— اختر الصف أولًا —'}));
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
  startBtn.addEventListener('click',async function(){
    var entry=(window.PQ_CLASSES[csel.value]||[]).filter(function(e){return parseRosterEntry(e).id===nsel.value;})[0];
    var st=parseRosterEntry(entry);
    if(!entry)return;finalTeacherSet(false);session={cls:csel.value,name:st.name,sid:st.id};
    startBtn.disabled=true;await finalLoadStudentProgress(false);screen='home';render();
  });
  card.appendChild(startBtn);
  card.appendChild(el('p',{cls:'student-tip',text:'يمكنك العودة لاحقًا من هذا المتصفّح لتكمل.'}));
  card.appendChild(el('p',{cls:'note student-entry-audio',text:'جهّز سماعاتك للاستماع والإملاء.'}));
  finalLoginLinks(card);
  root.appendChild(card);
}

/* ===== الشاشة الرئيسية ===== */
/* واجهة التقييم: اختَر المادة وأكمل مهاراتها على مهل */
var chosenSubject=null;
const subjectTitles={ar:'اللغة العربية',en:'اللغة الإنجليزية',math:'الرياضيات'},subjectIcons={ar:'ع',en:'Aa',math:'+'};
function liveAssessmentSkills(id){return SKILLS.filter(k=>k.type!=='aloud'&&(!id||k.group===id));}
function subjectReady(id){return liveAssessmentSkills(id).every(k=>['done','skipped'].includes(prog.skills[k.id].status));}
function subjectCompletion(id){const choices=liveAssessmentSkills(id);return choices.length?Math.round(choices.filter(k=>['done','skipped'].includes(prog.skills[k.id].status)).length/choices.length*100):0;}
function renderHome(root){
 if(reconcileMinuteMath(prog.skills.math_speed))saveProg();
 const card=el('main',{cls:'main-card subject-home'});
 const head=el('div',{cls:'test-head'},el('h2',{},finalEnglish()?'Welcome, ':'أهلًا ',el('bdi',{dir:'auto',text:session.name})),el('span',{cls:'lvl-pill'},'الصف ',el('bdi',{dir:'ltr',text:session.cls})));card.append(head);root.append(card);
 if(!chosenSubject){
  card.append(el('h3',{text:'اختر مادة لتبدأ'}),el('p',{cls:'note',text:'يمكنك إكمال المادة لاحقًا من نفس المتصفّح.'}));
  const buttons=el('div',{cls:'subject-button-grid'});
  for(const g of GROUPS){const skills=liveAssessmentSkills(g.id),done=skills.filter(k=>['done','skipped'].includes(prog.skills[k.id].status)).length;const b=el('button',{cls:'subject-choice',type:'button','data-subject':g.id},el('span',{cls:'student-subject-icon','aria-hidden':'true',text:subjectIcons[g.id]}),el('span',{cls:'student-subject-copy'},el('strong',{text:subjectTitles[g.id]}),done?el('span',{text:'أنهيت أو تخطّيت '+done+' من '+skills.length}):null),el('span',{cls:'student-subject-next','aria-hidden':'true',text:'‹'}));b.onclick=()=>{chosenSubject=g.id;render();};buttons.append(b);}
  card.append(buttons);finalAllAction(card);const change=el('button',{cls:'btn ghost mt',text:'تغيير الطالب'});change.onclick=()=>{if(progUnsaved&&!finalRetryProgress())return;chosenSubject=null;session=null;screen='login';render();};card.append(change);return;
 }
 const back=el('button',{cls:'btn ghost',text:'العودة إلى المواد'});back.onclick=()=>{chosenSubject=null;render();};
 card.append(back,el('h3',{text:subjectTitles[chosenSubject]}));
 const area=el('div',{cls:'subject-skill-list'}),order=['read','listen','dict','vocab','mathops','mathword','speed'];
 const skills=liveAssessmentSkills(chosenSubject).sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
 for(const k of skills){
  const st=prog.skills[k.id],enabled=st.status==='active'||k.type==='speed'&&st.status==='done';
  const caption=st.status==='skipped'?'تمّ التخطي':st.status==='done'?(k.type==='speed'?'محاولات مكتملة: '+(st.rounds?.length||0):'اكتمل القياس'):(st.recovery?.provisional?'مبدئي • مراجعة المعلّم':st.log?.length||st.pending?'جارٍ • المستوى '+st.lvl:'لم يبدأ');
  const b=el(enabled?'button':'div',{cls:'subject-skill '+(enabled?'':'locked'),type:enabled?'button':null},el('strong',{text:k.name,lang:k.lang,dir:k.lang==='en'?'ltr':'rtl'}),el('span',{text:caption}));if(enabled)b.onclick=()=>startSkill(k.id);area.append(b);
 }
 card.append(area);
 if(typeof renderSubjectActions==='function')renderSubjectActions(card,chosenSubject);
}

function go(page, view, extra){
 if(location.protocol==='file:'){screen=view;render();return;}
 try{sessionStorage.setItem('razi_v13_route',JSON.stringify({page:page,view:view,session:session,subject:chosenSubject,extra:extra||null}));}catch(e){screen=view;render();return;}
 location.assign(page+'.html');
}


;

/* ===== محرك الاختبار التكيفي ===== */
var testCtx=null;

function startSkill(skillId){
  if(progInvalidStored){finalShowProgressNotice();return;}
  if(progWriteIssue==='io'&&!finalRetryProgress())return;
  var st=skillState(skillId);
  var k=skillById(skillId);
  if(!k||k.type==='aloud')return;
  if(st.status!=='active'&&!(k.type==='speed'&&st.status==='done'))return;
 if(k.type!=='speed'&&st.assessmentRule===undefined&&!st.pending&&!st.log?.length&&!st.achieved&&st.lvl===1&&!st.regular&&!st.strikes&&!st.streak&&!st.confirm&&!Object.keys(st.seen||{}).length){st.assessmentRule='first-error';}
  if(!saveProg()){if(progSavePending)progPendingLaunch={id:k.id,group:chosenSubject,life:progLoadGeneration};return;}
  testCtx={skill:k,st:st};
  go('test','test',skillId);
}
function previouslySeen(skill){
 const portable=prog?.portableHistory?.[skill.id];const safe=Array.isArray(portable)?portable.filter(x=>typeof x==='string'):[];
 try{const old=JSON.parse(localStorage.getItem('razi_seen_v13_'+session.sid+'_'+skill.id)||'[]');const local=Array.isArray(old)?old.filter(x=>typeof x==='string'):plainObj(old)?Object.keys(old).filter(k=>old[k]===true||old[k]===1):[];return [...new Set([...safe,...local])];}catch{return safe;}
}
function remaining(st,skill){var bank=bankFor(skill);return bank?bank[st.lvl-1].filter(x=>!st.seen[x.id]):null;}
function pickVariant(skill,st){
  var available=remaining(st,skill), prior=planRemeasure?[]:previouslySeen(skill),fresh=available.filter(x=>!prior.includes(x.id));
  var list=fresh.length?fresh:available;if(!list.length)return null;
 if(skill.id==='en_dict'&&st.lvl===2){var priority=list.filter(x=>/^[wuydbq]$/.test(x.letter));if(priority.length)list=priority;}
  var item=list[rnd(list.length)];st.seen[item.id]=1;try{if(!planRemeasure)localStorage.setItem('razi_seen_v13_'+session.sid+'_'+skill.id,JSON.stringify(Array.from(new Set(prior.concat(item.id)))));}catch(e){}
  return {variant:item,id:item.id};
}
function skipSkill(){
  var st=testCtx.st;st.status='skipped';saveProg();if(planRemeasure){var rec=planRemeasure.rec;planRemeasure=null;selectedReport=rec;screen='report';}else screen='home';render();
}
function confirmedPlacementLevel(st){
 const v=st.recovery?.confirmed??st.readPlacement?.confirmed??st.confirmedFloor;
 if(Number.isInteger(v)&&v>0&&v<=MAX_LEVEL)return v;
 if(st.recovery||st.readPlacement)return 0;
 // Some older attempts store their confirmation only in the original two-answer log.
 return (st.log||[]).reduce((best,row,i,log)=>{const prev=log[i-1];return row.phase==='تأكيدي'&&prev?.phase==='تأكيدي'&&row.lvl===prev.lvl&&row.ok===true&&prev.ok===true&&Number.isInteger(row.lvl)&&row.lvl>=1&&row.lvl<=MAX_LEVEL?Math.max(best,row.lvl):best;},0);
}
function testHeader(card,skill,st){
  card.append(el('h2',{cls:'center',text:skill.name}));
  const box=el('section',{cls:'position-card','aria-label':'موضع الطالب على خط المستويات'});
  const cur=el('p',{cls:'position-title',text:'مستوى السؤال الحالي: '+st.lvl+' من '+MAX_LEVEL});
  const row=el('ol',{cls:'position-track','aria-label':'خط المستويات من واحد إلى تسعة'});
  const reached=confirmedPlacementLevel(st);
  for(let i=1;i<=MAX_LEVEL;i++){
   const item=el('li',{cls:'position-stop'+(i===st.lvl?' is-current':'')+(i===reached?' is-confirmed':'')},el('i',{'aria-hidden':'true'}),el('bdi',{text:String(i)}));
   if(i===st.lvl)item.setAttribute('aria-current','step');if(i===reached)item.setAttribute('aria-label','المستوى المثبّت: '+i);row.append(item);
  }
  const callout=el('div',{cls:'position-callout'},el('p',{cls:'position-mode level-status',text:levelStatus(st)}));
  if(st.moveNote)callout.append(el('p',{cls:'position-move-note',role:'status',text:st.moveNote}));
  box.append(cur,row);if(reached)box.append(el('p',{cls:'position-confirmed',text:'المستوى المثبّت: '+reached}));box.append(callout);card.append(box);
}
function levelStatus(st){
 if(st.recovery)return recoveryHud(st);
 if(st.readPlacement?.v===1){const x=st.readPlacement;return x.mode==='pair'?'سؤال تثبيت '+(x.pair.length+1)+' من 2':x.mode==='tie'?'السؤال الفاصل':'سؤال تحديد المستوى';}
 if(st.confirm)return 'سؤال تثبيت '+(st.confirm.n+1)+' من '+RAZI.limits.confirm;
 return 'سؤال قياس المستوى';
}
function placementMoveNote(before,after,status,achieved){
 if(status==='done')return 'انتهى القياس. سلّم كود النتيجة إلى المعلّم.';
 if(after>before)return '↑ صعدت من المستوى '+before+' إلى المستوى '+after;
 if(after<before)return '↓ نزلت من المستوى '+before+' إلى المستوى '+after;
 return '';
}
function exitBtn(){
  var b=el('button',{cls:'btn ghost',text:'خروج من الاختبار (يُحفظ تقدمك)'});
  b.addEventListener('click',function(){saveProg();if(planRemeasure){var rec=planRemeasure.rec;planRemeasure=null;selectedReport=rec;screen='report';}else screen='home';render();});
  return b;
}
function skipBlock(card){
  var wrap=el('div',{cls:'mt'});
  var b=el('button',{cls:'btn ghost',text:'لا أستطيع إجراء هذا الاختبار — تخطَّ'});
  var armed=false;
  b.addEventListener('click',function(){
    if(!armed){armed=true;b.textContent='متأكد؟ اضغط مرة أخرى لتخطي الاختبار نهائيًا';return;}
    skipSkill();
  });
  wrap.appendChild(b);card.appendChild(wrap);
}
function feedbackBox(ok,text){
  return el('div',{cls:'feedback '+(ok===true?'ok':ok===false?'no':'info'),text:text});
}
function continueBtn(passed,answer,choice){
  var st=testCtx.st,skill=testCtx.skill,prev=st.lvl,pending=st.pending,ms=Math.max(0,Math.round(performance.now()-testCtx.started)),rushed=choice&&!passed&&!st.confirm&&st.rush<RAZI.limits.rushFree&&ms<(prev<=2?RAZI.limits.rushEarlyMs:RAZI.limits.rushMs);
  if(st.recovery){
    const move=!testCtx.recorded?(testCtx.recorded=true,recoveryRecord(st,skill,pending,passed,answer,ms,testCtx.usedRate)):'';
    const label=$('.level-status');if(label&&move)label.textContent=move;
    const b=el('button',{cls:'btn big mt',text:st.status==='done'?'إنهاء المهارة':'السؤال التالي'});
    const owningCtx=testCtx;let advanced=false;const advance=()=>{if(advanced||screen!=='test'||testCtx!==owningCtx||!(b.isConnected||skill.type==='dict'))return;advanced=true;if(st.status==='done')screen='home';render();};
    b.addEventListener('click',advance,{once:true});
    return b;
  }
  if(!testCtx.recorded){
    testCtx.recorded=true;
    var remainingItems=remaining(st,skill), canConfirm=remainingItems===null||remainingItems.length>=RAZI.limits.confirm;
    measure(st,{id:pending.id,lvl:prev,answer:answer??'',ok:passed,ms:ms,rate:testCtx.usedRate||null,rushed:!!rushed,phase:st.confirm?'تأكيدي':'أساسي',family:pending.family||null,rule:bankFor(skill)?.[prev-1]?.find(x=>x.id===pending.id)?.rule||pending.variant?.rule||null},canConfirm,gradeOf(session.cls),skill.type);
    if(remainingItems&&!remainingItems.length&&st.lvl===prev&&st.status!=='done'){delete st.confirm;st.status='done';st.stoppedAt=prev;}
    st.moveNote=placementMoveNote(prev,st.lvl,st.status,st.achieved);delete st.pending;saveProg();
  }
  var count=$('.level-status'),cleared=st.lvl!==prev||(st.status==='done'&&!st.stoppedAt);
  if(count)count.textContent=rushed?'إجابة متسرعة؛ لم تُحتسب خطأ.':st.status==='done'?'انتهى القياس.':cleared?'انتقل إلى السؤال التالي.':st.confirm?'فحص تأكيدي: سؤالان جديدان.':levelStatus(st);
  var b=el('button',{cls:'btn big mt',text:st.status==='done'?'إنهاء المهارة':cleared?'انتقل للمستوى التالي':'السؤال التالي'});
  b.addEventListener('click',function(){if(st.status==='done')screen='home';render();},{once:true});return b;
}
function renderTest(root){
  var skill=testCtx.skill,st=initMeasure(testCtx.st),card=el('div',{cls:'main-card'});root.appendChild(card);
  // Replace only these retired, unanswered idioms when resuming a saved attempt.
  if(skill.id==='en_vocab'&&['EN-VOC-V2-L7-06','EN-VOC-L9-02'].includes(st.pending?.id)){delete st.pending;saveProg();}
  testCtx.recorded=false;testCtx.usedRate=null;if(!knownTestBank(skill)){card.append(feedbackBox(null,'بنك هذا الاختبار غير متاح. لم تُسجّل نتيجة. أعد تحميل الصفحة أو راجع المعلّم.'),exitBtn());return;}if(skill.type==='read'&&!planRemeasure)pinReadBank(st);if(recoveryEligible(skill,st))recoveryState(st);if(skill.type==='speed'){renderSpeed(card,st);return;}testHeader(card,skill,st);
  if(recoveryEligible(skill,st)){showRecovery(card,skill,st);return;}
  if(readPlacementNew(skill,st)){renderReadPlacement(card,skill,st);return;}
  var pending=st.pending;
  if(skill.type==='mathops'&&st.lvl===8&&pending?.family==='proportionAdjust8'){delete st.pending;pending=null;}
  if(pending&&skill.type==='aloud'&&pending.first){
    var latest=bankFor(skill)[st.lvl-1].find(x=>x.id===pending.id);
    if(latest&&pending.variant?.text!==latest.text){delete pending.first;saveProg();}
  }
  if(!pending&&['mathops','mathword'].includes(skill.type)){
    const avoid=st.confirm?st.log.filter(x=>x.lvl===st.lvl&&x.phase==='تأكيدي').slice(st.confirm.n?-st.confirm.n:st.log.length).map(x=>x.family).filter(Boolean):[];
    const gen=pickMathDistinct(skill,st,avoid,x=>!!st.seen[x.q+'|'+(x.visual||'')]);
    if(!gen){card.append(feedbackBox(null,'لم يتوفر سؤال جديد من فكرة مختلفة. لم تُحتسب إجابة. أعد المحاولة أو راجع المعلم.'),exitBtn());return;}
    const signature=gen.q+'|'+(gen.visual||'');st.seen[signature]=1;gen.id=(skill.type==='mathops'?'MA-OPS':'MA-WORD')+'-L'+st.lvl+'-'+Math.abs(hashCode(gen.family+'|'+signature)).toString(36);pending=st.pending=gen;saveProg();
  }else if(!pending){pending=st.pending=pickVariant(skill,st);saveProg();}
  if(!pending){st.status='done';st.stoppedAt=st.lvl;saveProg();screen='home';render();return;}
  testCtx.started=performance.now();
  if(skill.group==='math')renderMCQ(card,skill,pending.q,pending.mcq,pending.visual,pending.line);
  else {var v=bankFor(skill)[st.lvl-1].find(x=>x.id===pending.id)||pending.variant;if(skill.type==='read')renderRead(card,skill,v);else if(skill.type==='listen')renderListen(card,skill,v,v.audio);else if(skill.type==='dict')renderDict(card,skill,v,v.audio);else if(skill.type==='aloud')renderAloud(card,skill,v.text);else renderMCQ(card,skill,v.q,shuffleOpts(v));}
  card.appendChild(exitBtn());
}
function minuteCanonicalRound(x){
 const row={correct:x.correct,seconds:x.seconds};
 if(x.countVersion===1&&Number.isInteger(x.submitted)&&x.submitted>=x.correct&&x.submitted<=6000&&typeof x.interrupted==='boolean')Object.assign(row,{countVersion:1,submitted:x.submitted,interrupted:x.interrupted});return row;
}
function finishMinuteRound(r){return minuteCanonicalRound({correct:r.correct,seconds:r.seconds,countVersion:r.countVersion,submitted:r.answered,interrupted:r.interrupted});}
function reconcileMinuteMath(st){
 if(!st||st.speedMode!=='minute'||st.speedPool!=='basic-v1')return false;
 st.rounds=st.rounds||[];
 if(st.status==='active'&&(st.speedRound?.seconds===90||st.rounds.some(x=>x.seconds===90))){prog.retiredExtendedSpeed=structuredClone(st);st.rounds=[];delete st.speedRound;delete st.speedSeen;st.log=[];return true;}
 if(st.speedRound?.seconds===60&&Date.now()>=st.speedRound.deadline){if(st.rounds.length<3)st.rounds.push(finishMinuteRound(st.speedRound));delete st.speedRound;st.status='done';return true;}
 if(st.status==='active'&&st.rounds.length&&st.rounds.every(x=>x.seconds===60)){st.status='done';return true;}
 return false;
}
function renderSpeed(card,st){
 var standard=60;
 st.speedMode='minute';st.rounds=st.rounds||[];
 if(reconcileMinuteMath(st))saveProg();
 var heading=el('h2',{text:'سرعة الحساب'}), summary=el('div',{cls:'speed-summary','aria-live':'polite'}), body=el('div',{cls:'speed-body'}),back=el('button',{cls:'btn ghost mt',text:'رجوع إلى المهارات'});
 card.append(heading,el('p',{cls:'note',text:'في كل محاولة: جمع وطرح وضرب وقسمة بأعداد صغيرة. مدة كل محاولة جديدة 60 ثانية. تكفي محاولة واحدة، وتكرارها اختياري. يُسجَّل عدد الإجابات الصحيحة وإجمالي الإجابات المُرسلة والزمن. أجب بهدوء؛ لا تُطلب منك سرعة معيّنة.'}),summary,body,back);
 if(prog.retiredExtendedSpeed&&!st.rounds.length&&!st.speedRound)card.append(el('p',{cls:'note',text:'حُفظت بيانات المحاولات السابقة ذات الوقت الممتد في السجل المحلي. ابدأ محاولة جديدة مدتها دقيقة.'}));
 function home(){if(st.speedRound?.countVersion===1)st.speedRound.interrupted=true;saveProg();screen='home';render();}
 back.onclick=home;
 function scoreText(){
  summary.replaceChildren();
  if(!st.rounds.length){summary.textContent=st.speedRound?'المحاولة الأولى جارية.':'لم تبدأ أي محاولة بعد.';return;}
  const last=st.rounds[st.rounds.length-1];
  summary.append(el('p',{cls:'speed-last-result',text:'نتيجة المحاولة '+st.rounds.length}),el('p',{text:last.countVersion===1?'عدد الإجابات: '+last.submitted+' · الصحيحة: '+last.correct:'إجابات صحيحة: '+last.correct+'. إجمالي الإجابات غير مسجّل لهذه المحاولة القديمة.'}));
 }
 function complete(){
  var r=st.speedRound;if(!r)return;
  st.rounds.push(finishMinuteRound(r));delete st.speedRound;
  st.status='done';
  saveProg();render();
 }
 function next(r){
  var gen=basicSpeedQuestion(SPEED_BASIC_OPS[r.answered%4],r.seen);
  r.seen.push(gen.q);r.question=gen;r.questionAt=Date.now();
 }
 scoreText();

 if(st.rounds.length>=3||st.rounds.some(x=>x.seconds===90))return;
 var r=st.speedRound;if(!r){
  var seconds=standard,start=el('button',{cls:'btn '+(st.rounds.length?'secondary':'big')+' mt speed-start'+(st.rounds.length?' big':''),text:['ابدأ المحاولة الأولى','ابدأ المحاولة الثانية (اختياري)','ابدأ المحاولة الثالثة (اختياري)'][st.rounds.length]});
  body.append(el('p',{text:'المحاولة '+(st.rounds.length+1)+' من 3 | '+seconds+' ثانية'}),start);
  if(st.rounds.length)back.textContent='اكتفِ بالمحاولات المكتملة';
  start.onclick=()=>{if(st.speedRound||st.rounds.length>=3)return;st.speedRound={seconds:seconds,deadline:Date.now()+seconds*1000,correct:0,answered:0,countVersion:1,interrupted:false,seen:st.speedSeen||[]};st.speedSeen=st.speedRound.seen;next(st.speedRound);saveProg();render();};return;
 }
 if(Date.now()>=r.deadline){complete();return;}
 var meter=el('div',{cls:'speed-meter','aria-hidden':'true'},el('span')),time=el('div',{cls:'speed-time',role:'timer','aria-label':'الوقت المتبقي'}),q=el('p',{cls:'speed-question',dir:'ltr'}),form=el('form',{cls:'speed-form'}),inp=el('input',{inputmode:'numeric',type:'text',dir:'ltr',placeholder:'اكتب الناتج','aria-label':'الناتج',autocomplete:'off'}),submit=el('button',{type:'submit',cls:'btn',text:'إجابة'}),feedback=el('p',{cls:'note',role:'status'});
 form.append(inp,submit);body.append(el('p',{cls:'note',text:'المحاولة '+(st.rounds.length+1)+' من 3'}),time,meter,q,form,feedback);q.textContent=r.question.q;back.textContent='الرجوع إلى المهارات (الوقت يستمر)';
 var timer;
 function update(){var left=Math.max(0,r.deadline-Date.now()), sec=Math.ceil(left/1000);time.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');meter.firstChild.style.transform='scaleX('+(left/(1000*r.seconds))+')';if(left<=0){clearInterval(timer);complete();}}
 function markInterrupted(){if(r.countVersion===1&&st.speedRound===r&&Date.now()<r.deadline){r.interrupted=true;saveProg();}}
 function visibility(){if(document.visibilityState==='hidden')markInterrupted();}
 document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',markInterrupted);
 timer=setInterval(update,75);stopTestAudio=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',markInterrupted);};update();
 form.onsubmit=e=>{e.preventDefault();if(Date.now()>=r.deadline){update();return;}var v=inp.value.trim().replace(/[٠-٩۰-۹]/g,d=>'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10);if(!/^-?\d+$/.test(v)){feedback.textContent='أدخل رقمًا صحيحًا.';return;}
  var now=Date.now();if(now>=r.deadline){update();return;}var ok=Number(v)===r.question.answer;r.answered++;if(ok)r.correct++;
  st.log.push({id:'MA-SPEED-BASIC-'+Math.abs(hashCode(r.question.q)).toString(36),lvl:null,answer:v,ok:ok,ms:Math.max(0,now-r.questionAt),rate:null,rushed:false,phase:'محاولة '+(st.rounds.length+1),rule:null});
  feedback.textContent=ok?'إجابة صحيحة.':'إجابة غير صحيحة.';next(r);st.speedSeen=r.seen;saveProg();q.textContent=r.question.q;inp.value='';inp.focus();
 };inp.focus();
}
function shuffleOpts(variant){ /* يعيد {options, answer} بعد خلط الخيارات */
  var idxs=shuffle(variant.o.map(function(_,i){return i;}));
  return {options:idxs.map(function(i){return variant.o[i];}),answer:idxs.indexOf(variant.a)};
}

/* سؤال اختيار من متعدد واحد */
function appendPromptText(node,text){
  var pattern=/(?<![\p{L}\p{M}])(opposite in meaning|closest in meaning|main idea|most likely|least likely|not mentioned|smallest|largest|why|where|when|how many|كم عدد|كم يساوي|المرادفات|المرادف|مرادف|الأضداد|الضدّ?|ضدّ?|الأكبر|الأصغر|أكبر|أصغر|زوجي|فردي|رتّب|رتب|قارن|قرّب|قرب|بالمتر المربّع|محيطها|المحيط|مساحتها|المساحة|الفكرة الرئيسة|الاستنتاج|السبب|النتيجة|لماذا|أين|متى)(?![\p{L}\p{M}])/giu;
  String(text).split(pattern).forEach(function(part,i){if(!part)return;
    if(i%2)node.appendChild(el('strong',{cls:'prompt-key',text:part}));else node.append(document.createTextNode(part));
  });return node;
}
function appendMathText(node,text,prompt){
  function pieces(root,expression){
    expression.split(/([−-]?(?:\d+|[xy])\/\d+)/g).forEach(function(part){
      if(!part)return;
      var m=part.match(/^([−-]?(?:\d+|[xy]))\/(\d+)$/);
      if(!m){root.append(document.createTextNode(part));return;}
      root.appendChild(el('span',{cls:'math-frac',dir:'ltr',role:'math','aria-label':m[1]+' على '+m[2]},
        el('span',{'aria-hidden':'true',text:m[1]}),el('span',{'aria-hidden':'true',text:m[2]})));
    });
  }
  // Isolate mathematical runs from Arabic prose, including legacy saved symbols.
  text=String(text).replace(/[\u2066-\u2069]/g,'').replace(/(?<![\p{L}\p{M}])[سص](?![\p{L}\p{M}])/gu,c=>c==='س'?'x':'y');
  const expr=/(?:[−√(]?[\dxy]|[<>]=?)(?:[\dxy²³%٪.,()√=+×÷−<>:□/?-]|[ \t]+(?=[\dxy²³%٪()√=+×÷−<>:□/?-]))*/gu;
  if(!/[\u0600-\u06ff]/.test(text)){const span=el('bdi',{dir:'ltr'});pieces(span,text);node.appendChild(span);return node;}
  let end=0;
  const prose=part=>{if(!part)return;if(prompt)appendPromptText(node,part);else node.append(document.createTextNode(part));};
  for(const m of text.matchAll(expr)){prose(text.slice(end,m.index));const formula=m[0].replace(/[.,]+$/,'');const span=el('bdi',{dir:'ltr'});pieces(span,formula);node.appendChild(span);end=m.index+formula.length;}
  prose(text.slice(end));return node;
}
function renderNumberLine(spec){
  var line=el('div',{cls:'number-line',dir:'ltr',role:'img','aria-label':'خط من صفر إلى واحد مقسّم إلى '+spec.n+' أجزاء متساوية. '+Object.entries(spec.marks).map(function(x){return 'النقطة '+x[1]+' عند التدريج '+x[0];}).join('، ')});
  for(var i=0;i<=spec.n;i++){
    var tick=appendMathText(el('span',{cls:'number-tick'}),spec.marks[i]||((i===0||i===spec.n)?(i===0?'0':'1'):''));
    tick.style.left=(100*i/spec.n)+'%';line.appendChild(tick);
  }
  return line;
}
function renderMCQ(card,skill,qText,pack,visual,line){
  var qb=el('div',{cls:'q-block',lang:skill.lang});
  var formula=/^[0-9(]/.test(qText)&&(qText.endsWith('= ?')||/^\d+ [−+] \? = \d+$/.test(qText));
  var math=skill.group==='math',heading=el('div',{cls:'q-text'+((skill.lang==='en'||formula)?' en':'')});
  if(math)appendMathText(heading,qText,true);else appendPromptText(heading,qText);qb.appendChild(heading);
  if(visual)qb.appendChild(appendMathText(el('div',{cls:'task-visual',dir:'ltr'}),visual));
  if(line)qb.appendChild(renderNumberLine(line));
  if(pack.target)pack={options:pack.options,answer:pack.options.indexOf(pack.target)};
  if(math)pack=balancedDisplayPack(pack);
  var answered=false;
  pack.options.forEach(function(opt,i){
    var b=el('button',{cls:'opt'+(skill.lang==='en'?' en':''),dir:/^[-<>==0-9]/.test(opt)?'ltr':skill.lang==='en'?'ltr':'rtl'});
    if(math)appendMathText(b,opt);else b.textContent=opt;
    b.addEventListener('click',function(){
      if(answered)return;answered=true;
      var ok=(i===pack.answer);
      var btns=qb.querySelectorAll('.opt');
      if(!testCtx.st.recovery)btns[pack.answer].classList.add('correct');
      if(!ok)b.classList.add('wrong');
      btns.forEach(x=>x.disabled=true);
      qb.appendChild(feedbackBox(ok,ok?'إجابة صحيحة، أحسنت!':'إجابة غير صحيحة.'));
      const next=continueBtn(ok,opt,true),own=testCtx;next.hidden=true;next.classList.add('auto-next');qb.appendChild(next);setTimeout(()=>{if(qb.isConnected&&screen==='test'&&testCtx===own)next.click();},900);
    });
    qb.appendChild(b);
  });
  card.appendChild(qb);
}

/* قياس الفهم والاستيعاب: نصوص ومستويات مستقلة لكل لغة */
function readPlacementNew(skill,st){return skill.type==='read'&&!planRemeasure&&(st.readPlacement?.v===1||(!st.pending&&!st.log?.length&&!st.regular&&st.lvl===1&&!st.achieved));}
function readPlacementState(st){return st.readPlacement||(st.readPlacement={v:1,mode:'route',direction:'initial',pair:[],usedTexts:{},confirmed:0});}
function readBankSet(lang,st){
 const id=lang+'_read',old=window.RAZI_COMPREHENSION_BANK;
 const pinned=st?.bankRelease==='v13-legacy'||st?.bankRelease==null&&!!(st?.log?.length||st?.pending||st?.recovery||st?.readPlacement);
 if(pinned){
  const rows=['2026-12-14-review-1','2026-12-15-shared-1'].includes(old?.version)?old.levels?.[lang]:null;
  const retained=[st?.pending?.pid,...Object.keys(st?.readPlacement?.usedTexts||{}),...(st?.log||[]).map(r=>r.id?.split('/')[0])].filter(x=>typeof x==='string'&&x.includes('-COMP-'));
  const missing=retained.some(id=>!rows?.some(l=>l.some(x=>x.id===id))); 
  return rows?.length===9&&!missing?rows:window.RAZI_LEGACY_READING?.[id]||[];
 }
 return window.RAZI_TEST_BANKS?.[id]?.levels||[];
}
function readBankLevel(lang,level,st){return readBankSet(lang,st)[level-1]||null;}
function makeReadPending(st,lang,prior=[]){
 const s=readPlacementState(st), pool=readBankLevel(lang,st.lvl,st)||[];
 if(s.mode==='pair'&&s.pair.length===1&&st.lvl>=5){
  const p=pool.find(z=>z.id===s.pair[0].pid); if(!p)return null;
  const q=shuffle(p.questions.filter(z=>z.id!==s.pair[0].qid))[0];return q?{pid:p.id,qid:q.id,order:shuffle([0,1,2,3])}:null;
 }
 const eligible=pool.filter(p=>!s.usedTexts[p.id]&&(s.mode!=='pair'||st.lvl<=4||p.questions.length>=2));
 const fresh=eligible.filter(p=>!prior.includes(p.id));const p=shuffle(fresh.length?fresh:eligible)[0];if(!p)return null;
 const q=shuffle(p.questions)[0];return q?{pid:p.id,qid:q.id,order:shuffle([0,1,2,3])}:null;
}
function readPlacementAnswer(st,q,ok,ms){
 const s=readPlacementState(st),level=st.lvl; st.log=st.log||[];st.log.push({id:q.qid,lvl:level,ok,ms,phase:s.mode});s.usedTexts[q.pid]=1;delete st.pending;
 function finish(achieved){achieved=Math.max(achieved,s.confirmed||0);if(achieved===9)st.errors9=st.log.filter(r=>r.lvl===9&&!r.ok).length;st.achieved=achieved;st.status='done';st.stoppedAt=achieved===9?null:level;s.mode='done';s.pair=[];}
 function step(to,direction){if(to<=s.confirmed){finish(s.confirmed);return;}st.lvl=to;s.mode='pair';s.direction=direction;s.pair=[];}
 function verdict(passed){
  if(passed){s.confirmed=Math.max(s.confirmed,level);st.achieved=level;if(level===9||s.direction==='down')finish(level);else step(level+1,'up');return;}
  if(level===1){finish(0);return;}
  if(s.direction==='up'&&s.confirmed===level-1){READ_FAIL_AFTER_CONFIRMED(finish,step,level);return;}
  step(level-1,'down');
 }
 if(s.mode==='route'){
  if(ok&&level<9){st.achieved=level;st.lvl++;return;}
  step(level,'initial');return;
 }
 if(s.mode==='tie'){verdict(ok);return;}
 s.pair.push({pid:q.pid,qid:q.qid,ok});
 if(s.pair.length<2)return;
 if(s.pair[0].ok===s.pair[1].ok)verdict(ok);else s.mode='tie';
}
function READ_FAIL_AFTER_CONFIRMED(finish,step,level){finish(level-1);}
function readPendingValid(st,k){
 const rp=st.readPlacement;
 if(!plainObj(rp)||rp.v!==1||!['route','pair','tie','done'].includes(rp.mode)||!['initial','up','down'].includes(rp.direction)||!whole(rp.confirmed,0,9)||!Array.isArray(rp.pair)||rp.pair.length>2||!plainObj(rp.usedTexts)||Object.entries(rp.usedTexts).some(([id,x])=>x!==1||!readBankSet(k.lang,st).flat().some(p=>p.id===id)))return false;
 const pool=readBankLevel(k.lang,st.lvl,st)||[];
 const lookup=(a)=>pool.find(p=>p.id===a.pid)?.questions.some(q=>q.id===a.qid);
 if(rp.pair.some(a=>!plainObj(a)||typeof a.ok!=='boolean'||!lookup(a)))return false;
 if(st.pending){const q=st.pending;if(!plainObj(q)||!lookup(q)||!Array.isArray(q.order)||q.order.length!==4||new Set(q.order).size!==4||!q.order.every(x=>whole(x,0,3)))return false;}
 return true;
}
function renderReadPlacement(card,skill,st){
 const ctx=testCtx,s=readPlacementState(st);const pool=readBankLevel(skill.lang,st.lvl,st);
 const hist=planRemeasure?[]:previouslySeen(skill);
 const pending=st.pending||(st.pending=makeReadPending(st,skill.lang,hist));
 const p=pool?.find(x=>x.id===pending?.pid), q=p?.questions.find(x=>x.id===pending?.qid);
 if(!p||!q){delete st.pending;card.append(feedbackBox(null,'لم يُحمَّل بنك الفهم والاستيعاب أو لم تتوفر فقرة جديدة. لم تُحتسب إجابة. أعد تحميل الصفحة أو راجع المعلم.'),exitBtn());return;}
 saveProg();
 const dir=skill.lang==='en'?'ltr':'rtl';
 const text=el('div',{cls:'passage'+(dir==='ltr'?' en':''),lang:skill.lang,dir});
 text.append(el('div',{cls:'q-text',text:p.title}));p.passage.split('\n').forEach(t=>text.append(el('p',{cls:'read-passage-paragraph',text:t})));
 const box=el('div',{cls:'q-block read-placement-item',lang:skill.lang,dir});
 const title=el('div',{cls:'q-text'+(dir==='ltr'?' en':''),text:q.prompt});box.append(title);
 const feedback=el('p',{cls:'read-placement-feedback',role:'status'});card.append(text,box,feedback,exitBtn());
 const started=performance.now(),buttons=[]; let answered=false;
 pending.order.forEach(i=>{
  const b=el('button',{cls:'opt'+(dir==='ltr'?' en':''),dir,text:q.options[i]});buttons.push(b);box.append(b);
  b.onclick=()=>{if(answered)return;answered=true;buttons.forEach(x=>x.disabled=true);
   const ok=i===q.answer_index-1,before=st.lvl;readPlacementAnswer(st,pending,ok,Math.max(0,Math.round(performance.now()-started)));st.moveNote=placementMoveNote(before,st.lvl,st.status,st.achieved);
   try{localStorage.setItem('razi_seen_v13_'+session.sid+'_'+skill.id,JSON.stringify(Array.from(new Set(hist.concat(p.id)))));}catch(e){}
   saveProg();feedback.className='feedback '+(ok?'ok':'no');feedback.textContent=ok?'صح ✓':'خطأ ✗';
   const ownCard=card;setTimeout(()=>{if(screen!=='test'||testCtx!==ctx||!ownCard.isConnected)return;if(st.status==='done')screen='home';render();},1000);
  };
 });
}

/* المسار الجديد، يُستخدم للمحاولات التي لم تبدأ على النسخة السابقة */
function recoveryState(st){return st.recovery||(st.recovery={v:1,mode:'route',pair:[],confirmed:0,frontier:{},usedTexts:{}});}
function recoveryAnswer(st,ok){
 const s=recoveryState(st), l=st.lvl, before=l;
 function end(at){st.achieved=Math.max(at,s.confirmed);st.stoppedAt=st.achieved===9?null:before;st.status='done';s.mode='done';s.pair=[];}
 function next(n,mode){st.lvl=n;s.mode=mode;s.pair=[];}
 function descend(n){if(n<1||n<=s.confirmed){end(s.confirmed);return;}next(n,'pair');}
 // A capped upper-level retry does not settle any unconfirmed lower boundary.
 function failFrontier(){s.frontier[l]=Math.min(2,(s.frontier[l]||0)+1);descend(Math.max(1,l-1));}
 function verdict(ok,top){
  if(ok){s.confirmed=Math.max(l,s.confirmed);st.achieved=s.confirmed;
   if(l===9||(s.frontier[l+1]||0)>=2)end(s.confirmed);else next(l+1,'route');}
  else if(top)failFrontier();else descend(l-1);
 }
 if(l<=s.confirmed){end(s.confirmed);return;}
 if(s.mode==='route'){
  if(!ok){failFrontier();return;}
  if(l===9){next(9,'top');return;}
  next(l+1,'route');return;
 }
 if(s.mode==='tie'||s.mode==='topTie'){verdict(ok,s.mode==='topTie');return;}
 const top=s.mode==='top';s.pair.push(ok);
 if(s.pair.length===2){if(s.pair[0]===s.pair[1])verdict(ok,top);else s.mode=top?'topTie':'tie';}
}
function recoveryNeverStarted(s){return !s.pending&&!s.log?.length&&!s.regular&&s.lvl===1&&!s.achieved;}
function recoveryEligible(k,s){return !planRemeasure&&k.type!=='speed'&&k.type!=='aloud'&&(!!s.recovery||(!s.readPlacement&&recoveryNeverStarted(s)));}
function recoveryHud(st){const s=st.recovery;
 if(!s)return '';
 switch(s.mode){case 'pair':case 'top':return Array.isArray(s.pair)?'سؤال تثبيت '+(s.pair.length+1)+' من 2':'سؤال تثبيت';case 'tie':case 'topTie':return 'السؤال الفاصل';default:return 'سؤال الصعود';}
}
function recoveryPick(k,st){
 const s=recoveryState(st),l=st.lvl, prior=previouslySeen(k);
 function choose(pool){const unused=pool.filter(x=>!prior.includes(x.key));return shuffle(unused.length?unused:pool)[0]||null;}
 if(k.type==='read'){
  const bank=readBankLevel(k.lang,l,st);if(!bank)return {missing:true};
  const paired=(s.mode==='pair'||s.mode==='top')&&s.pair.length===1&&l>=5;
  const p=paired?bank.find(x=>x.id===s.pairText):choose(bank.filter(x=>!s.usedTexts[x.id]).map(x=>({key:x.id,p:x})))?.p;
  if(!p)return null;
  const q=shuffle(p.questions.filter(x=>!st.seen[x.id]))[0];if(!q)return null;
  return {id:q.id,pid:p.id,order:shuffle([0,1,2,3])};
 }
 if(k.group==='math'){
  const keyOf=x=>x.q+'|'+(x.visual||'')+'|'+JSON.stringify(x.line||null);
  const confirm=['pair','top','tie','topTie'].includes(s.mode);
  const priorFamilies=confirm?(s.mathConfirm||[]):[];
  const x=pickMathDistinct(k,st,priorFamilies,y=>!!s.usedTexts[keyOf(y)]);
  if(!x)return null;
  const key=keyOf(x);return {...x,id:'V13R-'+k.id+'-L'+l+'-'+Math.abs(hashCode(key)).toString(36),key};
 }
 const bank=bankFor(k)?.[l-1];if(!Array.isArray(bank))return {missing:true};
 let list=bank.map(v=>({id:v.id,key:v.audio||v.id})).filter(x=>!st.seen[x.id]&&!s.usedTexts[x.key]);
 // Preserve the reviewed English L2 priority, without selecting the same recording twice.
 if(k.id==='en_dict'&&l===2){const preferred=list.filter(x=>/^[wuydbq]$/.test(bank.find(v=>v.id===x.id)?.letter||''));if(preferred.length)list=preferred;}
 return choose(list);
}
function recoveryRecord(st,k,p,ok,answer,ms,rate){
 const s=recoveryState(st),l=st.lvl,mode=s.mode;
 const key=p.pid||p.key||p.id;
 if(k.type==='read'&&(mode==='pair'||mode==='top')&&!s.pair.length)s.pairText=p.pid;
 s.usedTexts[key]=1;st.seen[p.id]=1;
 if(k.group==='math'&&['pair','top','tie','topTie'].includes(mode)&&p.family)s.mathConfirm=[...new Set([...(s.mathConfirm||[]),p.family])];
 st.log.push({id:p.id,lvl:l,ok,answer:answer??'',ms,rate:rate||null,phase:mode,family:p.family||null});delete st.pending;
 if(st.log.length){try{const prior=previouslySeen(k).filter(x=>typeof x==='string');localStorage.setItem('razi_seen_v13_'+session.sid+'_'+k.id,JSON.stringify(Array.from(new Set(prior.concat(key))).slice(-1000)));}catch(e){}}
 recoveryAnswer(st,ok);if(st.lvl!==l||!['pair','top','tie','topTie'].includes(s.mode))delete s.mathConfirm;if(st.status==='done'&&st.achieved===9)st.errors9=st.log.filter(x=>x.lvl===9&&!x.ok).length;
 st.moveNote=placementMoveNote(l,st.lvl,st.status,st.achieved);saveProg();return st.moveNote;
}
function restoreQuestionHistory(st,k){
 const r=st.recovery;
 if(!plainObj(r)||r.v!==1||!['route','pair','tie','top','topTie'].includes(r.mode)||!whole(r.confirmed,0,9)||!Array.isArray(st.log))return false;
 if(!Array.isArray(r.pair)||r.pair.length>2||!r.pair.every(x=>typeof x==='boolean'))return false;
 if(!plainObj(r.frontier))return false;
 if(!plainObj(r.usedTexts)){
  if(r.usedTexts!=null&&!Array.isArray(r.usedTexts))return false;
  const keys=new Set(Array.isArray(r.usedTexts)?r.usedTexts.filter(x=>typeof x==='string'):[]);
  for(const row of st.log){
   if(typeof row?.id!=='string'||!whole(row.lvl,1,9))continue;
   if(k.type==='read'){
    const passages=readBankLevel(k.lang,row.lvl,st)||[],passage=passages.find(p=>p.questions.some(q=>q.id===row.id));
    if(passage)keys.add(passage.id);
   }else if(k.group!=='math'){
    const v=bankFor(k)?.[row.lvl-1]?.find(x=>x.id===row.id);if(v)keys.add(v.audio||v.id);
   }
  }
  // Old math logs do not contain the original generated prompt signature.
  // They cannot safely be rebuilt when an active math attempt has lost that map.
  if(k.group==='math'&&st.log.length&&!Array.isArray(r.usedTexts))return false;
  r.usedTexts=Object.fromEntries([...keys].map(key=>[key,1]));
 }
 return true;
}
function recoveryQuestionUnavailable(card){
 card.append(feedbackBox(null,'تعذّر فتح السؤال المحفوظ. لم تُحتسب إجابة ولم تتغيّر نتيجتك. ارجع إلى المادة وحاول فتح المهارة مجدّدًا. إذا بقيت الرسالة، راجع المعلّم دون مسح بيانات المتصفّح.'),exitBtn());
}
function showRecovery(card,k,st){
 const s=recoveryState(st);
 let p;try{if(!restoreQuestionHistory(st,k)){recoveryQuestionUnavailable(card);return;}p=st.pending||(st.pending=recoveryPick(k,st));}catch(e){recoveryQuestionUnavailable(card);return;}
 if(!p||p.missing){delete st.pending;
  const text=p?.missing?'تعذّر تحميل بنك الأسئلة. أعد تحميل الصفحة؛ لم تُحتسب أي إجابة.':((s.confirmed?'نتيجة مبدئية: المستوى المثبّت '+s.confirmed+'. ':'نتيجة مبدئية: لم يثبت مستوى بعد. ')+'لا تتوفر بنود جديدة هنا، ولم تُحتسب إجابة خاطئة. راجع المعلّم لاستكمال القياس.');
  if(!p)st.recovery.provisional=true;
  saveProg();card.append(feedbackBox(null,text),exitBtn());return;
 }
 s.provisional=false;saveProg();testCtx.started=performance.now();
 if(k.type==='read'){
  const r=readBankLevel(k.lang,st.lvl,st)?.find(x=>x.id===p.pid),q=r?.questions.find(x=>x.id===p.id);if(!q){card.append(feedbackBox(null,'تعذّر تحميل السؤال. لم تُحتسب إجابة.'),exitBtn());return;}
  const d=k.lang==='en'?'ltr':'rtl', v=el('div',{cls:'passage'+(d==='ltr'?' en':''),dir:d,lang:k.lang});
  v.append(el('div',{cls:'q-text',text:r.title}));r.passage.split('\n').forEach(t=>v.append(el('p',{cls:'read-passage-paragraph',text:t})));card.append(v);
  renderMCQ(card,k,q.prompt,{options:p.order.map(i=>q.options[i]),answer:p.order.indexOf(q.answer_index-1)});
 }else if(k.group==='math')renderMCQ(card,k,p.q,p.mcq,p.visual,p.line);
 else{
  const v=bankFor(k)[st.lvl-1].find(x=>x.id===p.id);
  if(!v){card.append(feedbackBox(null,'تعذّر تحميل السؤال. لم تُحتسب إجابة.'),exitBtn());return;}
  if(k.type==='listen')renderListen(card,k,v,v.audio);else if(k.type==='dict')renderDict(card,k,v,v.audio);else renderMCQ(card,k,v.q,shuffleOpts(v));
 }
 card.append(exitBtn());
}
function validateRecovery(st,k){
 const r=st.recovery;if(!plainObj(r)||r.v!==1||!['route','pair','tie','top','topTie','done'].includes(r.mode)||!whole(r.confirmed,0,9)||!Array.isArray(r.pair)||r.pair.length>2||r.pair.some(v=>typeof v!=='boolean')||!plainObj(r.frontier)||Object.entries(r.frontier).some(([a,b])=>!/^[1-9]$/.test(a)||!whole(b,1,2))||!plainObj(r.usedTexts)||Object.entries(r.usedTexts).some(([a,b])=>!sized(a,1,1000)||b!==1)||r.provisional!=null&&typeof r.provisional!=='boolean')return false;
 if(r.pairText!=null&&!sized(r.pairText,1,160))return false;
 if(st.moveNote!=null&&!sized(st.moveNote,0,250))return false;
 const q=st.pending;if(!q)return true;
 if(!plainObj(q)||!sized(q.id,1,160))return false;
 if(k.type==='read')return Array.isArray(q.order)&&q.order.length===4&&new Set(q.order).size===4&&q.order.every(i=>whole(i,0,3))&&!!readBankLevel(k.lang,st.lvl,st)?.find(p=>p.id===q.pid)?.questions.some(x=>x.id===q.id);
 if(k.group==='math')return (q.visual==null||sized(q.visual,1,240))&&(q.line==null||plainObj(q.line)&&whole(q.line.n,1,30)&&plainObj(q.line.marks)&&Object.values(q.line.marks).every(a=>sized(a,1,35)))&&sized(q.key,1,1000)&&/^[A-Za-z0-9_-]+$/.test(q.id)&&sized(q.q,1,2200)&&plainObj(q.mcq)&&Array.isArray(q.mcq.options)&&q.mcq.options.length===4&&q.mcq.options.every(x=>sized(x,1,180))&&whole(q.mcq.answer,0,3);
 return !!bankFor(k)?.[st.lvl-1]?.some(v=>v.id===q.id&&(v.audio||v.id)===q.key);
}

/* روابط تسليم النتائج لكل مادة. الصق الروابط الرسمية هنا، واترك الخانة فارغة إذا لم يُعتمد رابطها. لا تُضمّن أسماء أو أكواد في الروابط. */
var SUBJECT_FORMS_URLS={
 ar:'',   // رابط نموذج اللغة العربية
 en:'',   // رابط نموذج اللغة الإنجليزية
 math:''  // رابط نموذج الرياضيات
};
function subjectSubmitURL(id){
 const text=String(window.PQ_CONFIG?.subjectFormsUrls?.[id]||SUBJECT_FORMS_URLS[id]||'').trim();
 if(!text)return null;try{const u=new URL(text);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch(e){return null;}
}
function subjectResultDraft(id){
 const draft=resultPayload(), school='مدرسة الرازي للبنين - الحلقة 2';
 const result=liveAssessmentSkills(id).map(k=>({skill:k.id,label:k.name,value:draft.s[k.id],math:k.id==='math_speed'?draft.m.math_speed.rounds.map(r=>r.correct):null}));
 const prefix=[school,subjectTitles[id],'الطالب: '+session.name,'الصف: '+session.cls].join('\n');
 return {prefix,result};
}
function renderSubjectActions(card,id){
 const skills=liveAssessmentSkills(id), provisional=skills.filter(k=>prog.skills[k.id].recovery?.provisional&&prog.skills[k.id].status==='active');
 if(provisional.length){card.append(feedbackBox(null,'النتيجة مبدئية: يلزم استكمال القياس في '+provisional.map(k=>k.name).join('، ')+'. لا يوجد كود موحّد بعد.'));}
 finalSubjectAction(card,id);
 finalAllAction(card);
}
function makeSubjectCode(id){
 const {prefix,result}=subjectResultDraft(id);
 const compact=result.filter(x=>x.skill!=='math_speed').map(x=>x.value===null?'_':x.value).join('');
 const speed=result.find(x=>x.skill==='math_speed');
 const speedState=speed?speed.value==='s'?'s':minuteRounds(resultPayload().m.math_speed).map(x=>x.correct.toString(36)+'.'+x.seconds.toString(36)).join(','):'';
 const raw=[id,compact,speedState].join('|');return prefix+'\nRAZI-S1-'+b64urlEncode(raw)+checksum(raw);
}
function decodeSubjectCode(block){
 const lines=String(block).trim().split(/\r?\n/).map(x=>x.trim());if(lines.length!==5||lines[0]!=='مدرسة الرازي للبنين - الحلقة 2')return null;
 const name=lines[2].match(/^الطالب: (.{1,150})$/u)?.[1],cls=lines[3].match(/^الصف: (.{1,80})$/u)?.[1]; if(!name||!gradeOf(cls||''))return null;
 const m=lines[4].match(/^RAZI-S1-([A-Za-z0-9_-]{1,160})([A-Za-z0-9_-]{2})$/);if(!m)return null;
 try{
  const raw=b64urlDecode(m[1]);if(checksum(raw)!==m[2])return null;
  const a=raw.split('|');if(a.length!==3)return null;
  const [id,v,speed]=a;if(!Object.hasOwn(subjectTitles,id)||lines[1]!==subjectTitles[id]||!/^[0-9s]+$/.test(v))return null;
  const keys=liveAssessmentSkills(id).filter(k=>k.type!=='speed');if(v.length!==keys.length)return null;
  const out=keys.map((k,j)=>({label:k.name,value:v[j]==='s'?'تمّ التخطي':v[j]==='0'?'لم يثبت المستوى الأول':'المستوى '+v[j]+' من 9'}));
  if(id==='math'){
   if(speed==='s')out.push({label:'سرعة الحساب',value:'تمّ التخطي'});
   else {const r=speed.split(',');if(r.length<1||r.length>3||!r.every(x=>/^[0-9a-z]{1,4}\.[0-9a-z]{1,2}$/.test(x)))return null;const rr=r.map(x=>x.split('.').map(z=>parseInt(z,36)));if(rr.some(([correct,seconds])=>![60,90].includes(seconds)||correct>6000||seconds!==rr[0][1])||rr.length===3&&rr[0][1]!==60)return null;out.push({label:'سرعة الحساب',value:minuteScore({mode:'minute',rounds:rr.map(([correct,seconds])=>({correct,seconds}))})});}
  }else if(speed)return null;
  return {id,name,cls,out};
 }catch(e){return null;}
}
/* المسار السابق لمن بدأ قبل التحديث */
function renderRead(card,skill,variant){
  var p=el('div',{cls:'passage'+(skill.lang==='en'?' en':''),lang:skill.lang});
  if(variant.t)p.appendChild(el('div',{cls:'q-text',text:variant.t}));
  String(variant.display||variant.p).split('\n').forEach(function(text){p.appendChild(el('p',{cls:'read-passage-paragraph',text}));});
  card.appendChild(p);
  var item=variant.q[0];
  renderMCQ(card,skill,item.q,shuffleOpts(item));
}
function arabicAudioNotice(card,skill){
  if(skill.lang==='ar')card.appendChild(feedbackBox(null,'إذا لم يتضح التسجيل، أعد الاستماع أو اطلب مساعدة المعلم.'));
}
function audioPlayer(id){
  var box=el('div',{cls:'audio-controls'}), status=el('p',{cls:'note',role:'status'}), hint=el('p',{id:'assessment-audio-hint',cls:'audio-speed-hint',role:'status'});
  var ctx=testCtx,player=null,timer=null,rate=1,state='idle';
  var b=el('button',{type:'button',cls:'btn audio-play-single','aria-describedby':'assessment-audio-hint'});
  function paint(){
    b.dataset.playback=state;
    b.textContent=state==='playing'?'🔊 جارٍ التشغيل':state==='loading'?'🔊 جارٍ التحميل':'🔊 استمع';
    b.setAttribute('aria-label',state==='playing'?'التسجيل قيد التشغيل':state==='loading'?'جارٍ تحميل التسجيل':'تشغيل التسجيل');
    hint.textContent=state==='playing'?(rate===1?'اضغط للتسريع':'اضغط لإيقاف التسريع'):'';
  }
  function stop(){clearTimeout(timer);if(player){const clip=player;player=null;clip.onended=clip.onerror=clip.onplaying=clip.onpause=null;clip.pause();clip.removeAttribute('src');clip.load();}state='idle';paint();}
  function finish(ok,clip){if(clip&&clip!==player)return;stop();if(!ok)status.textContent='تعذّر تشغيل الصوت. أعد المحاولة أو اطلب مساعدة المعلم.';}
  function heard(){ctx.usedRate=Math.max(ctx.usedRate||1,rate);}
  b.addEventListener('click',function(){
    if(state==='loading')return;
    if(state==='playing'&&player&&!player.paused&&!player.ended){rate=rate===1?1.5:1;player.playbackRate=rate;heard();paint();return;}
    if(player)stop();status.textContent='';rate=1;
    if(!id||typeof Audio!=='function'){finish(false);return;}
    try{
      const clip=player=new Audio('audio/'+id);clip.preload='auto';clip.playbackRate=1;clip.preservesPitch=true;state='loading';paint();
      clip.onplaying=function(){if(clip!==player)return;clearTimeout(timer);state='playing';heard();paint();};
      clip.onended=function(){finish(true,clip);};clip.onerror=function(){finish(false,clip);};clip.onpause=function(){if(state==='playing')finish(true,clip);};
      timer=setTimeout(function(){finish(false,clip);},8000);
      var started=clip.play();if(started&&started.catch)started.catch(function(){finish(false,clip);});
    }catch(e){finish(false);}
  });
  paint();if(typeof Audio!=='function')status.textContent='الصوت غير مدعوم في هذا المتصفح.';
  stopTestAudio=stop;box.append(b,hint,status);return box;
}

/* الاستماع: نص مسموع + سؤال */
function renderListen(card,skill,variant,audioId){
  arabicAudioNotice(card,skill);
  var box=el('div',{cls:'step-card center'});
  box.appendChild(el('p',{cls:'q-text',text:'اضغط للاستماع ثم أجب عن السؤال'}));
  box.appendChild(audioPlayer(audioId));
  card.appendChild(box);
  renderMCQ(card,skill,variant.q,shuffleOpts(variant));
  skipBlock(card);
}

/* القراءة الجهرية عبر المايك */
var stopTestAudio=function(){};
function renderAloud(card,skill,variant){
  if(!srAvailable()){
    card.appendChild(feedbackBox(null,'التعرّف على الكلام غير متاح هنا. جرّب كروم مع اتصال بالإنترنت ومايكروفون.'));
    skipBlock(card);return;
  }
  card.appendChild(el('div',{cls:'read-label',text:'اقرأ هذا النص بصوت مرتفع'}));
  var sentence=el('div',{cls:'say-box'+(skill.lang==='en'?' en':''),lang:skill.lang,text:variant});
  card.appendChild(sentence);
  var round=el('p',{cls:'center muted',text:'قراءة النص: المحاولة ١ من ٢'});
  var mic=el('button',{cls:'mic-btn',type:'button','aria-pressed':'false',text:'🎙 بدء القراءة'});
  var status=el('p',{cls:'center muted',role:'status',text:'اضغط بدء القراءة. خذ وقتك، واضغط إنهاء عند الانتهاء.'});
  var heard=el('p',{cls:'heard',dir:'auto',lang:skill.lang,text:'سيظهر كلامك هنا أثناء القراءة.'});
  var feedback=el('div',{role:'status'});
  [round,mic,status,heard,feedback].forEach(function(e){card.appendChild(e);});
  var progress=testCtx.st.pending,passAt=READ_PASS[skill.lang];
  card.appendChild(el('p',{cls:'note center',text:'الحد المطلوب لمطابقة الكلمات: '+passAt+'٪. المحاولتان للنص نفسه تُحسبان سؤالًا واحدًا.'}));
  if(skill.lang==='en')card.appendChild(el('p',{cls:'note center'},'نتسامح مع بعض الأصوات المتقاربة في التصحيح، مثل ',el('bdi',{dir:'ltr',text:'desk / disk'}),'.'));
  var rec=null,attempts=progress.first?1:0,best=progress.first?progress.first.acc:0;
  function idle(){rec=null;mic.classList.remove('rec');mic.setAttribute('aria-pressed','false');mic.disabled=false;
    mic.textContent=attempts?'🎙 أعد القراءة':'🎙 بدء القراءة';}
  function highlight(marks){
    sentence.replaceChildren();
    variant.trim().split(/\s+/).forEach(function(w,i){if(i)sentence.append(' ');sentence.appendChild(el(marks[i]?'span':'mark',{text:w}));});
    round.textContent='قراءة النص: المحاولة ٢ من ٢';
    status.textContent=marks.includes(false)?'راجع الكلمات الملوّنة التي لم يتعرّف عليها المتصفح، ثم أعد قراءة النص كاملًا.':'أعد قراءة النص من دون إضافة كلمات أخرى.';
  }
  if(progress.first){
    highlight(progress.first.marks);mic.textContent='🎙 أعد القراءة';
  }
  function score(txt){
    attempts++;idle();
    var acc=accuracy(variant,txt,skill.lang);best=Math.max(best,acc);
    var passed=best>=passAt;
    heard.textContent=txt;
    feedback.replaceChildren(feedbackBox(acc>=passAt,'مطابقة الكلمات حسب التعرّف الآلي: '+acc+'٪'+(attempts===2?' | أفضل مطابقة: '+best+'٪':'')));
    if(acc<100&&attempts===1){
      progress.first={acc:acc,marks:matchedWords(variant,txt,skill.lang)};saveProg();highlight(progress.first.marks);
      mic.focus();return;
    }
    mic.disabled=true;mic.textContent='🎙 انتهت القراءة';status.textContent=passed?'أحسنت!':'انتهت محاولتا هذا النص.';
    var next=continueBtn(passed,best+'%',false);feedback.appendChild(next);next.focus();
  }
  function failed(err){
    idle();
    var messages={'not-allowed':'اسمح باستخدام المايكروفون ثم أعد المحاولة.','service-not-allowed':'خدمة التعرّف غير متاحة. جرّب كروم عبر اتصال آمن.','audio-capture':'تأكد من توصيل المايكروفون ثم أعد المحاولة.','network':'تعذّر الاتصال بخدمة التعرّف. أعد المحاولة.','no-speech':'لم يتعرّف المتصفح على كلام. جرّب مجددًا.'};
    status.textContent=(messages[err]||'تعذّر تشغيل التعرّف. أعد المحاولة.')+' لم تُحتسب محاولة.';
  }
  mic.addEventListener('click',function(){
    if(rec){rec.stop();return;}
    mic.disabled=true;mic.textContent='جارٍ فتح المايكروفون…';
    status.textContent='بانتظار تفعيل المايكروفون';
    heard.textContent='سيظهر كلامك هنا أثناء القراءة.';
    try{rec=recognitionSession(skill.lang,{started:function(){
      mic.disabled=false;mic.classList.add('rec');mic.setAttribute('aria-pressed','true');
      mic.textContent='⏹ إنهاء القراءة';status.textContent='المايكروفون يعمل. اقرأ بهدوء، ثم اضغط إنهاء.';
    },finishing:function(){mic.disabled=true;status.textContent='جارٍ إنهاء التعرّف…';},
    update:function(txt){heard.textContent=txt||'بانتظار كلامك…';},done:score,error:failed});rec.start();}
    catch(e){failed('error');}
  });
  stopTestAudio=function(){if(rec){rec.cancel();rec=null;}};
  skipBlock(card);
}

/* الإملاء: حقل واحد وصوت تلقائي مع زر لإعادة الاستماع */
var DICT_EQUIVALENTS=Object.freeze({
 'AR-DICT-L8-02':[['كيلا','كي لا']],
 'AR-DICT-L9-01':[['قرؤوا','قرأوا']],
 'AR-DICT-L9-03':[['بدؤوا','بدأوا']],
 'AR-DICT-L9-04':[['قرؤوها','قرأوها']],
 'AR-DICT-L9-07':[['قرؤوا','قرأوا']],
 'AR-DICT-L9-08':[['أنشؤوا','أنشأوا']],
 'EN-DICT-L7-05':[['neighbor','neighbour']]
});
function dictAnswerAccepted(value,variant,lang,level){
 if(lang==='ar'&&Array.from(value.normalize('NFC')).some(c=>/\p{L}/u.test(c)&&!/\p{Script=Arabic}/u.test(c)))return false;
 var actual=raziDict(value,lang,level), expected=raziDict(variant.letter||variant.text,lang,level);
 if(actual===expected)return true;
 function compound(s){return s.replace(/\b(fire man|fire fighter|class room|play ground|week end|home work|tooth brush|note book|sun light|rain coat|break fast|grand mother|grand father|birth day|foot ball|water fall|book shop|some thing|every thing|some one|every one|after noon|news paper|door bell|lunch box|school bag|back pack|sun flower|book case|bed room|bath room)\b/g,v=>v.replace(' ',''));}
 if(lang==='en'&&!variant.letter){actual=compound(actual);expected=compound(expected);if(actual===expected)return true;}
 var alternate=DICT_EQUIVALENTS[variant.id];if(!alternate)return false;
 function unify(s){return alternate.reduce(function(t,pair){
   var preferred=raziDict(pair[0],lang,level),other=raziDict(pair[1],lang,level);
   return (' '+t+' ').replaceAll(' '+other+' ',' '+preferred+' ').trim();
 },s);}
 return unify(actual)===unify(expected);
}
function renderDict(card,skill,variant,audioId){
 var isLetter=!!variant.letter, ctx=testCtx, closed=false, submitted=false, clip=null, playAttempt=0, timer=null;
 var form=el('form',{cls:'dict-form'}), row=el('div',{cls:'dict-input-row'});
 var label=el('label',{for:'dict-answer',text:isLetter?'استمع واكتب الحرف.':'استمع واكتب ما سمعت.'});
 var input=el('input',{id:'dict-answer',type:'text',dir:skill.lang==='ar'?'rtl':'ltr',lang:skill.lang,cls:skill.lang==='en'?'en':'',placeholder:isLetter?'حرف واحد':'اكتب هنا',spellcheck:'false',autocorrect:'off',autocapitalize:'off',autocomplete:'off',enterkeyhint:'next','aria-describedby':'dict-audio-status'});
 var replay=el('button',{type:'button',cls:'btn secondary dict-replay',text:'إعادة الاستماع'}),submit=el('button',{type:'submit',cls:'btn dict-submit',text:'التالي'});
 var status=el('p',{id:'dict-audio-status',cls:'note dict-status',role:'status'}),feedback=el('div',{cls:'dict-feedback',role:'status','aria-live':'polite'});
 var prior=ctx.dictFeedback;delete ctx.dictFeedback;
 row.append(input,replay);form.append(label,row,submit,status,feedback);card.appendChild(form);
 function quiet(){++playAttempt;if(!clip)return;clip.onplaying=clip.onended=clip.onerror=null;clip.pause();}
 stopTestAudio=function(){closed=true;clearTimeout(timer);quiet();if(clip){clip.removeAttribute('src');clip.load();clip=null;}};
 function play(manual){
   if(closed||submitted)return;quiet();var turn=playAttempt;
   function failure(err){if(closed||turn!==playAttempt)return;status.textContent=err?.name==='NotAllowedError'&&!manual?'لبدء الصوت، اضغط «إعادة الاستماع».':'تعذّر تشغيل التسجيل. اضغط «إعادة الاستماع» للمحاولة مرة أخرى.';}
   if(!audioId||typeof Audio!=='function'){failure();return;}
   try{
     if(clip?.error){clip.removeAttribute('src');clip.load();clip=null;}
     if(!clip){clip=new Audio('audio/'+audioId);clip.preload='auto';}
     clip.playbackRate=1;clip.currentTime=0;
     clip.onplaying=function(){if(!closed&&turn===playAttempt){ctx.usedRate=1;status.textContent='جارٍ تشغيل التسجيل…';}};
     clip.onended=function(){if(!closed&&turn===playAttempt)status.textContent='';};clip.onerror=failure;
     status.textContent='';var attempt=clip.play();if(attempt&&attempt.catch)attempt.catch(failure);
   }catch(err){failure(err);}
 }
 replay.onclick=function(){play(true);};
 form.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.isComposing||e.keyCode===229||e.repeat))e.preventDefault();});
 form.addEventListener('submit',function(e){
   e.preventDefault();var value=input.value;if(closed||submitted)return;
   if(!value.trim()){input.focus();return;}
   submitted=true;quiet();
   var ok=dictAnswerAccepted(value,variant,skill.lang,ctx.st.lvl), next=continueBtn(ok,value,false);
   var message=ok?'الإجابة السابقة صحيحة.':'الإجابة السابقة غير صحيحة. الصواب: «'+(variant.letter||variant.text)+'»';
   if(ctx.st.status==='done'){
     input.disabled=replay.disabled=submit.disabled=true;status.textContent='';
     next.hidden=true;next.classList.add('auto-next');feedback.append(feedbackBox(ok,ok?'إجابة صحيحة.':message),next);timer=setTimeout(function(){if(!closed)next.click();},950);
   }else{
     ctx.dictFeedback={ok:ok,message:message}; next.click();
   }
 });
 skipBlock(card);
 if(prior)feedback.appendChild(feedbackBox(prior.ok,prior.message));
 input.focus({preventScroll:true});play(false);
}

function dictationMatches(input,target,lang,letter){
  if(letter){
    var value=input.trim().normalize('NFC');
    if(lang==='en')return /^[A-Za-z]$/.test(value)&&value.toLowerCase()===target;
    return value.replace(AR_DIAC,'').replace(/[أإآٱ]/g,'ا')===target;
  }
  var norm=lang==='ar'?normArDict:normEn;
  return norm(input)===norm(target);
}


;

/* ===== شاشة النتائج ===== */
function copyText(txt,btn,doneMsg){
  function ok(){if(btn){var old=btn.textContent;btn.textContent=doneMsg||'تم النسخ ✓';setTimeout(function(){btn.textContent=old;},2000);}}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(ok,function(){fallback();});
  }else fallback();
  function fallback(){
    var ta=el('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.focus();ta.select();
    try{document.execCommand('copy');ok();}catch(e){}
    document.body.removeChild(ta);
  }
}
function gradeGuide(grade){return 'الصف '+grade+' | المكافئات والحدود إرشادية تجريبية، وليست معايير رسمية.';}
function minuteRounds(meta){if(meta?.mode!=='minute'||!Array.isArray(meta.rounds)||meta.rounds.length>3)return [];var rows=meta.rounds;if(!rows.every(x=>Number.isInteger(x?.correct)&&x.correct>=0&&[60,90].includes(x.seconds)&&x.seconds===rows[0].seconds)||rows.length===3&&rows[0].seconds!==60)return [];return rows;}
function minuteBest(meta){var r=minuteRounds(meta);return r.length&&(r[0].seconds===60||r.length===2)?Math.max(...r.map(x=>x.correct)):null;}
function minuteScore(meta){var r=minuteRounds(meta),best=minuteBest(meta);return best!==null?best+' إجابة صحيحة في '+r[0].seconds+' ثانية'+(r[0].seconds===90?' (وقت ممتد)':''):r.length?'محاولة سابقة غير مكتملة':'غير مقاسة';}
function classify(value,grade,id,edition,meta){if(id==='math_speed'&&meta?.mode==='minute')return {rank:null,txt:value==='s'?'مُتخطّاة':minuteScore(meta),clsName:'lvl-mid'};var rank=raziRank(value,grade,edition,meta?.e);return {rank,txt:rank!==null?RAZI.classification[rank]:value==='s'?'مُتخطّاة':Number.isInteger(value)?'نتيجة سابقة دون مقارنة':'غير مقاسة',clsName:rank===null?'lvl-mid':['lvl-weak','lvl-mid','lvl-good','lvl-advanced'][rank]};}
function attainment(rec){var score=SKILLS.map(k=>classify(rec.s[k.id],gradeOf(rec.c),k.id,rec.r,rec.m?.[k.id]).rank).filter(x=>x!==null);return {met:score.filter(x=>x>=2).length,total:score.length};}
function skillBreakdown(values,grade,edition,meta){var grid=el('div',{cls:'cards-report'});SKILLS.forEach(k=>{var v=values[k.id],m=meta?.[k.id],c=classify(v,grade,k.id,edition,m),eq=c.rank!==null?RAZI.levelGrades[v]:null,d=eq?grade-eq:null;var card=el('section',{cls:'skill-result'},el('b',{text:k.name}),el('div',{text:k.type==='speed'&&m?.mode==='minute'?(minuteRounds(m).map(r=>r.correct+' صحيحة').join(' | ')||'دون محاولات مسجّلة'):Number.isInteger(v)?'المستوى '+v+' من 9':'دون مستوى مقاس'}),el('small',{text:eq?'المكافئ: الصف '+eq+' | '+(d===0?'في مستواه':d>0?'متأخر '+d+' صفوف':'أعلى بـ'+(-d)+' صفوف'):c.rank!==null?'دون مكافئ صفّي':k.type==='speed'&&m?.mode==='minute'?'مقياس مستقل، بلا تصنيف صفّي':'دون مقارنة صفية'}),el('p',{cls:c.clsName,text:c.txt}));grid.append(card);});return grid;}
function teacherStore(){
  try{const data=JSON.parse(localStorage.getItem('razi_teacher')||'{}');return plainObj(data)?data:{};}catch(e){return {};}
}
function saveTeacherStore(s){try{localStorage.setItem('razi_teacher',JSON.stringify(s));}catch(e){}}

function validTeacherRec(r){return plainObj(r)&&sized(r.n,1,200)&&sized(r.i,1,120)&&sized(r.c,1,120)&&!!gradeOf(r.c)&&plainObj(r.s);}
var selectedReport=null;
window.addEventListener('DOMContentLoaded',()=>{if(document.getElementById('app'))finalBoot();});

;
/* Local, value-only reader for ordinary Microsoft Forms .xlsx exports. No dependencies or requests. */
'use strict';
const FINAL_XLS_MAX_BYTES=8000000, FINAL_XLS_XML_BYTES=16000000, FINAL_XLS_MAX_ROWS=2501;
const FINAL_IMPORT_QUESTION='انسخ كود النتيجة هنا';
const FINAL_FORM_COLUMNS=new Set(['انسخ كود النتيجة هنا','انسخ كود النتيخه هنا','كود النتيجة','رمز النتيجة','result code','paste result code here','paste the result code here','copy the result code here']);
function finalColumnLabel(s){return String(s).normalize('NFKC').replace(/[\u0610-\u061a\u064b-\u065f\u0670\u0640\u200e\u200f\ufeff]/gu,'').trim().toLowerCase().replace(/\s+/gu,' ').replace(/[.!؟:]+$/u,'').trim();}
function finalCodeCandidate(s){return /^(?:razi-r-(?:ar|en|math)(?:\s|\||$)|RAZI-C2-ALL(?:\s|\||$)|RAZI(?:-S1|[1234])-)/u.test(s);}
function finalExtractColumn(rows,allowCodesOnly){
 const possible=[];for(let i=0;i<Math.min(rows.length,15);i++){
  const a=rows[i];if(!a)continue;const positions=[];
  a.forEach((c,j)=>{if(FINAL_FORM_COLUMNS.has(finalColumnLabel(c)))positions.push(j);});
  if(positions.length>1)throw Error('multiple');if(positions.length===1){possible.push([i,positions[0]]);break;}
 }
 if(possible.length){const [i,j]=possible[0];return rows.slice(i+1).map(r=>String(r?.[j]??'').trim()).filter(Boolean);}
 if(allowCodesOnly&&rows.every(r=>!r||r.filter(v=>String(v).trim()).length<=1)){
  const a=rows.filter(Boolean).flatMap(r=>r.map(v=>String(v).trim()).filter(Boolean));if(a.some(finalCodeCandidate))return a;
 }
 return null;
}
function finalTableRows(text){
 // A TSV copied from Excel can contain quoted multiline cells and quotes doubled by Excel. CSV also works.
 const tab=text.includes('\t');
 const csv=!tab&&text.split('\n').slice(0,15).some(l=>l.includes(',')&&l.split(',').some(c=>FINAL_FORM_COLUMNS.has(finalColumnLabel(c.replace(/^"|"$/g,'')))));
 const quotedColumn=!tab&&!csv&&text.split('\n').slice(0,15).some(l=>l.startsWith('"')&&(finalCodeCandidate(l.slice(1))||l.slice(1)==='مدرسة الرازي للبنين - الحلقة 2'||FINAL_FORM_COLUMNS.has(finalColumnLabel(l.slice(1).replace(/"$/u,'')))));
 if(!tab&&!csv&&!quotedColumn)return text.split('\n').map(s=>[s]);
 const sep=csv?',':'\t';
 const rows=[];let row=[],cell='',quoted=false,after=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=false;after=true;}else cell+=c;continue;}
  if(c===sep||c==='\n'||c==='\r'){
   if(row.length>=300)throw Error('size');row.push(cell);cell='';after=false;
   if(c!==sep){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[];if(rows.length>FINAL_XLS_MAX_ROWS)throw Error('size');}continue;
  }
  if(after)throw Error('table');if(c==='"'&&!cell)quoted=true;else cell+=c;
 }
 if(quoted)throw Error('table');if(cell||row.length||after)rows.push([...row,cell]);return rows;
}
function finalClipboardText(s){return String(s??'').replace(/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu,'').replace(/\r\n?|[\u2028\u2029]/gu,'\n');}
function finalClipboardCell(s){return finalClipboardText(s).trim();}
function finalJoinTextCodes(cells){
 const result=[];const clean=cells.map(c=>{
  const x=finalClipboardCell(c);if(/^`{3}$/u.test(x))return '';const m=x.match(/^(`{1,3})\s*([\s\S]*?)\s*\1$/u);return m?m[2]:x;
 }).filter(Boolean);
 for(let i=0;i<clean.length;i++){
  const code=clean[i];
  if(/^RAZI-C2-ALL(?:\s|\||$)/u.test(code)&&!code.includes('\n')&&/^AR\s*\|/u.test(clean[i+1]??'')&&/^EN\s*\|/u.test(clean[i+2]??'')&&/^MATH\s*\|/u.test(clean[i+3]??'')){
   result.push(clean.slice(i,i+4).join('\n'));i+=3;continue;
  }
  if(code==='مدرسة الرازي للبنين - الحلقة 2'&&/^الطالب:\s/u.test(clean[i+2]??'')&&/^الصف:\s/u.test(clean[i+3]??'')&&/^RAZI-S1-/u.test(clean[i+4]??'')){
   result.push(clean.slice(i,i+5).join('\n'));i+=4;continue;
  }
  result.push(code);
 }
 return result;
}
function finalCodeFromText(text){
 if(text.length>4000000)throw Error('size');
 const rows=finalTableRows(finalClipboardText(text));if(rows.length>FINAL_XLS_MAX_ROWS*5)throw Error('size');
 const codes=finalExtractColumn(rows,true);if(codes)return finalJoinTextCodes(codes);
 // Plain single-column input can include invalid codes. Let the import receipt count them.
 if(rows.every(r=>r.filter(c=>String(c).trim()).length<=1))return finalJoinTextCodes(rows.flat());
 throw Error('header');
}
function finalXlsZip(buf){
 const dv=new DataView(buf),all=new Uint8Array(buf);if(all.length<22||all.length>FINAL_XLS_MAX_BYTES)throw Error('size');
 const u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true),decoder=new TextDecoder('utf-8',{fatal:true});let end=-1;
 for(let i=all.length-22;i>=Math.max(0,all.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===all.length){end=i;break;}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('excel');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16),entries=new Map();
 if(!count||count>256||start+size!==end)throw Error('excel');
 for(let i=0,p=start;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)throw Error('excel');
  const flag=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),uncompressed=u32(p+24),len=u16(p+28),extra=u16(p+30),comment=u16(p+32),off=u32(p+42),next=p+46+len+extra+comment;
  if(!len||next>end||u16(p+34)||off+30>start)throw Error('excel');
  const path=decoder.decode(all.subarray(p+46,p+46+len));if(entries.has(path))throw Error('excel');
  entries.set(path,{flag,method,crc,compressed,uncompressed,off});p=next;if(i===count-1&&p!==end)throw Error('excel');
 }
 let expanded=0;const crcTable=Array.from({length:256},(_,v)=>{for(let i=0;i<8;i++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v;});
 return async function(path,optional=false){
  const x=entries.get(path);if(!x){if(optional)return null;throw Error('excel');}
  const {off,flag,method,crc,compressed,uncompressed}=x;if(flag&1||![0,8].includes(method)||u32(off)!==0x04034b50||u16(off+8)!==method)throw Error('excel');
  if(uncompressed>FINAL_XLS_XML_BYTES||(expanded+=uncompressed)>32_000_000)throw Error('size');
  const n=u16(off+26),base=off+30+n+u16(off+28);if(base+compressed>start||decoder.decode(all.subarray(off+30,off+30+n))!==path)throw Error('excel');
  let bytes=all.subarray(base,base+compressed);
  if(method===8){
   let stream;try{stream=new DecompressionStream('deflate-raw');}catch{throw Error('browser');}
   const r=new Blob([bytes]).stream().pipeThrough(stream).getReader(),output=new Uint8Array(uncompressed);let at=0;
   while(true){const it=await r.read();if(it.done)break;if(at+it.value.length>uncompressed){await r.cancel();throw Error('size');}output.set(it.value,at);at+=it.value.length;}
   if(at!==uncompressed)throw Error('excel');bytes=output;
  }else if(bytes.length!==uncompressed)throw Error('excel');
  let check=0xffffffff;for(const b of bytes)check=(check>>>8)^crcTable[(check^b)&255];if(((check^0xffffffff)>>>0)!==crc)throw Error('excel');
  const txt=decoder.decode(bytes);if(/<!DOCTYPE|<!ENTITY/iu.test(txt))throw Error('excel');
  const doc=new DOMParser().parseFromString(txt,'application/xml');if(doc.querySelector('parsererror'))throw Error('excel');return doc;
 };
}
const finalTags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
const finalRich=node=>Array.from(node.children).map(x=>x.localName==='t'?x.textContent:x.localName==='r'?Array.from(x.children).filter(z=>z.localName==='t').map(z=>z.textContent).join(''):'').join('');
async function finalCodesFromXlsx(buffer){
 const read=finalXlsZip(buffer),wb=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');const sheets=finalTags(wb,'sheet').filter(s=>!['hidden','veryHidden'].includes(s.getAttribute('state')));if(!sheets.length||sheets.length>10)throw Error('excel');
 const byId=new Map(finalTags(rels,'Relationship').map(x=>[x.getAttribute('Id'),x]));
 const pathOf=r=>{const t=r?.getAttribute('Target')||'';if(r?.getAttribute('TargetMode')==='External'||!(/^(?:\/xl\/)?(?:worksheets\/[\w.-]+\.xml|sharedStrings\.xml)$/u.test(t))||t.includes('..'))throw Error('excel');return t.startsWith('/')?t.slice(1):'xl/'+t;};
 const sharedRel=[...byId.values()].find(r=>r.getAttribute('Type')?.endsWith('/sharedStrings')),shared=await read(sharedRel?pathOf(sharedRel):'xl/sharedStrings.xml',true);const strings=shared?finalTags(shared,'si').map(finalRich):[];
 let result=null;
 for(const s of sheets){
  const id=Array.from(s.attributes).find(a=>a.localName==='id')?.value,r=byId.get(id);if(!r?.getAttribute('Type')?.endsWith('/worksheet'))continue;
  const ws=await read(pathOf(r)),sd=finalTags(ws,'sheetData')[0];if(!sd)continue;
  const xr=Array.from(sd.children).filter(x=>x.localName==='row');if(xr.length>FINAL_XLS_MAX_ROWS)throw Error('size');
  const rows=xr.map(row=>{
   const data=[];for(const c of row.children){if(c.localName!=='c')continue;const col=c.getAttribute('r')?.match(/^([A-Z]{1,2})\d+$/u)?.[1];if(!col)continue;const j=[...col].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)-1;if(j>299)continue;
    const val=Array.from(c.children),type=c.getAttribute('t');if(val.some(v=>v.localName==='f'))continue; // never calculate or import formula cells
    const v=val.find(x=>x.localName==='v')?.textContent,ix=v&&/^\d+$/u.test(v)?Number(v):-1;
    if(type==='s'&&Number.isSafeInteger(ix)&&ix>=0&&ix<strings.length)data[j]=strings[ix];else if(type==='inlineStr'){const is=val.find(x=>x.localName==='is');if(is)data[j]=finalRich(is);}else if(type==='str'&&v)data[j]=v;
   }return data;
  });
  const codes=finalExtractColumn(rows,false);if(codes){if(result)throw Error('multiple');result=codes;}
 }
 if(!result)throw Error('header');return result.map(v=>v.replace(/_x([0-9a-fA-F]{4})_/gu,(_,n)=>String.fromCharCode(parseInt(n,16))));
}
function finalImportError(e){switch(e.message){
 case 'size':return 'الدفعة كبيرة. ارفع ملفًا لا يتجاوز ٨ ميغابايت، وقسّم الردود إلى دفعات لا تتجاوز ٢٥٠٠ رد.';
 case 'header':return 'لم نجد عمود «'+FINAL_IMPORT_QUESTION+'». انسخ صف العناوين أيضًا، أو الصق عمود الأكواد فقط. في Excel تأكّد من عنوان السؤال ثم أعد تصدير الملف.';
 case 'multiple':return 'وجدنا أكثر من عمود أو ورقة للأكواد. أبقِ عمود إجابات واحدًا ثم أعد المحاولة.';
 case 'browser':return 'هذا المتصفّح لا يدعم قراءة Excel هنا. انسخ الردود والصقها، أو استخدم إصدارًا حديثًا من Chrome أو Edge.';
 case 'table':return 'تعذّرت قراءة الجدول الملصق. انسخه مجددًا من Excel مع صف العناوين، أو انسخ عمود الأكواد وحده.';
 default:return 'تعذّرت قراءة الملف. أعد تنزيل ملف .xlsx عادي غير محمي من Microsoft Forms، أو الصق عمود الأكواد.';
}}

;
/* Proposals for teacher review, not bank keys or a replacement scoring rule. */
const ASSESSMENT_SUPPORT_MAP={"ar_read":[["المعلومة الصريحة","درّب على سؤال من/أين/ماذا، ثم العودة إلى الجملة وتحديد الكلمة الدالة.","يستخرج اسمًا أو شيئًا أو مكانًا من نص جديد قصير ويشير للعبارة المطابقة. لا تُحتسب المعلومة المعقولة التي لم ترد."],["مرجع الكلمة","ميّز بين الضمير والاسم، وافحص المطابقة والمعنى والمسافة بينهما.","يربط ضميرًا أو اسم إشارة بشخص أو شيء من النص ويشرح سبب استبعاد اسم آخر قريب."],["التسلسل","ابنِ شريطًا زمنيًا، وافصل ترتيب ذكر الجمل عن ترتيب وقوع الأحداث.","يعيد ترتيب ثلاثة أحداث من نص غير مألوف، ويشير إلى «قبل/بعد» أو قرينة زمنية."],["السبب المذكور","ميّز بين الفعل وسببه المصرّح به؛ ابحث عن «لأنّ/بسبب/حتى» حسب العبارة.","يحدد سببًا نصيًا لحدث معيّن ويستشهد بالجزء الذي يذكره، من دون اختراع دافع غير مكتوب."],["الاستنتاج","علّم الربط بين قرينة أو أكثر وما تعنيه، وميّز الاستنتاج عن التخمين.","يستنتج دافعًا أو شعورًا أو أثرًا غير مذكور حرفيًا، ويفسّر صلته بقرينة مناسبة."],["الفكرة الرئيسية والتفاصيل","فرّق بين الموضوع والفكرة التي يقولها النص عنه؛ اختبر التفاصيل التي تسندها.","يلخّص الفكرة بجملة أو عنوان ويختار تفاصيل داعمة لا مجرد تفصيل لافت."],["وظيفة جزء من النص","بيّن وظائف المثال والوصف والمقارنة والخاتمة بحسب موضعها.","يشرح لماذا أضاف الكاتب فقرة أو مثالًا، وكيف تتغير الرسالة لو حُذف، مستندًا إلى السياق."],["مقارنة الآراء","رتّب الادعاء والسبب والمصلحة لكل رأي في جدول مقابلة.","يستخرج اتفاقًا واختلافًا ذا أثر بين موقفين، ويعلّل مفاضلة بشرط محدد لا بتفضيل شخصي فقط."],["تقييم الدليل","افصل جودة الادعاء عن جودة الدليل؛ افحص الملاءمة وحدود العينة أو المقارنة.","يحكم هل يكفي دليل معروض للنتيجة، ويسمّي قيدًا وما الدليل الإضافي الذي سيغيّر الحكم."]],"en_read":[["المعلومة الصريحة","علّم كلمات السؤال وأسماء الأشياء والأماكن في جملة أو فقرة قصيرة، ثم العودة إلى النص.","يستخرج معلومة مذكورة مباشرة ويطابقها بعبارة في نص إنجليزي غير مألوف."],["مرجع الكلمة أو الضمير","اربط it/she/they أو عبارة الإشارة باسمها مع مقارنة المراجع القريبة.","يعيّن المرجع الصحيح ويشير إلى جملة تدعمه؛ لا تكفي المطابقة الشكلية وحدها."],["التسلسل والتفاصيل الإجرائية","ترجم علامات الزمن إلى خط زمني وافصل تفاصيل اليوم والمدة والخطوة.","يرتب أحداثًا أو تعليمات ويستخرج تفصيلًا زمنيًا من نص جديد؛ هذه البؤرة تشمل بعض التفاصيل النصية المساندة."],["السبب والنتيجة الظاهران","درّب على because/so ومقارنة السبب بالنتيجة وقرائن قريبة من النص.","يربط قرارًا بسبب ذُكر أو ظهر في جمل متجاورة، مع توضيح العبارة ذات الصلة."],["الاستنتاج والتوقّع المقيّد","امزج قرائن الموقف بدل تعميم الخبرة الشخصية على النص.","يتوقّع أثر تغيير شرط أو يستنتج دافعًا، ويبرر ذلك بأدلة من نص جديد."],["التلخيص والفكرة المركزية","قارن عناوين تلخص النص بعناوين تصف تفصيلًا واحدًا.","يختار أو يصوغ خلاصة تحفظ الفكرة وترتيب المعلومات المهمة بلا زيادة غير مسندة."],["وظيفة البنية والمثال","درّب على بيان دور المثال والمقارنة والعلاقة بين فقرتين.","يشرح وظيفة تفصيل داخل النص، ويميز تقديم خلفية من دعم نتيجة أو توضيح مقارنة."],["مقارنة المواقف والبدائل","أنشئ بطاقة لكل موقف: هدف، قيد، ميزة، كلفة أو تنازل.","يقارن اقتراحين ويشرح ميزة أو تنازلًا مرتبطًا بشرط في النص."],["تقييم الدليل والنتيجة","ناقش حدود الاستبانة أو التجربة وشروط استنتاج أقوى.","يميّز نتيجة يمكن دعمها من تعميم غير مبرّر، ويسمّي اختبارًا أو بيانات تقوّي الدليل."]],"ar_dict":[["الحروف الأساسية","اربط اسم الحرف بصوته وشكله، ومارس الكتابة عبر بطاقة ونموذج ثم كتابة حرة.","يكتب الحرف المسموع في تسجيل منفصل، ولا يُفسّر انقطاع الصوت كخطأ في المعرفة."],["حروف متقاربة","قارن أزواجًا متقاربة صوتًا أو رسمًا، ودرّب على تمييز النطق والموضع والنقط.","يكتب الحرف المقصود من زوج متقارب في تسجيل واضح جديد، ويضبط النقاط أو الرسم الذي يميّزه."],["حروف كلمة قصيرة","جزّئ الكلمة ثم صِل حروفها في مواضعها؛ انتبه للحروف غير المتصلة بما بعدها.","يكتب كلمة قصيرة جديدة من سماعها؛ يُسجّل هل الخطأ في اختيار الحرف أم وصله، إذا أتاح نظام الإدخال ذلك."],["التاء المربوطة في آخر الكلمة","قارن الوقف والوصل، وافصل ة عن ه وعن ت بحسب بنية الكلمة.","يكتب كلمات جديدة مناسبة للقاعدة ويميز نهاياتها؛ لا تستخدم رسمًا يحتمل أكثر من إجابة دون سياق."],["همزة أول الكلمة والألف اللينة","درّب القاعدتين كل واحدة مستقلّة: التعرّف إلى أول الكلمة، ومراجعة أصل الألف النهائية في أمثلة ملائمة.","يضبط رسم همزة البدء أو الألف اللينة في مفردة أو سياق جديد، ولا يُعمم إتقان إحداهما على الثانية."],["الهمزة المتوسطة والضاد والظاء","اعرض منزلة الحركة عند رسم الهمزة المتوسطة، وصنّف كلمات الضاد والظاء مع نطق وسياق.","يكتب أمثلة جديدة لكل فرع مطلوب، ويسجّل المراجع أيهما يحتاج مراجعة بدل درجة غامضة مشتركة."],["الهمزة المتطرفة","حدد حركة الحرف السابق، واختر كرسي الهمزة أو كتابتها على السطر.","يكتب الهمزة المتطرفة في كلمات جديدة مع ما يكفي لتمييز الحركة عند الحاجة."],["الأفعال المعتلة والأدوات المتصلة","قارن رسم الفعل قبل التصريف وبعده، وركّب أدوات متصلة في عبارات مألوفة.","يضبط صورة الفعل المعتل أو الأداة المتصلة في سياق جديد، ويُراجع كل فرع مقاس على حدة."],["واو الجماعة وألفها وأسماء الموصول","ميّز واو الجماعة من الواو الأصلية بالمعنى والتصريف، واربط الموصول بمرجعه.","يكتب صيغة فعل وجملة موصول في مثال جديد بتهجئة صحيحة، مع تسجيل القاعدة التي قام عليها الخطأ."]],"en_dict":[["الحروف الأساسية","درّب اسم الحرف وشكله، واستعمل تسجيلًا واضحًا لا يفرض معرفة مفردات إضافية.","يكتب الحرف الإنجليزي المسموع، دون تقييد حالة الحرف إلا إذا كانت هي الهدف المعلن."],["تمييز أسماء حروف متقاربة","درّب المقابلة السمعية لأسماء متقاربة مع مراجعة البطاقة المكتوبة بعد المحاولة.","يميّز الحرف المسموع في أزواج مدروسة؛ الصوت غير الواضح حالة إعادة لا خطأ مؤكد."],["كلمة قصيرة من ثلاثة أحرف","قسّم الكلمة إلى أصوات ثم ابنها بحروف مرتبة، مع تدريب على بداية ووسط ونهاية الكلمة.","يهجّي كلمة قصيرة جديدة متسقة مع النمط المدرّب دون قائمة اختيار ظاهرة."],["أنماط حروف متجاورة ومقاطع","اعزل الصوت المركب أو المجموعة الحرفية ثم أعِد بناء الكلمة في سياق.","يكتب كلمة جديدة بالنمط الهدف؛ سجّل هل الخطأ في المجموعة الحرفية أم في بقية الرسم."],["كلمات شائعة غير منتظمة","ميّز الجزء المنتظم من الرسم غير المتوقع، واستخدم الاسترجاع بعد إخفاء المثال.","يكتب كلمات شائعة جديدة ضمن المجموعة التي دُرّست من جملة أو تسجيل مستقل؛ لا تفترض قاعدة عامة من حفظ مثال واحد."],["الكلمات المركبة الشائعة","ركّب الكلمة من جزأين مفهومين ودرّب شكلها المكتوب في السياق.","يعيد تركيب كلمة مركبة مناسبة، ويقبل المراجع بدائل المسافة التي تنص عليها سياسة المدرسة أو البند."],["لاحقة الماضي ed","حوّل الفعل إلى الماضي في سياق واضح، وميّز اختلاف نطق اللاحقة عن استمرار رسمها.","يكتب فعلًا جديدًا في الماضي وفق القاعدة المطلوبة؛ لا تختبر فعلًا غير منتظم بوصفه مثالًا للاحقة."],["تغيّر الرسم مع ing","درّب الإضافة المباشرة وحذف e أو مضاعفة الحرف النهائي حين تنطبق القاعدة.","يكتب صيغة جديدة مستقلة ويُظهر فرع القاعدة المطلوب؛ لا يُعدّ نجاح فرع واحد إتقانًا لكل الفروع."],["المتشابهات صوتًا من السياق","قارن معنى الكلمات المتطابقة صوتًا عبر جمل مختلفة قبل كتابة الكلمة.","يختار الرسم المناسب كتابةً من سياق لا لبس فيه ويذكر قرينة المعنى عند المراجعة."]],"listen":[["تفصيل مسموع واحد","استمع إلى جملة قصيرة وحدّد اسمًا أو شيئًا أو مكانًا. أعِد سرد التفصيل بعد السماح بإعادة استماع تدريبية.","يستخرج تفصيلًا مذكورًا من مقطع جديد؛ لا تُعرض نسخة نصية تلقائيًا إذا كان الهدف فهم المسموع."],["تفصيلان مسموعان","دوّن أو اختر رمزين لعنصرين، مثل الفاعل والمكان، وراجع ارتباطهما.","يسترجع التفصيلين والعلاقة الصحيحة بينهما من تسجيل جديد؛ لا يكفي تطابق عنصر واحد."],["تسلسل مسموع","استخدم بطاقات قبل/بعد لترتيب تعليمات أو أحداث سمعتها.","يرتب عناصر الخطوات بحسب التسجيل لا بحسب ترتيب ظهور الخيارات."],["قيد مسموع","حدد كلمة القيد، مثل «فقط/ما عدا/قبل»، ثم طبّقها في موقف بسيط.","ينتقي الفعل أو الخيار المتوافق مع القيد في مقطع جديد ويتجنب فعلًا مناسبًا لولا القيد."],["استجابة عملية","حوّل الإرشاد المسموع إلى فعل قابل للتنفيذ؛ ميّز بين تذكر جملة وفهم ما تطلبه.","يمثل استجابة مناسبة للحالة الجديدة ويربطها بتوجيه مسموع محدد."],["غرض المتحدث","قارن نداءً وتنبيهًا وتفسيرًا بناءً على ما يقوله المتحدث لا نبرة الصوت وحدها.","يسمي الغرض ويقدّم مؤشرًا لفظيًا له من التسجيل الجديد."],["استنتاج أولوية","قارن المطلوب فورًا بما يمكن تأخيره، واستخرج الكلمات التي تدل على الأهمية.","يختار أول إجراء أو أهم معلومة ويذكر ما رجّحها في التسجيل."],["مقارنة روايتين مسموعتين","اسمع نسختين منفصلتين ورتّب المشترك والمختلف وفق محور واحد.","يقارن روايتين جديدتين ويسجل نقطة اتفاق وفارقًا يُغيّر الفهم أو الإجراء."],["اكتشاف قيد محذوف","قارن التعليمات الأصلية بملخّص مسموع يترك شرطًا مؤثرًا.","يسمّي ما سقط ويفسّر أثره؛ لا يُحسب اختلاف في الصياغة وحده حذفًا لقيد."]],"vocab":[["ضد مباشر","استخدم زوجًا معروفًا في مشهدين متقابلين، مثل مفتوح/مغلق أو open/closed.","يحدّد الضدّ المناسب لكلمة جديدة مألوفة ضمن سياق يمنع تعدّد المقابلات."],["استبدال بمرادف","اجعل الطالب يستبدل كلمة داخل الجملة ثم يختبر بقاء المعنى، لا التشابه الصوتي.","يختار أو يكتب بديلًا لا يغيّر المعنى المحوري أو وظيفة الكلمة في الجملة."],["فئة دلالية","كوّن مجموعات مثل أدوات/أمكنة أو tools/places واشرح معيار الانتماء.","يصنّف كلمات جديدة ويسمي علاقة التجميع؛ تُراجع الكلمات متعددة الفئات من سياق واضح."],["معنى في السياق","قارن للكلمة معنى شائعًا وآخر بحسب الجملة، واستخرج قرينة محدِّدة.","يعيّن المعنى الملائم ويشير إلى كلمة أو موقف دعمه، لا أول معنى معجمي يحفظه."],["تلازم لفظي","كوّن تعبيرات طبيعية في اللغة مثل «اتخذ قرارًا» و make a decision بدل الترجمة الحرفية.","يكمل تلازمًا في جملة جديدة دون قبول بديل مفهوم لكنه غير طبيعي، بعد مراجعة قائمة البدائل المقبولة."],["درجة المعنى","رتّب كلمات متقاربة على محور الشدة أو الكمية، مثل قلق/مذعور و worried/terrified.","يختار التعبير الملائم للشدة المطلوبة ويبيّن الفرق بين الدرجتين بدليل من السياق."],["صورة مجازية مبتكرة","فرّق بين القراءة الحرفية وما توحي به الصورة في سياق قصير جديد.","يفسر عبارة مجازية غير محفوظة ويذكر القرينة التي تجعل المعنى الحرفي غير مناسب."],["ملاءمة المقام اللغوي","قارن ما يصلح في رسالة رسمية وما يصلح في حوار ودي مع الحفاظ على المعنى.","يعيد اختيار التعبير وفق المخاطَب والموقف ويعلّل ملاءمته؛ لا يُحكم على لهجة الطالب خارج الهدف."],["تعبير اصطلاحي ثابت","اشرح أن معنى التركيب الإجمالي قد لا يساوي معاني الكلمات منفردة، وتدرّب في استعمالات مختلفة.","يفسّر اصطلاحًا معروفًا في سياق جديد أو يستخدمه ملائمًا، مع قبول بدائل التعبير عن معناه."]],"math_ops":[["العد والمقارنة والجمع والطرح حتى ٢٠","طابق العناصر واحدًا بواحد، ومثّل الزيادة والنقص بخط أو مكعبات.","يعد مجموعة جديدة، يقارن مجموعتين، أو يمثل عملية جمع/طرح دون خلط العدد مع رقم السؤال."],["القيمة المكانية والزوجي/الفردي والحدّ المفقود","كوّن عشرات وآحادًا، قارن تبادل ترتيب الرقمين، وابحث عن المفقود بعكس العملية.","يفكك عددًا، يبرّر زوجيته أو فرديته، ويجد حدًا ناقصًا ضمن نطاق المهمة؛ كل فرع دليل منفصل."],["إعادة التجميع والتقريب للعشرات والضرب في ١٠","حوّل العشرات والمئات بوسائل بصرية، ودرّب التقريب والمسافة لأقرب عشرة وتحريك القيمة المكانية.","يحل جمعًا أو طرحًا في نطاق البنك ويشرح إعادة التجميع، أو يبرر التقريب والضرب في ١٠ بمثال جديد."],["جداول الضرب والقسمة والكسور والتقريب للمئات","اربط الصفيف بعكس الضرب، واشرح الجزء من الكل والمسافة إلى المئتين المحيطتين.","يحل مثالًا لكل فرع معيّن مستخدمًا تمثيلًا أو تفسيرًا؛ لا يخلط عدد الأجزاء الكلي بعدد الملوّن."],["ضرب رقمين في رقم وباقي القسمة وتكافؤ الكسور والأعشار","قسّم العامل إلى عشرات وآحاد؛ ميّز الناتج والباقي؛ مثّل التكافؤ والأعشار بأشرطة.","يحسب ويبرر نتيجة في أعداد جديدة، ويتحقق أن الباقي أقل من المقسوم عليه، ويبيّن لماذا لا تتغير قيمة الكسر المكافئ."],["عمليات متعددة الأرقام والكسور المختلفة والجزء من مئة والأولوية","علّم نواتج جزئية وقسمة، وتوحيد المقام، ومحاذاة المنازل، وأولوية الضرب.","يحل فرعًا محددًا في مثال جديد، ويبيّن خطوة وسيطة تمنع جمع المقامات أو تقديم الجمع على الضرب في المثال المقاس."],["النسب والنِّسب المئوية والسوالب والضرب الكسري والعشري","استخدم جداول تناسب وخط أعداد وشبكة مئوية ونموذج جزء من مجموعة.","يبسّط نسبة، يفسر نسبة مئوية أو سالبًا أو جداءً كسريًا/عشريًا في مثال جديد بحسب الفرع."],["الأسس والتعويض والتناسب والضرب بالإشارات","فسّر مربعًا ومكعبًا، درّب التعويض مع الأقواس، واضبط الإشارة في حاصل الضرب.","يحل تعبيرًا بالأُس أو مسألة تعويض/تناسب جديدة ويظهر ترتيب تطبيق الإشارات والعمليات."],["المعادلة الخطية والجذر وقسمة الأعداد النسبية","مثّل المعادلة بميزان، اربط الجذر بالمربع، ومثّل تقسيم كسر على عدد صحيح.","يحل معادلة ويتحقق بالتعويض، أو يفسر جذرًا أو قسمة كسر في مثال جديد؛ لا تعمم بين الفروع."]],"math_word":[["جمع أو طرح بخطوة واحدة وقراءة تمثيل عددي","دوّن ما كان موجودًا وما تغيّر وما يُطلب، وافصل الرسم عن العدد المذكور لعنصر آخر.","يختار عملية أو يقرأ مجموعة مرسومة جديدة، ويذكر الكمية التي يجيب عنها."],["قيم الفئات والفرق والتقدير من أسفل","كوّن قيمة النقود من فئات، مثّل فرق الكميتين، وميّز «عشرة أقل» عن التقريب المعتاد.","يحل موقفًا جديدًا بوحدة صحيحة، ويشرح لماذا اختار الفرق أو تجميع الفئات أو العشرة الأدنى."],["المجموعات المتساوية ومحيط المربع والطول الناقص","حوّل الكلام إلى مجموعات أو رسم مسار أو أربع حواف متساوية.","يستخرج المجهول من موقف جديد ويبرّر الضرب أو الطرح أو استخدام الأضلاع؛ لا يخلط المحيط بالمساحة."],["التوزيع بالتساوي والمدة وعدد العناصر في صفوف","استخدم التمثيل بالتوزيع، وخطًا زمنيًا يعبر ساعة، ومصفوفة رفوف.","يكتب وقتًا أو عددًا بوحدته ويظهر خطوة تُميِّز التوزيع عن الضرب وعدّ الدقائق عبر الساعة."],["ميزانية على خطوتين ووحدات الكتلة والكسر من الكل","يمثّل المدفوع والمتبقي، يحوّل كغم إلى غرام، ويربط الجزء بعدد الأجزاء كلها.","يحل سيناريو جديدًا ويعطي وحدة مناسبة أو كسرًا يطابق تعريف الجزء والكل."],["جزء كسري من كمية وجمع القياسات ومساحة مستطيل","قسّم الكمية وفق المقام، اجمع كميات من وحدة واحدة، وابنِ مساحة على شبكة.","يختار التمثيل ويستخرج قيمة صحيحة بوحدة، ويفصل ضرب أبعاد المستطيل عن جمع حوافه."],["خصم ومتوسط ومعدل تناسب","افصل قيمة الخصم عن السعر النهائي، واشرح المتوسط توزيعًا متساويًا، ثم وسّع نسبة في موقف جديد.","يختار حسابًا مناسبًا للسؤال ويشرح ما تعنيه القيمة النهائية في سياقها."],["مسافة على مرحلتين ومقياس رسم ورصيد سالب","ارسم أجزاء الرحلة أو الخريطة، وحدد الأسعار المتتالية والرصيد النهائي.","يحل مسألة متعددة الخطوات مع تتبع الوحدات، ويبيّن ماذا تعني الإشارة السالبة لا مجرد ظهورها."],["معادلة سياقية وشكل مركب واحتمال","حوّل القصة إلى معادلة، وافصل الحواف الخارجية من المشتركة، وعدّ النواتج أو متمّمها.","يبرّر نموذجًا أو معادلة أو احتمالًا في سياق جديد، ويختبر معقولية الحل؛ لا يكفي رقم صحيح بلا وحدة في مسألة قياس."]]};
/* Compact observable rubric objectives; not score requirements. */
const ASSESSMENT_COMPACT_GOALS={"ar_read":["يستخرج المعلومة ويشير إلى عبارتها.","يربط الضمير أو الإشارة بمرجعها ويبرّر.","يرتّب الأحداث ويستشهد بقرينة زمنية.","يحدّد سبب الحدث ويشير إلى عبارته.","يستنتج دافعًا أو أثرًا ويدعمه بقرينة.","يلخّص الفكرة ويختار تفصيلًا داعمًا.","يشرح وظيفة المثال أو الفقرة في النص.","يقارن موقفين ويعلّل الاختيار بشرط.","يحدّد قيدًا في الدليل ويقترح دليلًا إضافيًا."],"en_read":["يحدّد المعلومة ويطابقها بعبارة في النص.","يعيّن المرجع ويشير إلى الجملة الداعمة.","يرتّب التعليمات ويذكر التفصيل الزمني.","يربط القرار بسبب ويشير إلى عبارته.","يتوقّع أثر تغيير شرط مستندًا إلى النص.","يلخّص أهم الأفكار دون زيادة غير مسندة.","يميّز دور المثال أو الخلفية ويبرّر.","يقارن اقتراحين ويشرح ميزة مرتبطة بشرط.","يميّز نتيجة مدعومة ويقترح اختبارًا إضافيًا."],"ar_dict":["يكتب الحرف المسموع من تسجيل جديد.","يكتب الحرف المقصود ويضبط شكله ونقطه.","يكتب كلمة جديدة ويضبط اتصال حروفها.","يميّز كتابة ة وه وت في كلمات جديدة.","يضبط همزة البدء أو الألف اللينة في مثال جديد.","يكتب مثالًا جديدًا للهمزة المتوسطة أو لض وظ.","يرسم الهمزة المتطرفة بحسب حركة ما قبلها.","يكتب الفعل المعتل أو الأداة المتصلة في سياق جديد.","يضبط ألف واو الجماعة أو رسم الموصول في جملة جديدة."],"en_dict":["يكتب الحرف الإنجليزي المسموع.","يكتب الحرف المقصود من زوج متقارب.","يهجّي كلمة ثلاثية جديدة دون خيارات.","يكتب كلمة جديدة بالنمط الصوتي المستهدف.","يهجّي كلمة شائعة غير منتظمة في جملة جديدة.","يكتب كلمة مركبة مألوفة في سياق جديد.","يكتب فعلًا منتظمًا جديدًا بلاحقة الماضي.","يكتب فعلًا جديدًا بلاحقة الاستمرار ويضبط الرسم.","يختار التهجئة المناسبة ويذكر قرينة المعنى."],"listen":["يستخرج تفصيلًا صريحًا من تسجيل جديد.","يذكر تفصيلين ويربط بينهما كما وردا.","يرتّب الخطوات كما سمعها في تسجيل جديد.","يختار إجراءً يطابق القيد المسموع.","يقترح استجابة ويربطها بتوجيه مسموع.","يحدّد غرض المتحدث ويذكر القرينة.","يختار أول إجراء ويذكر القرينة المسموعة.","يذكر اتفاقًا وفارقًا بين روايتين.","يحدّد الشرط المحذوف ويشرح أثره."],"vocab":["يختار ضد كلمة جديدة من سياق واضح.","يستبدل الكلمة دون تغيير المعنى.","يصنّف كلمات جديدة ويشرح رابطها.","يعيّن المعنى ويشير إلى قرينة السياق.","يكمل تعبيرًا طبيعيًا في جملة جديدة.","يختار درجة الشدة المناسبة ويبرّر.","يفسّر صورة جديدة بقرينة، لا بالحفظ.","يختار التعبير للمقام ويذكر السبب.","يفسّر التعبير من قرائن كافية دون اشتراط معرفته مسبقًا."],"math_ops":["يعدّ أو يقارن أو يمثّل جمعًا أو طرحًا جديدًا.","يعلّل قيمة رقم أو زوجية عدد أو حدًا ناقصًا.","يحل مثالًا ويشرح التجميع أو التقريب أو الضرب.","يحل مثالًا في الفرع المقاس ويُمثّل الحل.","يحسب ويبرّر فرعًا بعينة جديدة، مثل باقي القسمة.","يحل مثالًا جديدًا ويبيّن خطوة تمنع الخطأ الشائع.","يفسّر النسبة أو الإشارة أو حاصل الضرب في مثال جديد.","يحل مثالًا ويبيّن ترتيب العمليات والإشارات.","يتحقّق من المعادلة أو يفسّر الجذر أو قسمة كسر."],"math_word":["يختار العملية ويذكر الكمية التي وجدها.","يعطي الناتج بوحدته ويبرّر العملية المختارة.","يجد القيمة المجهولة ويبرّر الطريقة.","يحسب التوزيع أو المدة أو الصفوف ويذكر الوحدة.","يحل السيناريو ويعطي الوحدة أو يميّز الجزء من الكل.","يختار تمثيلًا ويجيب بالوحدة الصحيحة.","يحسب القيمة ويشرح معناها في الموقف.","يتتبّع الخطوات والوحدات ويفسّر معنى الناتج.","يبرّر النموذج ويختبر معقولية النتيجة."]};

/* Local pilot, specific to the typed mixed-operations task in grades 5–8. */
const RAZI_MINUTE_COMPOSITE=Object.freeze({minSubmitted:8, intensiveBelowCorrect:8, intensiveBelowPct:65, meetsCorrect:15, meetsPct:80, excellentCorrect:22, excellentPct:90});

;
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
const finalState={subject:'all',cls:'all',focus:null,supportGroup:null,notice:'',importReceipt:null,tab:'classes',rating:'all',query:''};
const FINAL_LOCAL_NOTE='الروبريك المحلي لمدرسة الرازي. التصنيف يوجّه الدعم ولا يغيّر نتيجة القياس أو يمثّل معيارًا وطنيًا أو دوليًا.';
const FINAL_AGGREGATE_NOTE='التقدير العام لتوجيه الدعم، وليس مستوى مقاسًا للمادة. يظهر عند قياس كل المهارات الأساسية، ويأخذ أدنى تقدير بينها مع أسماء المهارات التي حدّدته. سرعة الحساب منفصلة.';
function finalLocalRank(value,grade,edition){const b=FINAL_LOCAL_BANDS[grade];return edition!==13||!b||!whole(value,0,9)?null:value>=b[2]?3:value>=b[1]?2:value>b[0]?1:0;}
function finalExpected(grade){return FINAL_LOCAL_BANDS[grade]?.[1]??null;}
function finalWesternText(s){return String(s).replace(/[\u0660-\u0669\u06f0-\u06f9]/gu,n=>String(n.charCodeAt(0)&15));}
function finalRenderedText(node){if(node.parentElement?.closest('textarea,script,style'))return;const source=node.data;const west=finalWesternText(source),s=finalEnglish()?finalEnglishText(west):west;if(s!==source)node.data=s;}
function finalWesternize(root){finalEnglishAttrs(root);const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);while(walker.nextNode()){const n=walker.currentNode;if(n.nodeType===Node.TEXT_NODE)finalRenderedText(n);else finalEnglishAttrs(n);}}
function finalWatchWestern(){const root=document.body;if(!root||!document.querySelector('#app'))return;new MutationObserver(entries=>{for(const e of entries){if(e.type==='attributes')finalEnglishAttrs(e.target);else if(e.type==='characterData')finalRenderedText(e.target);else for(const n of e.addedNodes){if(n.nodeType===Node.ELEMENT_NODE)finalWesternize(n);else if(n.nodeType===Node.TEXT_NODE)finalRenderedText(n);}}}).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','placeholder']});}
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
const RAZI_PROGRESS_DB='razi_progress_checkpoint_v1',RAZI_PROGRESS_STORE='checkpoints';
function finalProgressDB(){return new Promise((resolve,reject)=>{
 let request,done=false;const timeout=setTimeout(()=>finish(Error('idb-timeout')),1800);
 function finish(err,value){if(done){value?.close();return;}done=true;clearTimeout(timeout);if(err)reject(err);else resolve(value);}
 try{request=indexedDB.open(RAZI_PROGRESS_DB,1);}catch(e){finish(e);return;}
 request.onupgradeneeded=()=>request.result.createObjectStore(RAZI_PROGRESS_STORE);
 request.onsuccess=()=>finish(null,request.result);request.onerror=()=>finish(request.error||Error('idb-open'));request.onblocked=()=>finish(Error('idb-blocked'));
});}
async function finalReadCheckpoint(key){const db=await finalProgressDB();try{return await new Promise((resolve,reject)=>{
 const t=db.transaction(RAZI_PROGRESS_STORE),r=t.objectStore(RAZI_PROGRESS_STORE).get(key);let v;r.onsuccess=()=>{v=r.result;};t.oncomplete=()=>resolve(v??null);t.onerror=t.onabort=()=>reject(t.error||Error('idb-read'));
});}finally{db.close();}}
async function finalWriteCheckpoint(key,base,previous,data){const db=await finalProgressDB();try{return await new Promise((resolve,reject)=>{
 const t=db.transaction(RAZI_PROGRESS_STORE,'readwrite'),s=t.objectStore(RAZI_PROGRESS_STORE),r=s.get(key);let reason=null;
 r.onsuccess=()=>{try{const actual=r.result??null;if((actual?.raw??null)!==previous||actual&&actual.base!==base||localStorage.getItem(key)!==base){reason=Error('progress-conflict');t.abort();return;}s.put({base,raw:data},key);}catch(e){reason=e;t.abort();}};
 t.oncomplete=resolve;t.onerror=t.onabort=()=>reject(reason||t.error||Error('idb-write'));
});}finally{db.close();}}
function finalQueueCheckpoint(key){
 if(progSavePending)return;
 const life=progLoadGeneration,base=progStorageRaw,prev=progCheckpointRaw;
 progSavePending=true;progWriteIssue='saving';finalShowProgressNotice();
 (async()=>{
  let expected=prev;
  try{
   for(;;){
    if(!session||life!==progLoadGeneration||progKey()!==key)return;
    const data=JSON.stringify(prog);await finalWriteCheckpoint(key,base,expected,data);
    if(!session||life!==progLoadGeneration||progKey()!==key)return;
    expected=progCheckpointRaw=progStoredJson=data;
    if(JSON.stringify(prog)===data)break;
   }
   progUnsaved=false;progWriteIssue=progStorageCause='';progSavePending=false;finalShowProgressNotice();
   const launch=progPendingLaunch;progPendingLaunch=null;
   if(launch&&screen==='home'&&launch.group===chosenSubject&&launch.life===life)startSkill(launch.id);
   else if(['subjectResult','subjectSummary'].includes(screen))render();
  }catch(e){if(life!==progLoadGeneration)return;progSavePending=false;progPendingLaunch=null;if(e.message==='progress-conflict'){progWriteIssue='conflict';finalShowProgressNotice();}else markProgIssue(e);}
 })();
}
async function finalLoadStudentProgress(resumeSpeed){
 const life=++progLoadGeneration,key=progKey();progSavePending=false;progPendingLaunch=null;
 let checkpoint=null,storageError=null;try{checkpoint=await finalReadCheckpoint(key);}catch(e){storageError=e;}
 if(!session||life!==progLoadGeneration||key!==progKey())return false;
 if(storageError){if(!prog||progStorageKey!==key)prog=freshProg();progSourceUnknown=true;markProgIssue(storageError);return true;}
 loadProg(resumeSpeed,checkpoint);return true;
}
function finalRetryProgress(){
 if(progSourceUnknown){
  // Do not write the empty placeholder produced by a failed initial read.
  finalLoadStudentProgress(screen==='test'&&testCtx?.skill?.id==='math_speed').then(ok=>{if(!ok)return;if(!progSourceUnknown&&!progInvalidStored&&!progWriteIssue){screen='home';testCtx=null;render();}else finalShowProgressNotice();});return false;
 }
 return saveProg();
}
function finalShowProgressNotice(){
 const root=document.querySelector('#app');if(!root)return;
 root.querySelector('#progress-save-notice')?.remove();if(!session||!progWriteIssue||!['home','test','subjectResult','subjectSummary'].includes(screen))return;
 const cause=progStorageCause==='quota'?'مساحة حفظ المتصفّح ممتلئة.':progStorageCause==='denied'?'المتصفّح لا يسمح بتخزين تقدّم الاختبار الآن.':'تعذّر الوصول إلى مساحة حفظ التقدّم في المتصفّح.';
 const copy={changed:'حُمّل آخر تقدّم محفوظ. لم يُسجَّل التعديل من هذه الشاشة. أغلق أي تبويب آخر للاختبار، ثم تابع من هنا.',io:cause+' اترك الصفحة مفتوحة، ولا تمسح بيانات الموقع. أعد المحاولة قبل المغادرة.',saving:'جارٍ حفظ التقدّم في مساحة التخزين البديلة. انتظر لحظة.',conflict:'توجد نسختان مختلفتان من التقدّم في هذا المتصفّح. لم نستبدل أيًا منهما. اترك التبويب مفتوحًا وراجع المعلّم.',unreadable:'تعذّرت قراءة التقدّم المحفوظ. لم يُستبدل السجلّ؛ راجع المعلّم قبل بدء محاولة جديدة.'};
 const node=el('div',{id:'progress-save-notice',cls:'feedback info',role:'alert'},el('p',{text:copy[progWriteIssue]}));
 if(progWriteIssue==='io')node.append(finalButton('إعادة محاولة الحفظ',()=>{if(finalRetryProgress())render();},'secondary'));
 const card=root.querySelector('.main-card');(card||root).prepend(node);
}
async function finalReloadStudentProgress(notice='',force=false){
 if(!session||!['home','test','subjectResult','subjectSummary'].includes(screen)||progSavePending||progWriteIssue==='conflict'||progWriteIssue==='io'&&!force)return;
 let latest;try{latest=localStorage.getItem(progKey());}catch(err){markProgIssue(err);return;}
 if(!force&&latest===progStorageRaw)return;
 const k=screen==='test'?testCtx?.skill:null;
 if(!await finalLoadStudentProgress(k?.id==='math_speed'))return;if(notice&&!progWriteIssue)progWriteIssue=notice;
 if(k){const st=skillState(k.id);if(st?.status==='active'||k.type==='speed'&&st?.status==='done'&&st.speedRound)testCtx={skill:k,st};else screen='home';}
 if(screen==='subjectResult'&&!finalAllReady()||screen==='subjectSummary'&&(!chosenSubject||!subjectReady(chosenSubject)))screen='home';
 render();
}
async function finalBoot(){
 finalWatchWestern();
 const page=document.body.dataset.page;screen='login';
 if(page==='report'){finalAttachTeacherSync();screen=finalTeacherOn()?'teacher':'teacherGate';render();return;}
 window.addEventListener('beforeunload',e=>{if(!session||!progUnsaved)return;e.preventDefault();e.returnValue='';});
 window.addEventListener('pageshow',e=>{if(e.persisted)finalReloadStudentProgress();});
 window.addEventListener('storage',e=>{if(session&&e.key===progKey()&&screen!=='test')finalReloadStudentProgress();});
 if(page==='test')try{const route=JSON.parse(sessionStorage.getItem('razi_v13_route')||'null');if(route?.page==='test'&&route.session&&(route.subject===null||Object.hasOwn(FINAL_SUBJECTS,route.subject))){
  const found=finalRoster().rows.get(finalRosterKey(route.session.cls,route.session.sid));
  if(found&&finalName(route.session.name)===found.normal){
   session={name:found.name,cls:found.cls,sid:found.sid};chosenSubject=route.subject;if(!await finalLoadStudentProgress(route.view==='test'&&route.extra==='math_speed'))return;screen='home';
   const sk=skillById(route.extra),st=sk&&skillState(sk.id);
   if(!progWriteIssue&&route.view==='test'&&sk&&sk.group===chosenSubject&&sk.type!=='aloud'&&(st?.status==='active'||sk.type==='speed'&&st?.status==='done')){testCtx={skill:sk,st};screen='test';}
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
 const btn=finalButton('تسليم نتيجة المادة',()=>{if(!subjectReady(g))return;screen='subjectSummary';render();},'secondary mt final-subject-summary');btn.disabled=!subjectReady(g);card.append(btn);
 if(btn.disabled)card.append(el('p',{cls:'note',text:'يتاح تسليم نتيجة هذه المادة بعد إنهاء مهاراتها.'}));
}
function finalDecorate(root){
 const card=root.querySelector('.main-card');if(!card)return;
 if(screen==='login'&&card.matches('.student-entry-card')&&card.querySelector('.student-welcome')){
  const pair=el('div',{cls:'razi-welcome-pair'}),art=el('aside',{cls:'razi-welcome-art','aria-hidden':'true'},el('img',{src:'assessment-welcome.svg',alt:'',width:'460',height:'375'}),el('p',{text:'القراءة · الاستماع · الحساب'}));
  card.before(pair);pair.append(card,art);return;
 }
 if(session&&['home','test','subjectResult','subjectSummary'].includes(screen))finalAddResume(card);
 const title=card.querySelector(':scope > h2, :scope > .test-head > h2');if(title){title.classList.add('razi-decor-heading');}
}
function finalDecode(line){
 const m=String(line).trim().match(/^razi-r-(ar|en|math)\s*\|\s*([^|\n]{1,150})\s*\|\s*([^|\n]{1,48})\s*\|\s*([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{2})$/u);if(!m)return null;
 const [,g,name,cls,body,check]=m,h='razi-r-'+g+' | '+finalName(name)+' | '+finalName(cls),keys=liveAssessmentSkills(g).filter(k=>k.type!=='speed');if(!gradeOf(finalName(cls))||checksum(h+'|'+body)!==check)return null;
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
function finalStudentScale(x,expected,en){
 if(x.type!=='level')return null;
 const measured=x.value,validExpected=whole(expected,1,MAX_LEVEL),gap=finalGap(x,expected);
 const observed=measured===0?(en?'Level 1 not reached':'لم يثبت المستوى الأول'):(en?'Measured level ':'المستوى المقاس ')+measured;
 const target=validExpected?(en?'Expected level ':'المستوى المتوقع ')+expected:'';
 const label=en?'Levels 1 to 9, starting from the right':'المستويات من 1 إلى 9، ويبدأ الترقيم من اليمين';
 const root=el('div',{cls:'student-table-scale'}),line=el('div',{cls:'student-level-line',dir:'rtl',role:'img','aria-label':[label,observed,target].filter(Boolean).join(en?'. ':'؛ ')});
 for(let i=1;i<=MAX_LEVEL;i++){const flags=(measured===i?' is-observed':'')+(validExpected&&expected===i?' is-expected':'');line.append(el('span',{cls:'student-level-step'+flags,'aria-hidden':'true',text:String(i)}));}
 const legend=el('div',{cls:'student-level-legend'},el('span',{cls:'student-legend-observed',text:observed}),validExpected?el('span',{cls:'student-legend-expected',text:target}):null);
 root.append(line,legend);
 if(gap){const n=Math.abs(gap.diff);const text=en?(gap.diff>0?n+' level'+(n===1?'':'s')+' below expected':gap.diff<0?n+' level'+(n===1?'':'s')+' above expected':'At the expected level'):(gap.diff>0?'المقاس أقلّ من المتوقّع، الفارق: '+n:gap.diff<0?'المقاس أعلى من المتوقّع، الفارق: '+n:'المقاس يساوي المستوى المتوقّع');root.append(el('p',{cls:'student-level-gap',text}));}return root;
}
function finalStudentSummaryContent(groups){
 const r=resultPayload(),sections=[],expected=finalExpected(gradeOf(session.cls));
 for(const g of groups){
  const en=g==='en',name=en?'English':FINAL_SUBJECTS[g],title='student-summary-'+g,body=el('tbody'),overall=finalSubjectOverall({cls:session.cls},{status:'current',snapshot:r},g);
  const keys=liveAssessmentSkills(g);
  for(const k of keys){
   const id='student-summary-skill-'+k.id,x=finalMeasurement({status:'current',snapshot:r},k,session.cls),text=en?finalEnglishText(finalMeasurementText(x)):finalMeasurementText(x),skill=en?finalEnglishText(FINAL_SKILL_NAMES[k.id]):FINAL_SKILL_NAMES[k.id];
   const rank=el('span',{cls:'student-result-badge'+(x.type==='level'?' assessment-rank-'+x.rank:''),text});
   const evidence=x.type==='level'?(x.value===0?(en?'Not reached':'لم يثبت الأول'):String(x.value)):(x.type==='timed'?x.best+' / '+x.seconds+(en?' s':' ث'):'—');
   body.append(el('tr',{cls:'student-result-main-row'+(x.type==='level'||k.type==='speed'?' has-scale':'')},el('th',{scope:'row',id,text:skill}),el('td',{cls:'student-evidence-cell',text:evidence}),el('td',{},rank)));
   const scale=finalStudentScale(x,expected,en);
   if(scale)body.append(el('tr',{cls:'student-result-scale-row'},el('td',{colspan:'3',headers:id},scale)));
   if(k.type==='speed'){
    const rows=minuteRounds(r.m?.[k.id]),detail=el('td',{colspan:'3',headers:id},el('p',{cls:'note',text:finalTimedWords(x)}));
    if(rows.length&&['timed','provisional'].includes(x.type))detail.append(finalTimedAttempts(rows));
    body.append(el('tr',{cls:'student-result-scale-row student-result-speed'},detail));
   }
  }
  const table=el('table',{cls:'student-results-table','aria-labelledby':title},el('thead',{},el('tr',{},el('th',{scope:'col',text:en?'Skill':'المهارة'}),el('th',{scope:'col',text:en?'Level':'المستوى'}),el('th',{scope:'col',text:en?'Rating':'التقدير'}))),body);
  const coverage=en?overall.measured+' of '+overall.total+' core skills assessed':'المهارات الأساسية المقاسة: '+overall.measured+' من '+overall.total;
  sections.push(el('section',{cls:'final-student-subject',lang:en?'en':'ar',dir:en?'ltr':'rtl'},el('div',{cls:'student-report-heading'},el('h4',{id:title,text:name}),el('span',{cls:'note',text:coverage})),table));
 }
 const en=groups.length===1&&groups[0]==='en';
 return [...sections,el('p',{cls:'note',text:en?'Level differences are steps on this assessment scale, not percentages. Your teacher can review the detailed result.':'الفارق بخطوات على مستويات هذا الاختبار، وليس نسبةً من التعلم. يراجع المعلّم تفسير الدليل والتقرير التفصيلي.'})];
}
function finalStudentSubjectSummary(root){
 const g=chosenSubject;if(!session||!Object.hasOwn(FINAL_SUBJECTS,g)||!subjectReady(g)){screen=session?'home':'login';render();return;}
 const panel=el('main',{cls:'main-card subject-home final-subject-result'},el('h2',{text:'تسليم نتيجة '+FINAL_SUBJECTS[g]}),el('p',{},el('bdi',{dir:'auto',text:session.name}),' | ',el('span',{text:'الصف'}),' ',el('bdi',{dir:'ltr',text:session.cls})));root.append(panel);
 const out=el('div',{cls:'assessment-student-summary'});
 if(progInvalidStored||!saveProg())panel.append(el('p',{text:'يظهر كود النتيجة بعد التحقق من حفظ التقدّم.'}));
 else{
  const code=finalCompact(g),url=finalForm(g),field=el('textarea',{cls:'subject-result-code',readonly:'',rows:'3',wrap:'off',dir:'ltr','aria-label':'كود تسليم نتيجة المادة'}),copied=el('p',{cls:'note',role:'status'});
  const parts=code.split(' | ');field.value=[parts[0],'\u2067'+parts[1]+'\u2069','\u2066'+parts[2]+'\u2069',parts[3]].join(' | ');
  panel.append(el('p',{cls:'note',text:'هذا الكود لهذه المادة فقط. يمكنك بدلًا من ذلك إرسال كود موحّد بعد إنهاء المواد الثلاث.'}),field,finalButton('نسخ كود نتيجة المادة',async()=>{try{await navigator.clipboard.writeText(field.value);copied.textContent='نُسخ الكود.';}catch{field.focus();field.select();copied.textContent='الكود محدّد. انسخه من جهازك.';}}),copied);
  if(url)panel.append(el('a',{cls:'btn secondary subject-form-link',href:url,target:'_blank',rel:'noopener noreferrer',text:'فتح نموذج تسليم المادة'}));
  else panel.append(el('p',{cls:'note',text:'لا يوجد رابط نموذج لهذه المادة. سلّم الكود عبر القناة المدرسية التي يحدّدها المعلّم.'}));
  const pin=el('input',{id:'subject-summary-pin',type:'password',inputmode:'numeric',maxlength:'4',autocomplete:'off',dir:'ltr'}),status=el('p',{cls:'note',role:'status'}),form=el('form',{cls:'assessment-subject-unlock'},el('label',{for:'subject-summary-pin',text:'رمز الاطلاع على النتيجة'}),pin,el('button',{type:'submit',cls:'btn',text:'عرض ملخّص المادة'}),status);
  form.onsubmit=e=>{e.preventDefault();if(pin.value.trim()!==finalStudentPin()){status.textContent='رمز الاطلاع غير صحيح.';pin.value='';out.replaceChildren();return;}pin.value='';status.textContent='';out.replaceChildren(...finalStudentSummaryContent([g]));};
  panel.append(el('p',{cls:'note',text:'الكود يحتوي على بيانات تقييم مرمّزة، لا مشفّرة. شاركه فقط عبر القناة المدرسية المعتمدة.'}),form);
 }
 panel.append(out,finalButton('العودة إلى المادة',()=>{screen='home';render();},'ghost'));
}
function finalStudentResult(root){
 if(!finalAllReady()){screen=session?'home':'login';render();return;}
 const code=finalAllCode();
 if(!code){root.append(el('section',{cls:'main-card'},el('p',{text:'يظهر كود النتيجة بعد التحقق من حفظ التقدّم.'}),finalButton('العودة إلى المواد',()=>{chosenSubject=null;screen='home';render();},'ghost')));return;}
 const url=finalForm('all'),panel=el('main',{cls:'main-card subject-home final-student-result'},el('h2',{text:'النتائج العامة'}),el('p',{},el('bdi',{dir:'auto',text:session.name}),' | الصف ',el('bdi',{dir:'ltr',text:session.cls})));root.append(panel);
 const status=el('p',{cls:'note',role:'status'}),field=el('textarea',{cls:'subject-result-code',readonly:'',rows:'4',wrap:'off',dir:'ltr','aria-label':'كود تسليم نتائج المواد الثلاث'});field.value=code;
 const handoff=el('section',{cls:'student-overall-handoff'},el('h3',{text:'تسليم نتائج المواد الثلاث'}),el('p',{cls:'note',text:'انسخ كود النتيجة الموحّد كاملًا (أربعة أسطر) للتسليم مرة واحدة. هذا ليس رمز الاطلاع.'}),field,
  finalButton('نسخ كود النتيجة الموحّد',async()=>{try{await navigator.clipboard.writeText(code);status.textContent='نُسخ الكود.';}catch{field.focus();field.select();status.textContent='الكود محدّد. انسخه من جهازك.';}}),status);
 if(url)handoff.append(el('a',{cls:'btn secondary',href:url,target:'_blank',rel:'noopener noreferrer',text:'فتح رابط تسليم النتيجة'}));
 else handoff.append(el('p',{cls:'note',text:'لا يوجد رابط نموذج للتسليم الموحّد. شارك كود النتيجة فقط عبر القناة المدرسية المعتمدة.'}));
 const pin=el('input',{type:'password',inputmode:'numeric',maxlength:'4',autocomplete:'off',id:'student-result-pin',dir:'ltr'}),message=el('p',{cls:'note',role:'status'}),out=el('div',{cls:'assessment-student-summary',id:'student-overall-summary'});
 const form=el('form',{cls:'assessment-student-unlock'},el('label',{for:'student-result-pin',text:'رمز الاطلاع على النتائج'}),pin,el('button',{type:'submit',cls:'btn','aria-controls':'student-overall-summary',text:'عرض ملخّص المواد الثلاث'}),message);
 const viewingSession=session;
 form.onsubmit=e=>{
  e.preventDefault();out.replaceChildren();if(session!==viewingSession||!finalAllReady()||progInvalidStored||progWriteIssue||progUnsaved){message.textContent='يُتاح الملخّص بعد إكمال المواد الثلاث وحفظ التقدّم.';return;}
  if(finalWesternText(pin.value.trim())!==finalStudentPin()){message.textContent='رمز الاطلاع غير صحيح.';pin.value='';pin.focus();return;}
  pin.value='';message.textContent='';const heading=el('h3',{tabindex:'-1',text:'ملخّص نتائج المواد الثلاث'});out.append(heading,...finalStudentSummaryContent(FINAL_RESULT_GROUPS));heading.focus();
 };
 const view=el('section',{cls:'student-overall-view'},el('h3',{text:'الاطلاع على النتائج'}),el('p',{cls:'note',text:'أدخل رمز الاطلاع الذي أعطاك المعلّم. لا يلزم فتح نموذج التسليم لعرض الملخّص.'}),form,out);
 panel.append(view,handoff,finalButton('العودة إلى المواد',()=>{chosenSubject=null;screen='home';render();},'ghost'));
}
// Keep pre-10.4 teacher data in place; new results are an additive, transactional browser-local ledger.
const FINAL_TEACHER_DB='razi_teacher_results_v1',FINAL_TEACHER_LEDGER='results',FINAL_TEACHER_LEDGER_KEY='local-register';
let finalTeacherView=null,finalTeacherReadError=false,finalTeacherReadTask=null,finalTeacherBusy=false,finalTeacherRefreshAfter=false,finalTeacherChannel=null;
function finalTeacherBase(){
 const base=localStorage.getItem(FINAL_STORE),legacy=localStorage.getItem('razi_teacher');
 const rows=base===null?[]:JSON.parse(base),older=legacy===null?{}:JSON.parse(legacy);
 if(!Array.isArray(rows)||!rows.every(plainObj)||!plainObj(older))throw Error('teacher-legacy-read');
 return {base,legacy,rows,older:Object.values(older)};
}
function finalTeacherOpen(){return new Promise((resolve,reject)=>{
 let done=false,request;const timer=setTimeout(()=>finish(Error('teacher-open-timeout')),3200);
 function finish(err,db){if(done){db?.close();return;}done=true;clearTimeout(timer);if(err)reject(err);else resolve(db);}
 try{request=indexedDB.open(FINAL_TEACHER_DB,1);}catch(e){finish(e);return;}
 request.onupgradeneeded=()=>request.result.createObjectStore(FINAL_TEACHER_LEDGER);
 request.onblocked=()=>finish(Error('teacher-open-blocked'));
 request.onerror=()=>finish(request.error||Error('teacher-open'));
 request.onsuccess=()=>finish(null,request.result);
});}
async function finalTeacherTransaction(plan=null){
 const db=await finalTeacherOpen();
 try{return await new Promise((resolve,reject)=>{
  let tx;
  try{tx=plan?db.transaction(FINAL_TEACHER_LEDGER,'readwrite',{durability:'strict'}):db.transaction(FINAL_TEACHER_LEDGER,'readonly');}
  catch(e){if(!plan||e?.name!=='TypeError')throw e;tx=db.transaction(FINAL_TEACHER_LEDGER,'readwrite');}
  const store=tx.objectStore(FINAL_TEACHER_LEDGER),read=store.get(FINAL_TEACHER_LEDGER_KEY);
  let outcome,fail=null;
  read.onsuccess=()=>{
   try{
    if(!finalTeacherOn())throw Error('teacher-session');
    const prior=read.result===undefined?{rev:0,rows:[]}:read.result;
    if(!plainObj(prior)||!Number.isSafeInteger(prior.rev)||prior.rev<0||!Array.isArray(prior.rows)||!prior.rows.every(plainObj))throw Error('teacher-ledger-read');
    const base=finalTeacherBase(),existing=base.rows.concat(prior.rows),batch=plan?.(existing,base.older);
    const newer=batch?.added.length?{rev:prior.rev+1,rows:prior.rows.concat(batch.added)}:prior;
    outcome={view:{...base,rows:base.rows.concat(newer.rows),rev:newer.rev},batch};
    if(newer!==prior){try{store.put(newer,FINAL_TEACHER_LEDGER_KEY);}catch(e){fail={stage:'write',cause:e,batch};tx.abort();}}
   }catch(e){fail||={stage:'read',cause:e};tx.abort();}
  };
  tx.oncomplete=()=>resolve(outcome);
  tx.onabort=()=>reject(fail||{stage:outcome?.batch?.added.length?'write':'read',cause:tx.error,batch:outcome?.batch});
 });}finally{db.close();}
}
function finalCurrentDb(){return finalTeacherView?.rows||[];}
function finalTeacherPaint(){
 if(!finalTeacherOn()||!['teacher','report'].includes(screen))return;
 const old=document.querySelector('#assessment-paste'),draft=old?.value,selected=old&&document.activeElement===old,start=old?.selectionStart,end=old?.selectionEnd;
 render();const box=document.querySelector('#assessment-paste');
 if(box&&draft){box.value=draft;if(selected){box.focus({preventScroll:true});box.setSelectionRange(start,end);}}
}
function finalSyncTeacher(){
 if(!finalTeacherOn()||!['teacher','report'].includes(screen))return;
 if(finalTeacherBusy||finalTeacherReadTask){finalTeacherRefreshAfter=true;return;}
 finalTeacherReadTask=(async()=>{
  const prev=finalTeacherView,hadError=finalTeacherReadError;
  try{
   const {view}=await finalTeacherTransaction();if(!finalTeacherOn())return;if(finalTeacherBusy){finalTeacherRefreshAfter=true;return;}
   finalTeacherView=view;finalTeacherReadError=false;
   if(!prev||prev.rev!==view.rev||prev.base!==view.base||prev.legacy!==view.legacy||hadError)finalTeacherPaint();
  }catch{if(finalTeacherBusy){finalTeacherRefreshAfter=true;}else if(finalTeacherOn()){finalTeacherReadError=true;if(!hadError)finalTeacherPaint();}}
  finally{finalTeacherReadTask=null;if(finalTeacherRefreshAfter&&!finalTeacherBusy){finalTeacherRefreshAfter=false;finalSyncTeacher();}}
 })();
}
function finalAttachTeacherSync(){
 if(typeof BroadcastChannel==='function')try{finalTeacherChannel=new BroadcastChannel(FINAL_TEACHER_DB);finalTeacherChannel.onmessage=()=>finalSyncTeacher();}catch{}
 window.addEventListener('focus',()=>finalSyncTeacher());
 window.addEventListener('pageshow',e=>{if(e.persisted)finalSyncTeacher();});
 window.addEventListener('storage',e=>{if([null,FINAL_STORE,'razi_teacher'].includes(e.key))finalSyncTeacher();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')finalSyncTeacher();});
}
async function finalImport(codes){
 if(!finalTeacherOn())return null;
 if(!codes.length){finalState.notice='لا توجد أكواد غير فارغة للاستيراد.';return null;}
 if(codes.length>2500){finalState.notice='قسّم دفعة الاستيراد إلى دفعات لا تتجاوز 2500 كود.';return null;}
 try{
  const {view,batch}=await finalTeacherTransaction((db,older)=>finalPlanImport(codes,db,older));
  if(!finalTeacherOn())return null;
  finalTeacherView=view;finalTeacherReadError=false;finalState.importReceipt=batch.receipt;
  if(batch.added.length)try{finalTeacherChannel?.postMessage('changed');}catch{}
  return {retain:batch.retain};
 }catch(e){
  if(!finalTeacherOn())return null;
  const receipt=e?.stage==='write'?e.batch?.receipt:null;
  if(receipt){
   finalState.importReceipt={...receipt,fresh:0,updated:0,notes:['تعذّر حفظ هذه الدفعة. لم تتغيّر النتائج السابقة. أبقِ الكود وأعد المحاولة بعد التأكد أن المتصفّح يسمح بالتخزين.',...receipt.notes]};
   return {retain:true};
  }
  finalTeacherReadError=true;
  finalState.notice='تعذّرت قراءة سجل النتائج المحفوظ. لم يُستبدَل السجل ولم تُضَف أي نتيجة.';
  return null;
 }
}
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
function finalEvidenceId(x){return JSON.stringify([x.key,x.g,x.r,x.s,x.m]);}
function finalBuildDataset(roster,rows=finalCurrentDb(),older=finalTeacherView?.older||[]){
 const byPerson=new Map();let stale=0;
 function add(raw){if(!raw||typeof raw!=='object')return;const marked=raw.g||raw.subjectGroup;
  const groups=marked?[marked]:Object.keys(FINAL_SUBJECTS);let n=0;for(const g of groups){const x=finalSnapshot(raw,g,roster);if(!x)continue;n++;
   let by=byPerson.get(x.key);if(!by){by={};byPerson.set(x.key,by);}let list=by[g];if(!list){list=new Map();by[g]=list;}list.set(finalSnapId(x),x);
  }if(!n)stale++;
 }
 for(const x of rows)add(x);
 for(const x of older)add(x);
 for(const [key,person] of byPerson){for(const g of Object.keys(person)){
  const list=[...person[g].values()],live=list.filter(x=>x.r===13),other=list.filter(x=>x.r!==13).length;
  if(!live.length){person[g]={status:'older',date:list.map(x=>x.d).sort().at(-1),olderCount:other};continue;}
  const newest=live.map(x=>x.d).sort().at(-1), recent=live.filter(x=>x.d===newest);
  const current=snapshot=>({status:'current',date:newest,snapshot,olderCount:other});
  if(recent.length===1){person[g]=current(recent[0]);continue;}
  const comparable=recent.map(s=>({s,grade:finalSubjectOverall({cls:s.c},current(s),g)})),allRated=comparable.every(x=>x.grade.type==='rated');
  const high=allRated?Math.max(...comparable.map(x=>x.grade.rank)):-1;
  const best=allRated?comparable.filter(x=>x.grade.rank===high):[];
  // Compare whole same-day results using the existing subject rating only. Never mix scores or discard evidence.
  person[g]=best.length===1?{...current(best[0].s),higherPicked:true,versions:recent.length}:{status:'conflict',date:newest,versions:recent.length,olderCount:other,reason:allRated?'tie':'incomparable'};
 }}
 return {byPerson,stale};
}
function finalPlanImport(codes,db,older){
 const roster=finalRoster(),priorStudents=finalBuildDataset(roster,db,older).byPerson,touched=new Set(),changes=[],seen=new Set(),evidence=new Map(),previews=[];
 function remember(item,t){const k=finalEvidenceId(item);seen.add(finalSnapId(item));if(!evidence.has(k))evidence.set(k,new Set());evidence.get(k).add(t);}
 for(const item of db)remember(item,item.transport||'legacy');
 for(const item of older){for(const g of Object.keys(FINAL_SUBJECTS)){const x=finalSnapshot(item,g,roster);if(x)remember(x,'legacy');}}
 let read=0,dupes=0,bad=0,unmatched=0,old=0,incomplete=0,progress=0;
 const rosterNames=new Map();for(const p of roster.rows.values()){
  const key=JSON.stringify([p.cls,p.normal]);rosterNames.set(key,(rosterNames.get(key)||0)+1);
 }
 for(const c of codes){
  if(c.startsWith('RAZI-RESUME1.')){progress++;continue;}
  if(c.startsWith('RAZI-S1-')||/\nRAZI-S1-/u.test(c)){
   const d=decodeSubjectCode(c);
   if(!d){if(c.startsWith('RAZI-S1-'))incomplete++;else bad++;continue;}
   if(rosterNames.get(JSON.stringify([finalName(d.cls),finalName(d.name)]))!==1){unmatched++;continue;}
   old++;read++;if(previews.length<20)previews.push(d);continue;
  }
  let records;const transport=c.startsWith('RAZI-C2-ALL')?'combined':c.startsWith('razi-r-')?'subject':'legacy';
  if(transport==='combined'){
   const rows=finalAllDecode(c);if(!rows){bad++;continue;}
   records=rows.map(raw=>finalSnapshot(raw,raw.subjectGroup,roster));if(records.some(x=>!x)){unmatched++;continue;}
  }else{
   const raw=transport==='subject'?finalDecode(c):/^RAZI[1234]-[A-Za-z0-9_-]{1,40000}$/u.test(c)?parseCode(c):null;if(!raw){bad++;continue;}
   const person=roster.rows.get(finalRosterKey(raw.c,raw.i));if(!person||person.normal!==finalName(raw.n)){unmatched++;continue;}
   records=(raw.subjectGroup?[raw.subjectGroup]:Object.keys(FINAL_SUBJECTS)).map(g=>finalSnapshot(raw,g,roster)).filter(Boolean);if(!records.length){bad++;continue;}
  }
  read++;
  for(const x of records){const id=finalSnapId(x),k=finalEvidenceId(x),prior=evidence.get(k)||new Set();if(seen.has(id)||transport==='combined'&&(prior.has('subject')||prior.has('legacy'))||transport==='subject'&&prior.has('combined')){dupes++;continue;}changes.push({...x,transport});seen.add(id);prior.add(transport);evidence.set(k,prior);touched.add(x.key);}
 }
 const count=[...touched].filter(x=>priorStudents.has(x)).length, skipped=bad+unmatched+incomplete+progress;
 const notes=[];
 if(dupes)notes.push('نتائج مواد مطابقة لم تُضَف مرة أخرى: '+dupes+'.');
 if(bad)notes.push('أكواد نتائج ناقصة أو غير صالحة: '+bad+'. انسخ كود النتيجة كاملًا.');
 if(unmatched)notes.push('أكواد لم تطابق قائمة المدرسة: '+unmatched+'.');
 if(progress)notes.push('أكواد تقدّم خاصة بالطالب، وليست أكواد نتائج: '+progress+'.');
 if(incomplete)notes.push('أكواد RAZI-S1 قديمة تحتاج إلى النص الكامل، من اسم المدرسة إلى آخر سطر: '+incomplete+'.');
 if(old)notes.push('أكواد RAZI-S1 قديمة للعرض المحلي فقط ولا تدخل في التقارير: '+old+'.'+(old>previews.length?' تُعرض أول '+previews.length+' نتيجة منها في هذه الدفعة.':''));
 return {added:changes,receipt:{fresh:touched.size-count,updated:count,read,notes,previews},retain:skipped>0};
}
function finalImportControls(panel){
 const imp=el('details',{cls:'assessment-import'},el('summary',{text:'استيراد أكواد النتائج أو ملف Excel'}));imp.open=true;
 const ta=el('textarea',{id:'assessment-paste',rows:'4',dir:'ltr',spellcheck:'false',autocapitalize:'off',autocomplete:'off',placeholder:'الصق هنا كود النتيجة أو عمود الأكواد أو جدول الردود'}),fl=el('input',{id:'assessment-excel',type:'file',accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const run=el('button',{cls:'btn',type:'submit',text:'استيراد الأكواد'}),upload=el('button',{cls:'btn secondary',type:'submit',text:'استيراد الملف'});
 const form=el('form',{cls:'assessment-import-option assessment-paste-option'},el('label',{for:'assessment-paste',text:'أكواد النتائج'}),el('p',{cls:'note',text:'الصق الكود كاملًا (الأسطر الأربعة للكود الموحّد). عند لصق الجدول، أبقِ عمود «'+FINAL_IMPORT_QUESTION+'» وصف العناوين.'}),ta,run);
 const xl=el('form',{cls:'assessment-import-option assessment-file-option'},el('label',{for:'assessment-excel',text:'ملف الردود (.xlsx)'}),fl,upload);
 const message=el('p',{cls:'note assessment-import-status',role:'status',text:finalState.notice});
 const rec=finalState.importReceipt, summary=rec?el('section',{cls:'assessment-import-receipt',tabindex:'-1','aria-label':'تقرير الاستيراد'},el('h3',{text:'تقرير الاستيراد'}),el('dl',{cls:'assessment-import-metrics'},...[['طلاب جدد',rec.fresh],['طلاب حُدّثت نتائجهم',rec.updated],['أكواد قُرئت',rec.read]].map(([label,n])=>el('div',{},el('dt',{text:label}),el('dd',{text:String(n)})))),...rec.notes.map(note=>el('p',{cls:'note',text:note}))):null;
 if(rec?.previews.length){const views=el('details',{cls:'assessment-import-legacy'},el('summary',{text:'عرض النتائج القديمة (للقراءة فقط)'}));views.open=true;
  for(const d of rec.previews)views.append(el('section',{},el('h4',{text:subjectTitles[d.id]+' | '+d.name+' | الصف '+d.cls}),el('ul',{},...d.out.map(x=>el('li',{text:x.label+': '+x.value})))));summary.append(views);
 }
 imp.append(form,xl,message);if(summary)imp.append(summary);panel.append(imp);
 function clear(){finalState.notice='';finalState.importReceipt=null;summary?.remove();message.textContent='';}
 function notice(s){finalState.notice=s;message.textContent=s;}
 function busy(on){finalTeacherBusy=on;upload.disabled=run.disabled=fl.disabled=on;ta.readOnly=on;
  if(!on&&finalTeacherRefreshAfter){finalTeacherRefreshAfter=false;finalSyncTeacher();}
 }
 async function finish(codes,draft='',preserveDraft=false){
  notice('جارٍ حفظ نتائج الدفعة في هذا المتصفّح…');
  const r=await finalImport(codes);if(!finalTeacherOn()||!['teacher','report'].includes(screen))return;
  if(!r){notice(finalState.notice);return;}finalState.notice='';render();
  const box=document.querySelector('#assessment-paste');if(box&&(r.retain||preserveDraft)&&draft)box.value=draft;
  document.querySelector('.assessment-import-receipt')?.focus({preventScroll:true});
 }
 form.onsubmit=async e=>{e.preventDefault();if(!finalTeacherOn()||finalTeacherBusy)return;clear();const draft=ta.value;
  if(!draft.trim()){notice('الصق كود النتيجة أولًا.');return;}
  busy(true);try{await finish(finalCodeFromText(draft),draft);}catch(err){if(ta.isConnected)notice(finalImportError(err));}finally{busy(false);}
 };
 xl.onsubmit=async e=>{e.preventDefault();if(!finalTeacherOn()||finalTeacherBusy)return;clear();const f=fl.files?.[0];
  if(!f){notice('اختر ملف Excel قبل الاستيراد.');return;}if(!/\.xlsx$/iu.test(f.name)){notice('الملف المطلوب بصيغة ‎.xlsx‎.');return;}if(f.size>FINAL_XLS_MAX_BYTES){notice(finalImportError(Error('size')));return;}
  busy(true);notice('تجري قراءة عمود الأكواد في هذا المتصفّح…');
  try{const codes=await finalCodesFromXlsx(await f.arrayBuffer());if(!finalTeacherOn()||!xl.isConnected)return;await finish(finalJoinTextCodes(codes),ta.value,true);}catch(err){if(xl.isConnected)notice(finalImportError(err));}
  finally{busy(false);}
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
function finalMinutePilotLabel(p){return p.type==='rated'?RAZI.classification[p.rank]:p.type==='interrupted'?'غير مقيّمة: قياس منقطع':p.type==='legacy'?'غير مقيّمة: لا يتوفر إجمالي الإجابات':p.type==='sparse'?'غير مقيّمة: عينة محدودة':'غير مقيّمة: لا يوجد قياس قابل للمقارنة';}
function finalMinutePilotBadge(p){
 const cls=p.type==='rated'?'assessment-rank-'+p.rank:'assessment-evidence-older';
 const box=el('div',{cls:'assessment-rating-box assessment-minute-pilot'},el('span',{cls:'assessment-rating '+cls,text:finalMinutePilotLabel(p)}));
 if(p.row)box.append(el('small',{text:finalTimedEvidence(p.row)}));
 return box;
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
 for(const group of groups){const s=by[group],b=el('section',{cls:'assessment-subject-profile'},el('h3',{text:FINAL_SUBJECTS[group]}));const planButton=finalButton(group==='en'?'English support plan | A4':'خطة دعم '+FINAL_SUBJECTS[group]+' | A4',()=>{finalState.supportGroup=group;render();},'secondary support-open-plan');if(group==='en'){planButton.lang='en';planButton.dir='ltr';}b.append(planButton);b.append(el('div',{cls:'assessment-subject-overall'},finalOverallBadge(finalSubjectOverall(p,s,group)),el('span',{cls:'note',text:'تقدير عام لتوجيه الدعم؛ لا يمثّل مستوى المادة.'})));if(s?.date)b.append(el('p',{cls:'note'},'آخر تاريخ مسجّل للمادة: ',el('bdi',{dir:'ltr',text:s.date})));
  if(finalChoiceNote(s))b.append(el('p',{cls:'assessment-note',text:finalChoiceNote(s)}));
  if(s?.olderCount)b.append(el('p',{cls:'note',text:'نتائج سابقة غير مقارنة: '+s.olderCount+'؛ لا تُستخدم لإظهار تقدّم أو تراجع.'}));
  const keys=liveAssessmentSkills(group),cols=['المهارة','الدليل','التقدير المحلي','الموضع والفجوة','نقطة العمل والهدف'];const t=el('table',{cls:'report assessment-grid'},el('thead',{},el('tr',{},...cols.map(x=>finalTCell('th',x,{scope:'col'}))))),body=el('tbody');
  for(const k of keys){const x=finalMeasurement(s,k,p.cls),name=finalSkillLabel(k);
   const value=x.type==='level'?(x.value?'المستوى '+x.value+' من 9':'المستوى 0 · لم يثبت الأول'):x.type==='timed'?finalMeasurementText(x):'لا يوجد مستوى مثبت';
   const visual=el('td',{'data-label':cols[3],cls:'assessment-skill-visual'},finalScale(x,finalExpected(g),k)),ratingCell=el('td',{'data-label':cols[2]});
   if(k.type==='speed'){
    ratingCell.append(finalMinutePilotBadge(finalMinutePilot(s,g)));
   }else ratingCell.textContent=finalMeasurementText(x);
   body.append(el('tr',{},finalTCell('th',name,{scope:'row'}),finalTCell('td',value,{'data-label':cols[1]}),ratingCell,visual,el('td',{'data-label':cols[4],cls:'assessment-objective-cell'},k.type==='speed'?el('span',{cls:'note',text:'مؤشر زمني مستقل؛ لا هدف مستوى.'}):finalSkillAction(k,x))));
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
const FINAL_EVIDENCE_LABELS={none:'لا نتيجة مسجّلة',older:'اختبار من نسخة سابقة',conflict:'تحتاج إلى مراجعة',incomplete:'مهارات غير مقاسة'};
function finalChoiceNote(s){return s?.higherPicked?'عُرضت النتيجة الأعلى تقديرًا كاملةً من بين نتائج اليوم نفسه. بقيت النتائج الأخرى محفوظة.':s?.reason==='tie'?'تساوت أعلى النتائج في التقدير، ولم تُعتمَد نتيجة تلقائيًا.':s?.reason==='incomparable'?'لم تُعتمَد نتيجة تلقائيًا؛ بعض نتائج اليوم نفسه غير مكتملة ولا تصلح للمقارنة.':'';}
function finalChoiceShort(s){return s?.higherPicked?'عُرضت النتيجة الأعلى تقديرًا':s?.reason==='tie'?'نتائج متساوية في التقدير':s?.reason==='incomparable'?'نتائج لا يمكن مقارنتها':'';}
function finalSubjectOverall(p,s,g){
 const ks=liveAssessmentSkills(g).filter(k=>k.type!=='speed'),scores=ks.map(k=>({k,x:finalMeasurement(s,k,p.cls)})),valid=scores.filter(x=>x.x.type==='level');
 if(!s||s.status==='older'||s.status==='conflict')return {type:s?.status||'none',total:ks.length,measured:0,choice:finalChoiceShort(s)};
 if(valid.length!==ks.length)return {type:'incomplete',total:ks.length,measured:valid.length,drivers:scores.filter(z=>z.x.type!=='level').map(z=>FINAL_SHORT_SKILLS[z.k.id])};
 const rank=Math.min(...valid.map(z=>z.x.rank));return {type:'rated',rank,total:ks.length,measured:valid.length,choice:finalChoiceShort(s),drivers:valid.filter(z=>z.x.rank===rank).map(z=>FINAL_SHORT_SKILLS[z.k.id])};
}
function finalOverallBadge(r,details=true){
 const caption=r.type==='rated'?RAZI.classification[r.rank]:FINAL_EVIDENCE_LABELS[r.type];
 const b=el('span',{cls:'assessment-rating '+(r.type==='rated'?'assessment-rank-'+r.rank:'assessment-evidence-'+r.type),text:caption});
 if(!details)return b;
 const a=el('div',{cls:'assessment-rating-box'},b);
 if(r.choice)a.append(el('small',{text:r.choice}));
 if(r.drivers?.length)a.append(el('small',{text:(r.type==='rated'?'يحدده: ':'لم تُقَس: ')+r.drivers.join('، ')}));
 if(r.type==='incomplete')a.append(el('small',{text:'مقاس: '+r.measured+' من '+r.total}));return a;
}
function finalRatingFits(r,filter){return filter==='all'||r.type==='rated'&&filter==='rank-'+r.rank;}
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
 for(const g of all){const s=by[g],r=finalSubjectOverall(p,s,g);body.append(el('tr',{cls:'assessment-a4-subject'},el('th',{colspan:'4'},el('div',{},el('strong',{text:FINAL_SUBJECTS[g]}),finalOverallBadge(r,false),el('small',{},'آخر تسجيل: ',el('bdi',{dir:'ltr',text:s?.date||'لا يوجد'}),' · '+r.measured+' من '+r.total+' مهارات مقاسة'+(r.choice?' · '+r.choice:''))))));
  for(const k of liveAssessmentSkills(g).filter(k=>k.type!=='speed')){
   const x=finalMeasurement(s,k,p.cls),name=FINAL_SHORT_SKILLS[k.id],goal=finalSkillObjective(k,x);
   if(x.type!=='level'&&s)needs.push(FINAL_SHORT_SUBJECTS[g]+' · '+name);
   body.append(el('tr',{},finalTCell('th',name,{scope:'row'}),el('td',{},x.type==='level'?finalOverallBadge({type:'rated',rank:x.rank},false):el('span',{text:finalMeasurementText(x)})),el('td',{},finalPrintGap(x,expected)),el('td',{},finalCompactObjective(k,x,goal))));
  }
 }table.append(body);root.append(table);
 const timedRows=by.math?.status==='current'&&['timed','provisional'].includes(timed.type)?minuteRounds(by.math.snapshot?.m.math_speed):[];
 const pilot=finalMinutePilot(by.math,gradeOf(p.cls)),shown=pilot.row||timedRows[0];
 const speedLine=el('div',{},el('strong',{text:'سرعة الحساب: '+finalMinutePilotLabel(pilot)}),...(shown?[' | '+finalTimedEvidence(shown)+(shown.seconds===90?' (وقت ممتد)':'')]:[]));
 root.append(el('section',{cls:'assessment-a4-speed'},speedLine));
 if(needs.length)root.append(el('p',{cls:'assessment-print-review',text:'مهارات تحتاج مراجعة الدليل: '+needs.length+'. استكملها قبل اتخاذ قرار.'}));
 root.append(el('footer',{cls:'assessment-a4-foot'},el('p',{text:'* فرق خطوات على السلّم: المتوقع للصف '+expected+'، والنقطة هي المقاس والمعيّن هو المتوقع. علامة + تعني فوق المتوقع. التقدير العام مبني على أدنى تقدير بين المهارات الأساسية عند اكتمالها، وليس مستوى مقاسًا للمادة.'}),el('p',{text:'هذا تقدير محلي يوجّه الدعم، لا معيار دولي ولا حكم نهائي. التقرير للاستخدام المدرسي.'})));return root;
}
/* English rendering of the existing next-level support targets, not a separate scoring rule. */
const FINAL_EN_PLAN={
 en_read:[
  ['Explicit information','Highlight question words and key names in a short text.','Find the detail and match it to a phrase in a new text.'],
  ['Word or pronoun reference','Link pronouns to the nouns they refer to; compare nearby choices.','Identify the referent and point to the sentence that supports it.'],
  ['Sequence and procedural detail','Use time markers to order events and separate days, duration and steps.','Order the instructions and identify a time detail in a new text.'],
  ['Stated cause and effect','Use because and so to pair causes with effects in nearby sentences.','Link a decision to its cause and point to the relevant words.'],
  ['Inference and predictions','Use clues in the text rather than relying on personal experience.','Predict what changes when a condition changes, citing the text.'],
  ['Summarising and main idea','Compare a heading for the whole passage with one for a single detail.','Summarise the main ideas without adding unsupported information.'],
  ['Role of structure and examples','Compare the role of examples, background and contrasts across paragraphs.','Explain whether a detail supplies an example or background and why.'],
  ['Comparing viewpoints and options','List each proposal’s goal, constraint, advantage and trade-off.','Compare proposals and explain an advantage tied to a stated condition.'],
  ['Evaluating evidence and conclusions','Discuss what a survey or test can and cannot establish.','Identify a supported conclusion and suggest a test that could strengthen it.']
 ],
 en_dict:[
  ['Basic letters','Practise matching letter names to written forms using clear audio.','Write the English letter heard.'],
  ['Similar letter names','Contrast pairs with similar names; reveal the written letter after the response.','Write the correct letter from a similar-sounding pair.'],
  ['Three-letter words','Segment beginning, middle and final sounds, then build the written word.','Spell a new three-letter word without answer choices.'],
  ['Letter groups and syllables','Isolate the target sound or letter group, then rebuild a word in context.','Spell a new word that uses the target sound-spelling pattern.'],
  ['Common irregular words','Compare regular and unexpected spellings, then hide the example before recall.','Spell a common irregular word in a new sentence.'],
  ['Common compound words','Combine two meaningful parts and practise writing the compound in context.','Write a familiar compound in a new context. Apply the school’s accepted spacing policy.'],
  ['Regular past tense with -ed','Change regular verbs to the past in context and compare how -ed sounds.','Write a new regular past-tense verb with -ed.'],
  ['Spelling changes with -ing','Practise adding -ing directly, dropping final e or doubling the final letter when needed.','Write a new -ing form using the relevant spelling change.'],
  ['Choosing spellings for homophones','Compare meanings of homophones in clear sentences before writing.','Choose the correct spelling and name the meaning clue.']
 ],
 en_listen:[
  ['One spoken detail','Practise finding a name, object or place in a short recording.','Identify one explicit detail in a new clip without a transcript.'],
  ['Two spoken details','Use two simple symbols for details such as the speaker and the place.','Recall both details and how the recording connects them.'],
  ['Spoken sequence','Use before-and-after cards to arrange spoken instructions or events.','Put the steps in the order heard in a new clip.'],
  ['Spoken restriction','Identify words such as only, except or before and apply the restriction.','Choose an action that follows the restriction heard.'],
  ['Practical response','Turn a spoken direction into a concrete action.','Suggest a response and link it to a spoken direction.'],
  ['Speaker’s purpose','Compare a request, warning and explanation by their wording, not just tone.','Identify the purpose and give a clue from the recording.'],
  ['Inferring priority','Compare what must happen now with what can wait.','Choose the first action and cite the words that establish priority.'],
  ['Comparing two accounts','Listen to two accounts separately and compare one feature.','Name one agreement and one difference between the accounts.'],
  ['Identifying an omitted condition','Compare original spoken instructions with a summary that leaves out a condition.','Identify the missing condition and explain its effect.']
 ],
 en_vocab:[
  ['Direct opposites','Contrast a familiar pair, such as open and closed, in two scenes.','Choose the opposite of a new word in a clear context.'],
  ['Synonym substitution','Replace a word within a sentence and check that the meaning stays the same.','Choose a replacement that preserves the meaning.'],
  ['Meaning categories','Sort words into groups such as tools and places and discuss why they fit.','Sort new words and explain the grouping.'],
  ['Meaning in context','Compare possible meanings and identify the clue that resolves them.','Choose the meaning and point to a clue in the sentence.'],
  ['Natural word combinations','Practise expressions such as make a decision rather than translating word for word.','Complete a natural expression in a new sentence.'],
  ['Shades of meaning','Order related words, such as worried and terrified, by intensity.','Choose a word with the appropriate intensity and explain why.'],
  ['Unfamiliar figurative language','Compare the literal reading with what a new image suggests in context.','Explain a new figurative expression using a clue from the text.'],
  ['Language for the situation','Compare formal and informal wording that conveys the same meaning.','Choose a suitable expression for the situation and explain the choice.'],
  ['Expression meaning from context','Compare possible meanings of a new expression and identify the supporting clue.','Interpret a new expression from clear clues without needing to know it in advance.']
 ]
};
const FINAL_EN_PLAN_RECHECK={
 en_read:['A new English text','Choose an answer and point to a clue in the text.'],
 en_dict:['A new dictation with clear audio','Write what was heard; apply the accepted-answer policy.'],
 en_listen:['An independent English audio clip','Answer questions on a clear recording without a transcript.'],
 en_vocab:['New English words in context','Choose a meaning from context without relying on familiarity with an expression.']
};
function finalSupportPreview(p,data,group){
 const en=group==='en',pick=(ar,eng)=>en?eng:ar,subject=pick(FINAL_SUBJECTS[group],'English'),snapshot=data.byPerson.get(p.key)?.[group],grade=gradeOf(p.cls);
 const panel=el('article',{cls:'support-print-sheet',dir:en?'ltr':'rtl',lang:en?'en':'ar'}),heading=pick('خطة الدعم المقترحة | '+subject,subject+' Support Plan');
 const sourceSchool=document.querySelector('.topbar .platform-school-logo'),sourceCharter=document.querySelector('.topbar .platform-charter-wordmark');
 function logo(source,alt){return el('img',{src:source?.getAttribute('src')||'',alt,loading:'eager',decoding:'sync'});}
 const header=el('header',{cls:'support-print-head'},logo(sourceSchool,pick('شعار مدرسة الرازي','Al-Razi School logo')),el('div',{},el('p',{text:pick('مدرسة الرازي للبنين | الحلقة الثانية','Al-Razi Boys School | Cycle 2')}),el('h1',{text:heading})),logo(sourceCharter,pick('الميثاق الوطني للتعليم','National Education Charter')));
 const meta=el('dl',{cls:'support-print-meta'},el('div',{},el('dt',{text:pick('اسم الطالب','Student')}),el('dd',{},el('bdi',{dir:'auto',text:p.name}))),el('div',{},el('dt',{text:pick('الصف والشعبة','Grade and class')}),el('dd',{},el('bdi',{dir:'ltr',text:p.cls}))),el('div',{},el('dt',{text:pick('تاريخ القياس','Assessment date')}),el('dd',{},el('bdi',{dir:'ltr',text:snapshot?.date||pick('لا يوجد','Not recorded')}))));
 panel.append(header,meta,el('p',{cls:'support-print-intro',text:pick('خطة للمعلّم. الهدف المقترح هو المستوى التالي للمهارة المقاسة دون المتوقع. تُؤكَّد الأهداف بعينة جديدة مستقلة، ولا يُعطى مستوى لدليل ناقص أو قديم أو متعارض.','Teacher use. The suggested target is the next level for a measured skill below expectation. Confirm it with an independent sample. No level is assigned to missing, older or conflicting evidence.')}));
 const body=el('tbody'),rows=liveAssessmentSkills(group).filter(k=>k.type!=='speed').map(k=>({k,x:finalMeasurement(snapshot,k,p.cls)}));
 for(const {k,x} of rows){
  const objective=finalSkillObjective(k,x),measured=x.type==='level',need=measured&&x.rank<2;
  const status=measured?(x.value?pick('المستوى '+x.value,'Level '+x.value):pick('لم يثبت المستوى الأول','Level 1 not reached')):pick(finalMeasurementText(x),finalEnglishText(finalMeasurementText(x)));
  const kind=need?pick('هدف مقترح: المستوى '+objective?.level,'Proposed target: Level '+objective?.level):measured?pick('لا هدف دعم إلزامي','No required support target'):pick('استكمال القياس دون تحديد مستوى','Gather evidence without assigning a level');
  const action=need&&objective?(en?FINAL_EN_PLAN[k.id][objective.level-1]:[objective.point,objective.action,objective.short]):null;
  const recheck=en?FINAL_EN_PLAN_RECHECK[k.id]:[FINAL_SAMPLE_POINTS[k.id],FINAL_SAMPLE_OBJECTIVES[k.id]];
  const next=el('td',{},el('strong',{text:kind}));
  if(action)next.append(el('p',{text:action[0]+' · '+action[1]}),el('p',{},el('b',{text:pick('التحقق: ','Check: ')}),action[2]));
  else if(!measured)next.append(el('p',{text:recheck[0]+pick('. ','. ')+recheck[1]}),el('p',{text:x.type==='older'?pick('استخدم عينة من الإصدار الحالي.','Use a sample from the current edition.'):x.type==='conflict'?pick('أعد القياس بعينة مستقلة قبل أي تقدير.','Reassess with an independent sample before grading.'):
   pick('استخدم عينة قصيرة تناسب مستوى البداية.','Use a short sample at an appropriate starting level.')}));
  const name=finalSkillLabel(k);
  body.append(el('tr',{},el('th',{scope:'row',text:pick(name,finalEnglishText(name))}),el('td',{},el('strong',{text:status}),measured?el('p',{text:pick(finalMeasurementText(x),finalEnglishText(finalMeasurementText(x)))}):null),next));
 }
 const table=el('table',{cls:'support-print-table','aria-label':heading},el('thead',{},el('tr',{},...[["المهارة","Skill"],["الدليل الحالي","Current evidence"],["خطوة العمل والتحقق","Action and evidence to check"]].map(([ar,eng])=>el('th',{scope:'col',text:pick(ar,eng)})))),body);
 panel.append(table);
 if(group==='math')panel.append(el('p',{cls:'support-print-foot',text:'سرعة الحساب مؤشر مستقل، ولا يُشتق منه هدف مستوى في هذه الخطة.'}));
 panel.append(el('p',{cls:'support-print-foot',text:pick('للاستخدام المدرسي. راجع ملاءمة الخطة قبل اعتمادها.','For school use. Review the proposed plan before adopting it.')}));
 const msg=el('p',{cls:'note',role:'status'}),print=finalButton(pick('طباعة خطة الدعم | A4','Print support plan | A4'),async()=>{
  if(!finalTeacherOn())return;print.disabled=true;try{
   const logos=[...panel.querySelectorAll('img')];await Promise.all(logos.map(img=>img.decode()));
   if(panel.isConnected&&finalTeacherOn())window.print();
  }catch{msg.textContent=pick('تعذّر تحميل أحد الشعارين. أعد فتح الخطة قبل الطباعة.','A logo could not load. Reopen the plan before printing.');}finally{print.disabled=false;}
 });
 return el('main',{cls:'main-card assessment-report support-plan-preview',dir:en?'ltr':'rtl',lang:en?'en':'ar'},el('div',{cls:'support-preview-actions'},finalButton(pick('العودة إلى تقرير الطالب','Back to student report'),()=>{finalState.supportGroup=null;render();},'secondary'),print,msg),panel);
}
function finalTeacherReport(root){
 if(!finalTeacherOn()){screen='teacherGate';render();return;}
 if(!finalTeacherView){
  const b=el('main',{cls:'main-card assessment-report'},el('h2',{text:'لوحة المعلّم | التقييم والتقارير'}));root.append(b);
  if(finalTeacherReadError){b.append(el('p',{role:'alert',text:'تعذّر فتح سجل النتائج المحفوظ. لم تتغيّر أي نتيجة. لا تمسح بيانات الموقع.'}),finalButton('إعادة محاولة قراءة النتائج',()=>{finalTeacherReadError=false;render();},'secondary'));}
  else{b.append(el('p',{role:'status',text:'جارٍ تحميل نتائج المعلّم المحفوظة…'}));if(!finalTeacherReadTask)finalSyncTeacher();}
  return;
 }
 const roster=finalRoster(),data=finalBuildDataset(roster),groups=finalGroups(),people=finalScopeStudents(roster);
 if(finalState.focus&&!people.some(x=>x.key===finalState.focus)){finalState.focus=null;finalState.supportGroup=null;}
 if(finalState.focus&&groups.includes(finalState.supportGroup)){root.append(finalSupportPreview(roster.rows.get(finalState.focus),data,finalState.supportGroup));return;}
 const scope=finalState.cls==='all'?'المدرسة حسب القائمة الحالية':'الشعبة '+finalWesternText(finalState.cls);
 const panel=el('main',{cls:'main-card assessment-report'+(finalState.focus?' assessment-individual-mode':'' )},el('h2',{text:'لوحة المعلّم | التقييم والتقارير'}));root.append(panel);
 const actions=el('div',{cls:'assessment-actions'},el('a',{href:'rubric.html',cls:'btn secondary',text:'الروبريك المختصر'}),finalState.focus||finalState.tab==='stats'?finalButton(finalState.focus?'طباعة التقرير الفردي | A4':'طباعة الإحصائيات',()=>window.print(),'secondary'):null,finalButton('خروج المعلّم',()=>{finalTeacherSet(false);finalTeacherView=null;finalTeacherReadError=false;Object.assign(finalState,{focus:null,supportGroup:null,cls:'all',subject:'all',tab:'classes',rating:'all',query:'',notice:'',importReceipt:null});screen='login';render();},'ghost'));panel.append(actions);
 if(finalTeacherReadError)panel.append(el('p',{cls:'note assessment-note',role:'alert',text:'تعذّر تحديث سجل النتائج الآن؛ المعروض هو آخر سجل أمكن قراءته.'}),finalButton('إعادة محاولة قراءة النتائج',()=>finalSyncTeacher(),'secondary'));
 if(!finalState.focus){const tabs=el('nav',{cls:'assessment-tabs','aria-label':'أقسام لوحة المعلّم'});for(const [id,label] of [['classes','الصفوف'],['stats','الإحصائيات']]){const b=finalButton(label,()=>{finalState.tab=id;render();},'assessment-tab');b.setAttribute('aria-pressed',String(finalState.tab===id));tabs.append(b);}panel.append(tabs);}
 const lenses=el('div',{cls:'assessment-lenses'+(!finalState.focus&&finalState.tab==='classes'?' assessment-class-lenses':'')},finalState.focus?null:finalSelect('assessment-scope','النطاق',[['all','كل الصفوف والشعب'],...classKeys().map(x=>[x,'الشعبة '+finalWesternText(x)])],finalState.cls,x=>{finalState.cls=x;finalState.focus=null;}),finalSelect('assessment-subject','المادة',[['all','كل المواد'],['ar','العربية فقط'],['en','الإنجليزية فقط'],['math','الرياضيات فقط']],finalState.subject,x=>{finalState.subject=x;}),!finalState.focus&&finalState.tab==='classes'?finalSelect('assessment-rating','التقديرات',[['all','كل التقديرات'],...RAZI.classification.map((x,i)=>['rank-'+i,x])],finalState.rating,x=>{finalState.rating=x;}):null);
 panel.append(lenses,el('p',{cls:'assessment-print-scope',text:scope+' | '+groups.map(g=>FINAL_SUBJECTS[g]).join('، ')}));
 if(finalState.focus){const p=roster.rows.get(finalState.focus);panel.append(finalButton('العودة إلى الصفوف',()=>{finalState.focus=null;finalState.tab='classes';render();},'ghost assessment-back-classes'));finalProfile(panel,p,data,groups);return;}
 panel.append(el('p',{cls:'note assessment-local-caption',text:FINAL_LOCAL_NOTE}));
 if(finalState.tab==='stats'){
  finalSummary(panel,people,data,groups,scope);if(finalState.cls==='all')finalSectionSummary(panel,people,data,groups);return;
 }
 finalImportControls(panel);
 if(roster.ambiguous||data.stale)panel.append(el('p',{cls:'note',text:'استُبعدت سجلات غير واضحة من الحساب. التباس في القائمة: '+roster.ambiguous+'؛ سجلات محلية لا تطابق قائمة قابلة للاستخدام: '+data.stale+'.'}));
 if(groups.length>1)panel.append(el('p',{cls:'note assessment-filter-rule',text:'عند اختيار كل المواد، يظهر الطالب إذا طابق التقدير المختار في مادة واحدة على الأقل. ولتصفية مادة بعينها، اخترها أولًا.'}));
 finalClasses(panel,people,data,groups);
}

const RAZI_RESUME_PREFIX='RAZI-RESUME1',RAZI_RESUME_LIMIT=1600000;
const RAZI_RESUME_FIELDS=new Set('lvl strikes streak achieved stoppedAt status used assessmentRule bankRelease confirm confirmUsed confirmedFloor errors9 firstCountedMiss log moveNote readPlacement recovery regular rounds rush seen speedMode speedPool speedSeen mathConfirm'.split(' '));
function finalResumeError(code){return Object.assign(Error(code),{resumeCode:code});}
async function finalResumeHash(text){if(!globalThis.crypto?.subtle)throw finalResumeError('origin');const hashed=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(hashed)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function finalResumeSkill(s){return Object.fromEntries(Object.entries(s).filter(([k])=>RAZI_RESUME_FIELDS.has(k)));}
function finalResumeSnapshot(){
 if(!session||!prog||progSourceUnknown||progInvalidStored)throw finalResumeError('unavailable');
 if(prog.skills.math_speed?.speedRound)throw finalResumeError('timed');
 const skills={},history={};for(const k of liveAssessmentSkills()){skills[k.id]=finalResumeSkill(prog.skills[k.id]);history[k.id]=previouslySeen(k).slice(-1000);}
 return {v:1,edition:13,school:'RAZI-C2',i:String(session.sid),c:String(session.cls),created:Date.now(),state:{skills,history}};
}
async function finalMakeResumeCode(){const doc=finalResumeSnapshot(),raw=JSON.stringify(doc);if(raw.length>RAZI_RESUME_LIMIT/2)throw finalResumeError('size');const data=b64urlEncode(raw);if(data.length>RAZI_RESUME_LIMIT)throw finalResumeError('size');return RAZI_RESUME_PREFIX+'.'+data+'.'+await finalResumeHash(RAZI_RESUME_PREFIX+'.'+data);}
function finalResumeTree(root){let n=0;function valid(v,d){if(++n>180000||d>18)return false;if(v===null||typeof v==='boolean')return true;if(typeof v==='string')return v.length<=10000;if(typeof v==='number')return Number.isFinite(v);if(Array.isArray(v))return v.length<=10000&&v.every(x=>valid(x,d+1));if(!plainObj(v))return false;return Object.entries(v).every(([k,x])=>k.length<=2000&&!['__proto__','prototype','constructor'].includes(k)&&valid(x,d+1));}return valid(root,0);}
async function finalReadResumeCode(code){
 const text=String(code).trim();if(text.length>RAZI_RESUME_LIMIT+100)throw finalResumeError('size');
 const m=text.match(/^RAZI-RESUME1\.([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/u);if(!m||await finalResumeHash(RAZI_RESUME_PREFIX+'.'+m[1])!==m[2])throw finalResumeError('damaged');
 let b;try{b=JSON.parse(b64urlDecode(m[1]));}catch{throw finalResumeError('damaged');}
 if(!finalResumeTree(b)||b?.v!==1||b.edition!==13||b.school!=='RAZI-C2'||!/^\d{1,24}$/u.test(b.i)||!gradeOf(b.c)||!Number.isSafeInteger(b.created)||!plainObj(b.state?.skills)||!plainObj(b.state?.history))throw finalResumeError('damaged');
 const keys=liveAssessmentSkills();if(Object.keys(b.state.skills).length!==keys.length||Object.keys(b.state.history).length!==keys.length)throw finalResumeError('damaged');
 for(const k of keys){const s=b.state.skills[k.id],hist=b.state.history[k.id];
  if(!plainObj(s)||Object.keys(s).some(x=>!RAZI_RESUME_FIELDS.has(x))||!['active','done','skipped'].includes(s.status)||!whole(s.lvl,1,MAX_LEVEL)||!whole(s.achieved,0,MAX_LEVEL)||s.log!==undefined&&(!Array.isArray(s.log)||s.log.some(x=>!plainObj(x)||typeof x.id!=='string'||typeof x.ok!=='boolean'))||s.seen!==undefined&&!plainObj(s.seen)||!Array.isArray(hist)||hist.length>1000||hist.some(x=>typeof x!=='string'||x.length>1000))throw finalResumeError('damaged');
  if(s.recovery&&!validateRecovery(s,k)||s.readPlacement&&(!plainObj(s.readPlacement)||s.readPlacement.v!==1))throw finalResumeError('damaged');
  if(k.type==='speed'&&(s.speedMode!=='minute'||s.speedPool!=='basic-v1'||s.rounds!==undefined&&(!Array.isArray(s.rounds)||s.rounds.length!==minuteRounds({mode:'minute',rounds:s.rounds}).length)))throw finalResumeError('damaged');
 }
 return b;
}
function finalResumeCompare(a,b){
 const logs=a.log||[],next=b.log||[],rounds=a.rounds||[],recovered=b.rounds||[];
 const prefix=(x,y)=>x.length<=y.length&&x.every((v,i)=>JSON.stringify(v)===JSON.stringify(y[i]));
 if(!prefix(logs,next)||!prefix(rounds,recovered)||a.achieved>b.achieved||confirmedPlacementLevel(a)>confirmedPlacementLevel(b)||a.status!=='active'&&(a.status!==b.status||a.achieved!==b.achieved)||a.bankRelease&&b.bankRelease&&a.bankRelease!==b.bankRelease&&(logs.length||a.achieved))throw finalResumeError('older');
 const advanced=next.length>logs.length||recovered.length>rounds.length||b.achieved>a.achieved||confirmedPlacementLevel(b)>confirmedPlacementLevel(a)||b.status!==a.status;
 if(!advanced&&(a.lvl>b.lvl||logs.length&&a.lvl!==b.lvl))throw finalResumeError('older');
 return advanced;
}
async function finalInstallResume(code){
 const owned=session,life=progLoadGeneration,snapshot=prog;
 const b=await finalReadResumeCode(code);
 if(!session||session!==owned||life!==progLoadGeneration||snapshot!==prog)throw finalResumeError('unavailable');
 if(b.i!==String(session.sid)||b.c!==String(session.cls))throw finalResumeError('identity');
 if(progInvalidStored||progSourceUnknown||progUnsaved||progSavePending||progWriteIssue==='conflict')throw finalResumeError('unavailable');
 if(prog.skills.math_speed?.speedRound)throw finalResumeError('timed');
 const candidate=JSON.parse(JSON.stringify(prog));let advanced=false;
 for(const k of liveAssessmentSkills()){
  const current=prog.skills[k.id],next=b.state.skills[k.id];
  if(finalResumeCompare(current,next)){
   candidate.skills[k.id]=next;advanced=true;
  }
 }
 if(!advanced)throw finalResumeError('same');
 candidate.portableHistory={};for(const k of liveAssessmentSkills())candidate.portableHistory[k.id]=[...new Set([...previouslySeen(k),...b.state.history[k.id]])].slice(-1000);
 // The old consolidated result stamp cannot label a different restored result.
 delete candidate.allResultStamp;
 const key=progKey(),base=progStorageRaw,checkpoint=progCheckpointRaw,data=JSON.stringify(candidate),liveCheckpoint=await finalReadCheckpoint(key);
 if(!session||session!==owned||life!==progLoadGeneration||snapshot!==prog||progSavePending||progUnsaved||prog.skills.math_speed?.speedRound||localStorage.getItem(key)!==base||(liveCheckpoint?.raw??null)!==checkpoint)throw finalResumeError('unavailable');
 if(checkpoint!==null){await finalWriteCheckpoint(key,base,checkpoint,data);}
 else{
  try{const stored=finalProgressWrite(key,data,base);if(localStorage.getItem(key)!==stored)throw finalResumeError('unavailable');}
  catch(err){if(err?.name!=='QuotaExceededError'&&err?.name!=='NS_ERROR_DOM_QUOTA_REACHED'&&err?.code!==22&&err?.code!==1014)throw err;await finalWriteCheckpoint(key,base,null,data);}
 }
 if(session!==owned||life!==progLoadGeneration)return;
 if(await finalLoadStudentProgress(false)){screen='home';chosenSubject=null;testCtx=null;render();const card=document.querySelector('#app .main-card');card?.prepend(el('p',{cls:'feedback ok',role:'status',text:'استُرجع التقدّم وحُفظ في هذا المتصفّح.'}));document.querySelector('.razi-resume-button')?.focus({preventScroll:true});}
}
const FINAL_RESUME_MESSAGES={damaged:'الكود غير صالح أو ناقص. ألصق كود التقدّم كاملًا، لا كود النتائج.',identity:'الكود لطالب أو صف مختلف. لم يتغيّر التقدّم.',older:'الكود أقدم من تقدّمك هنا أو يتعارض معه. لم يُستبدل أي سجل.',same:'لا يحتوي الكود على تقدّم أحدث من المحفوظ هنا.',timed:'أكمل جولة سرعة الحساب أولًا. لا تُنقل الجولات المؤقّتة الجارية بين الأجهزة.',unavailable:'التقدّم غير جاهز للاسترجاع الآن. احفظ المحاولة الحالية في هذا المتصفّح وأعد المحاولة.',origin:'افتح رابط الموقع الآمن لإنشاء كود التقدّم أو قراءته.',size:'حجم الكود أكبر من الحد المسموح.'};
function finalResumePanel(trigger){
 if(document.querySelector('.razi-resume-dialog'))return;
 const dialog=el('dialog',{cls:'razi-resume-dialog','aria-labelledby':'razi-resume-title'}),error=el('p',{cls:'note',role:'status'}),details=el('section',{cls:'razi-resume-export'}),restore=el('form',{cls:'razi-resume-import'});
 const field=el('textarea',{id:'razi-resume-code',dir:'ltr',rows:'3',readonly:'',spellcheck:'false','aria-label':'كود التقدّم للنسخ'}),incoming=el('textarea',{id:'razi-resume-paste',dir:'ltr',rows:'3',placeholder:'ألصق كود التقدّم كاملًا',spellcheck:'false',maxlength:String(RAZI_RESUME_LIMIT+100)});
 let busy=false,code='';const say=s=>{error.textContent=s;};const fail=e=>say(FINAL_RESUME_MESSAGES[e?.resumeCode]||'تعذّر حفظ البيانات في هذا المتصفّح أو قراءتها. لم نعتمد الاسترجاع.');
 const close=finalButton('إغلاق',()=>{if(!busy)dialog.close();},'ghost'),create=finalButton('إنشاء كود التقدّم',async()=>{if(busy)return;busy=true;say('');try{code=await finalMakeResumeCode();field.value=code;exported.hidden=false;say('الكود جاهز للنسخ أو التنزيل.');}catch(e){fail(e);}finally{busy=false;}},'secondary');
 const copy=finalButton('نسخ الكود',async()=>{try{await navigator.clipboard.writeText(code);say('نُسخ كود التقدّم.');}catch{field.focus();field.select();say('الكود محدّد. انسخه من جهازك.');}},'secondary');
 const file=finalButton('تنزيل TXT',()=>{const url=URL.createObjectURL(new Blob([code+'\n'],{type:'text/plain;charset=utf-8'})),a=el('a',{href:url,download:'Al-Razi-Progress.txt'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);},'secondary');
 const exported=el('div',{cls:'razi-resume-exported'},field,el('div',{cls:'razi-resume-actions'},copy,file));exported.hidden=true;
 details.append(el('h3',{text:'حفظ التقدّم'}),el('p',{cls:'note',text:'يشمل الأسئلة التي أجبت عنها ومستواك الحالي. قد يتغيّر السؤال غير المجاب عنه عند المتابعة.'}),create,exported);
 const commit=el('button',{type:'submit',cls:'btn',text:'استرجاع التقدّم'});
 restore.append(el('h3',{text:'استرجاع التقدّم'}),el('label',{for:'razi-resume-paste',text:'كود التقدّم للطالب نفسه'}),incoming,commit);
 restore.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;close.disabled=create.disabled=commit.disabled=true;say('يجري التحقق من الكود وحفظه…');try{await finalInstallResume(incoming.value);if(dialog.open){busy=false;dialog.close();}}catch(err){fail(err);}finally{busy=false;close.disabled=create.disabled=commit.disabled=false;}};
 dialog.append(el('div',{cls:'razi-resume-dialog-head'},el('h2',{id:'razi-resume-title',text:'متابعة لاحقًا'}),close),el('p',{cls:'razi-resume-private',text:'هذا الكود يحوي بيانات الطالب وإجاباته، وهو غير مشفّر. احفظه لنفسك؛ لا ترسله بدل كود النتائج. لا يُرفع شيء إلى الموقع.'}),details,restore,error);
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus();},{once:true});document.body.append(dialog);dialog.showModal();close.focus();
}
function finalAddResume(card){const b=finalButton('متابعة لاحقًا',()=>finalResumePanel(b),'secondary razi-resume-button');b.setAttribute('aria-haspopup','dialog');card.prepend(el('div',{cls:'razi-resume-rail'},b));}

const EN_STUDENT_UI=new Map(Object.entries({
 'اللغة الإنجليزية':'English','الفهم والاستيعاب بالإنجليزية':'Reading Comprehension','الاستماع بالإنجليزية':'Listening','الإملاء بالإنجليزية':'Dictation','المفردات بالإنجليزية':'Vocabulary','العودة إلى المواد':'Back to subjects','العودة إلى المادة':'Back to the subject','الصف':'Class','اكتمل القياس':'Completed','لم يبدأ':'Not started','تمّ التخطي':'Skipped','مبدئي • مراجعة المعلّم':'Provisional · Teacher review',
 'تسليم نتيجة المادة':'Submit subject result','تسليم نتيجة اللغة الإنجليزية':'Submit English result','يتاح تسليم نتيجة هذه المادة بعد إنهاء مهاراتها.':'Finish the English skills to submit your result.','النتائج العامة':'Overall results','هذا الكود لهذه المادة فقط. يمكنك بدلًا من ذلك إرسال كود موحّد بعد إنهاء المواد الثلاث.':'This code is for English only. You can instead submit one combined code after finishing all three subjects.','كود تسليم نتيجة المادة':'Subject result code','نسخ كود نتيجة المادة':'Copy subject result code','نُسخ الكود.':'Code copied.','الكود محدّد. انسخه من جهازك.':'The code is selected. Copy it from your device.','فتح نموذج تسليم المادة':'Open the English submission form','لا يوجد رابط نموذج لهذه المادة. سلّم الكود عبر القناة المدرسية التي يحدّدها المعلّم.':'No form is set up for English. Use the school-approved channel your teacher gives you.','الكود يحتوي على بيانات تقييم مرمّزة، لا مشفّرة. شاركه فقط عبر القناة المدرسية المعتمدة.':'This code contains encoded, unencrypted assessment data. Share it only through an approved school channel.','يظهر كود النتيجة بعد التحقق من حفظ التقدّم.':'Your result code is available once your progress has been saved.','رمز الاطلاع على النتيجة':'Result PIN','عرض ملخّص المادة':'View English summary','رمز الاطلاع غير صحيح.':'That PIN is incorrect.','الفارق بخطوات على مستويات هذا الاختبار، وليس نسبةً من التعلم. يراجع المعلّم تفسير الدليل والتقرير التفصيلي.':'The gap is measured in assessment levels, not as a percentage of learning. Your teacher reviews the detailed report.',
 'موضع الطالب على خط المستويات':'Your position on the assessment scale','خط المستويات من واحد إلى تسعة':'Assessment levels 1 to 9','سؤال الصعود':'Placement question','سؤال الفاصل':'Tie-break question','السؤال الفاصل':'Tie-break question','سؤال تحديد المستوى':'Placement question','سؤال قياس المستوى':'Assessment question','سؤال تثبيت':'Confirmation question','انتهى القياس.':'Assessment complete.','انتهى القياس. سلّم كود النتيجة إلى المعلّم.':'Assessment complete. Submit your result code to your teacher.','إجابة متسرعة؛ لم تُحتسب خطأ.':'That answer was too quick and was not counted as incorrect.','انتقل إلى السؤال التالي.':'Go to the next question.','فحص تأكيدي: سؤالان جديدان.':'Confirmation check: two new questions.','السؤال التالي':'Next question','انتقل للمستوى التالي':'Go to the next level','إنهاء المهارة':'Finish this skill','خروج من الاختبار (يُحفظ تقدمك)':'Exit assessment (progress is saved)','لا أستطيع إجراء هذا الاختبار — تخطَّ':'I cannot take this assessment. Skip','متأكد؟ اضغط مرة أخرى لتخطي الاختبار نهائيًا':'Press again to confirm skipping this assessment.','إجابة صحيحة، أحسنت!':'Correct. Well done!','إجابة صحيحة.':'Correct.','إجابة غير صحيحة.':'Incorrect.','صح ✓':'Correct ✓','خطأ ✗':'Incorrect ✗','بنك هذا الاختبار غير متاح. لم تُسجّل نتيجة. أعد تحميل الصفحة أو راجع المعلّم.':'The question bank is unavailable. No result was recorded. Reload the page or ask your teacher.','لم يُحمَّل بنك الفهم والاستيعاب أو لم تتوفر فقرة جديدة. لم تُحتسب إجابة. أعد تحميل الصفحة أو راجع المعلم.':'The reading bank or a new passage is unavailable. No answer was counted. Reload the page or ask your teacher.','تعذّر فتح السؤال المحفوظ. لم تُحتسب إجابة ولم تتغيّر نتيجتك. ارجع إلى المادة وحاول فتح المهارة مجدّدًا. إذا بقيت الرسالة، راجع المعلّم دون مسح بيانات المتصفّح.':'The saved question could not be opened. No answer was counted. Return to English and reopen the skill. If the message stays, ask your teacher without clearing browser data.','تعذّر تحميل بنك الأسئلة. أعد تحميل الصفحة؛ لم تُحتسب أي إجابة.':'The question bank did not load. Reload the page. No answer was counted.','تعذّر تحميل السؤال. لم تُحتسب إجابة.':'The question could not load. No answer was counted.',
 'اضغط للاستماع ثم أجب عن السؤال':'Play the recording, then answer the question.','🔊 جارٍ التشغيل':'🔊 Playing','🔊 جارٍ التحميل':'🔊 Loading','🔊 استمع':'🔊 Listen','التسجيل قيد التشغيل':'Recording is playing','جارٍ تحميل التسجيل':'Loading the recording','تشغيل التسجيل':'Play recording','اضغط للتسريع':'Press to speed up','اضغط لإيقاف التسريع':'Press to return to normal speed','تعذّر تشغيل الصوت. أعد المحاولة أو اطلب مساعدة المعلم.':'The audio could not play. Try again or ask your teacher.','الصوت غير مدعوم في هذا المتصفح.':'This browser does not support audio playback.','استمع واكتب الحرف.':'Listen and type the letter.','استمع واكتب ما سمعت.':'Listen and type what you heard.','حرف واحد':'One letter','اكتب هنا':'Type here','إعادة الاستماع':'Replay recording','التالي':'Next','لبدء الصوت، اضغط «إعادة الاستماع».':'Select Replay recording to start the audio.','تعذّر تشغيل التسجيل. اضغط «إعادة الاستماع» للمحاولة مرة أخرى.':'The recording could not play. Select Replay recording to try again.','جارٍ تشغيل التسجيل…':'Playing the recording…','الإجابة السابقة صحيحة.':'Your previous answer was correct.',
 'بحاجة إلى دعم مكثّف':'Needs intensive support','بحاجة إلى دعم':'Needs support','يلبّي المتوقع':'Meets expectations','أداء متميّز':'Exceeds expectations','دليل متعارض':'Conflicting evidence','إصدار سابق غير مقارن':'Older edition, not comparable','تمّ التخطي · لم تُقَس':'Skipped · Not assessed','محاولة غير مكتملة':'Incomplete attempt','لا توجد نتيجة مقاسة':'No assessed result','لا يمكن حساب فجوة مستوى من هذا الدليل.':'A level gap cannot be calculated from this evidence.','لا فجوة في المستوى عن المتوقع':'No gap from the expected level',
 'متابعة لاحقًا':'Continue later','إغلاق':'Close','هذا الكود يحوي بيانات الطالب وإجاباته، وهو غير مشفّر. احفظه لنفسك؛ لا ترسله بدل كود النتائج. لا يُرفع شيء إلى الموقع.':'This code includes your details and answers and is not encrypted. Keep it private, and do not submit it as a result code. Nothing is uploaded.','حفظ التقدّم':'Save progress','يشمل الأسئلة التي أجبت عنها ومستواك الحالي. قد يتغيّر السؤال غير المجاب عنه عند المتابعة.':'Your answers and current level are saved. An unanswered question may change when you resume.','إنشاء كود التقدّم':'Create progress code','الاسترجاع':'Restore','استرجاع التقدّم':'Restore progress','كود التقدّم للطالب نفسه':'Progress code for the same student','كود التقدّم للنسخ':'Progress code to copy','ألصق كود التقدّم كاملًا':'Paste the complete progress code','نسخ الكود':'Copy code','تنزيل TXT':'Download TXT','الكود جاهز للنسخ أو التنزيل.':'The code is ready to copy or download.','نُسخ كود التقدّم.':'Progress code copied.','يجري التحقق من الكود وحفظه…':'Checking and saving your progress…','استُرجع التقدّم وحُفظ في هذا المتصفّح.':'Your progress was restored and saved in this browser.','الكود غير صالح أو ناقص. ألصق كود التقدّم كاملًا، لا كود النتائج.':'Invalid or incomplete code. Paste the entire progress code, not a result code.','الكود لطالب أو صف مختلف. لم يتغيّر التقدّم.':'This code belongs to another student or class. Nothing was changed.','الكود أقدم من تقدّمك هنا أو يتعارض معه. لم يُستبدل أي سجل.':'This code is older or conflicts with saved progress. Nothing was replaced.','لا يحتوي الكود على تقدّم أحدث من المحفوظ هنا.':'This code does not contain newer progress.','أكمل جولة سرعة الحساب أولًا. لا تُنقل الجولات المؤقّتة الجارية بين الأجهزة.':'Finish the timed arithmetic round first. A running round cannot be transferred.','التقدّم غير جاهز للاسترجاع الآن. احفظ المحاولة الحالية في هذا المتصفّح وأعد المحاولة.':'Progress cannot be restored now. Save your current attempt in this browser and try again.','افتح رابط الموقع الآمن لإنشاء كود التقدّم أو قراءته.':'Use the secure site link to create or read a progress code.','حجم الكود أكبر من الحد المسموح.':'The code exceeds the size limit.','تعذّر حفظ البيانات في هذا المتصفّح أو قراءتها. لم نعتمد الاسترجاع.':'The browser could not save or read the data. The restore was not confirmed.',
 'إعادة محاولة الحفظ':'Retry save','جارٍ حفظ التقدّم في مساحة التخزين البديلة. انتظر لحظة.':'Saving progress to backup browser storage. Please wait.','توجد نسختان مختلفتان من التقدّم في هذا المتصفّح. لم نستبدل أيًا منهما. اترك التبويب مفتوحًا وراجع المعلّم.':'Two different copies of progress exist in this browser. Neither was replaced. Keep this tab open and ask your teacher.','تعذّرت قراءة التقدّم المحفوظ. لم يُستبدل السجلّ؛ راجع المعلّم قبل بدء محاولة جديدة.':'Saved progress could not be read. Nothing was replaced. Ask your teacher before restarting.','حُمّل آخر تقدّم محفوظ. لم يُسجَّل التعديل من هذه الشاشة. أغلق أي تبويب آخر للاختبار، ثم تابع من هنا.':'The last saved progress was loaded. The change from this tab was not saved. Close any other test tab, then continue here.'
}));
const EN_STUDENT_PATTERNS=[
 [/^مستوى السؤال الحالي: (\d+) من (\d+)$/u,(_,x,y)=>`Current question level: ${x} of ${y}`], [/^المستوى المثبّت: (\d+)$/u,(_,x)=>`Confirmed level: ${x}`], [/^جارٍ • المستوى (\d+)$/u,(_,x)=>`In progress · Level ${x}`], [/^سؤال تثبيت (\d+) من (\d+)$/u,(_,x,y)=>`Confirmation question ${x} of ${y}`], [/^↑ صعدت من المستوى (\d+) إلى المستوى (\d+)$/u,(_,x,y)=>`↑ Moved from level ${x} to ${y}`], [/^↓ نزلت من المستوى (\d+) إلى المستوى (\d+)$/u,(_,x,y)=>`↓ Moved from level ${x} to ${y}`],
 [/^تظهر النتائج العامة وكود واحد بعد انتهاء المواد الثلاث\. المواد المنتهية: (\d+) من 3\.$/u,(_,x)=>`Overall results and a combined code are available after all three subjects. Completed: ${x} of 3.`], [/^النتيجة مبدئية: يلزم استكمال القياس في (.+)\. لا يوجد كود موحّد بعد\.$/u,(_,x)=>`Provisional result: finish ${x.replaceAll('، ',' and ')}. The combined code is not available yet.`], [/^الإجابة السابقة غير صحيحة\. الصواب: «([^»]+)»$/u,(_,x)=>`Your previous answer was incorrect. Correct answer: “${x}”.`],
 [/^المقاس (\d+)$/u,(_,x)=>`Observed ${x}`], [/^المتوقع (\d+)$/u,(_,x)=>`Expected ${x}`], [/^الفجوة: (\d+) خطوات? على سلّم الروبريك$/u,(_,x)=>`Gap: ${x} level${x==='1'?'':'s'} on the rubric`], [/^فوق المستوى المتوقع \(الفارق: (\d+) خطوات?\)$/u,(_,x)=>`Above the expected level by ${x}`], [/^المقاس (\d+)، المتوقع (\d+)، (.+)$/u,(_,x,y,z)=>`Observed ${x}, expected ${y}. ${finalEnglishText(z)}`],
 [/^نتيجة مبدئية:.+لا تتوفر بنود جديدة هنا.+$/u,()=> 'Provisional result. No new questions are available at this level. Ask your teacher to review the result.'], [/^أكمل جولة سرعة الحساب أو تخطَّها لفتح النتائج العامة\.$/u,()=> 'Complete or skip the arithmetic speed round to open overall results.'], [/^(.+) اترك الصفحة مفتوحة، ولا تمسح بيانات الموقع\. أعد المحاولة قبل المغادرة\.$/u,(_,x)=>`${x.includes('ممتلئة')?'Browser storage is full.':x.includes('لا يسمح')?'This browser is blocking progress storage.':'Browser storage is unavailable.'} Keep this tab open and do not clear site data. Try saving again before leaving.`]
];
function finalEnglish(){return !!session&&chosenSubject==='en'&&['home','test','subjectSummary'].includes(screen);}
function finalEnglishText(raw){const s=raw.trim();if(!s||!/[\u0600-\u06ff]/u.test(s))return raw;let en=EN_STUDENT_UI.get(s);if(!en)for(const [p,r] of EN_STUDENT_PATTERNS){if(p.test(s)){en=s.replace(p,r);break;}}return en?raw.replace(s,en):raw;}
function finalApplyLocale(){
 const en=finalEnglish(),lang=en?'en':'ar';document.documentElement.lang=lang;document.documentElement.dir=en?'ltr':'rtl';
 const bar=document.querySelector('.topbar');if(!bar)return;
 const h=bar.querySelector('h1'),p=bar.querySelector('p');if(!h||!p)return;
 if(!h.dataset.original){h.dataset.original=h.textContent;p.dataset.original=p.textContent;}
 h.textContent=en?'Core Skills Assessment Platform':h.dataset.original;p.textContent=en?'From assessment to a clear support plan':p.dataset.original;
 for(const [sel,english] of [['.platform-school-logo','Al-Razi School logo'],['.platform-charter-wordmark','National Education Charter']]){const img=bar.querySelector(sel);if(img){img.dataset.originalAlt??=img.alt;img.alt=en?english:img.dataset.originalAlt;}}
}
function finalEnglishAttrs(el){if(!finalEnglish()||el.nodeType!==Node.ELEMENT_NODE)return;for(const attr of ['aria-label','placeholder','title']){const a=el.getAttribute(attr);if(a!==null){const v=finalEnglishText(a);if(v!==a)el.setAttribute(attr,v);}}}

