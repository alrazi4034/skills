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
function measure(st,row,mayConfirm,grade,type){
 initMeasure(st);st.log.push(row);
 function pass(){st.achieved=st.lvl;if(st.lvl===9){st.errors9=st.strikes;st.status='done';st.stoppedAt=null;}else{st.lvl++;st.regular=0;st.strikes=0;st.streak=0;}delete st.confirm;}
 function stop(){delete st.confirm;st.status='done';st.stoppedAt=st.lvl;}
 if(row.rushed){st.rush++;return;}
 if(st.confirm){st.confirm.n++;if(!row.ok)st.confirm.wrong++;if(st.confirm.n===RAZI.limits.confirm){st.strikes+=st.confirm.wrong;if(st.confirm.wrong)stop();else pass();}return;}
 st.regular++;if(row.ok)st.streak++;else {st.strikes++;st.streak=0;}
 if(st.streak>=2){pass();return;}
 if(st.strikes>=3||st.regular>=(type==='speed'?RAZI.limits.speed:RAZI.limits.regular)){
   if(!st.confirmUsed&&st.achieved<RAZI.expected[grade]&&mayConfirm&&type!=='speed'){st.confirmUsed=true;st.confirm={n:0,wrong:0};}else stop();
 }
}
function csvFile(name,rows){
 var text=rows.map(row=>row.map(value=>{var x=String(value??'');if(typeof value==='string'&&/^\s*[=+\-@\t\r]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
 var url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));var a=el('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
