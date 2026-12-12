/* ===== محرك الاختبار التكيفي ===== */
var testCtx=null;

function startSkill(skillId){
  var st=skillState(skillId);
  if(st.status!=='active')return;
  testCtx={skill:skillById(skillId),st:st};
  go('test','test',skillId);
}
function previouslySeen(skill){try{return JSON.parse(localStorage.getItem('razi_seen_v13_'+session.sid+'_'+skill.id)||'[]');}catch(e){return [];}}
function remaining(st,skill){var bank=bankFor(skill);return bank?bank[st.lvl-1].filter(x=>!st.seen[x.id]):null;}
function pickVariant(skill,st){
  var available=remaining(st,skill), prior=previouslySeen(skill),fresh=available.filter(x=>!prior.includes(x.id));
  var list=fresh.length?fresh:available;if(!list.length)return null;
  var item=list[rnd(list.length)];st.seen[item.id]=1;try{localStorage.setItem('razi_seen_v13_'+session.sid+'_'+skill.id,JSON.stringify(Array.from(new Set(prior.concat(item.id)))));}catch(e){}
  return {variant:item,id:item.id};
}
function skipSkill(){
  var st=testCtx.st;st.status='skipped';saveProg();screen='home';render();
}
function testHeader(card,skill,st){
  var head=el('div',{cls:'test-head'});
  head.appendChild(el('h2',{text:skill.name}));
  head.appendChild(el('span',{cls:'lvl-pill',text:'المستوى '+st.lvl+' من '+MAX_LEVEL}));
  card.appendChild(head);
  var mb=el('div',{cls:'pbar'});mb.appendChild(el('span'));mb.firstChild.style.width=Math.round(100*st.achieved/MAX_LEVEL)+'%';
  card.appendChild(mb);
  card.appendChild(el('p',{cls:'note level-status',text:levelStatus(st)}));
}
function levelStatus(st){return 'الصحيح المتتالي: '+(st.streak||0)+' من '+STREAK_TO_PASS+' | الأخطاء في هذا المستوى: '+st.strikes+' من '+STRIKES_MAX;}
function exitBtn(){
  var b=el('button',{cls:'btn ghost',text:'خروج من الاختبار (يُحفظ تقدمك)'});
  b.addEventListener('click',function(){saveProg();screen='home';render();});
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
  if(!testCtx.recorded){
    testCtx.recorded=true;
    var remainingItems=remaining(st,skill), canConfirm=remainingItems===null||remainingItems.length>=RAZI.limits.confirm;
    measure(st,{id:pending.id,lvl:prev,answer:answer??'',ok:passed,ms:ms,rate:testCtx.usedRate||null,rushed:!!rushed,phase:st.confirm?'تأكيدي':'أساسي',rule:pending.variant?.rule||null},canConfirm,gradeOf(session.cls),skill.type);
    if(remainingItems&&!remainingItems.length&&st.lvl===prev&&st.status!=='done'){delete st.confirm;st.status='done';st.stoppedAt=prev;}
    delete st.pending;saveProg();
  }
  var count=$('.level-status'),cleared=st.lvl!==prev||(st.status==='done'&&!st.stoppedAt);
  if(count)count.textContent=rushed?'إجابة متسرعة؛ لم تُحتسب خطأ.':cleared?'اجتزت المستوى '+prev+'.':st.status==='done'?'انتهى القياس عند المستوى '+prev+'.':st.confirm?'فحص تأكيدي: سؤالان جديدان.':levelStatus(st);
  var b=el('button',{cls:'btn big mt',text:st.status==='done'?'إنهاء المهارة':cleared?'انتقل للمستوى التالي':'السؤال التالي'});
  b.addEventListener('click',function(){if(st.status==='done')screen='home';render();},{once:true});return b;
}
function renderTest(root){
  var skill=testCtx.skill,st=initMeasure(testCtx.st),card=el('div',{cls:'main-card'});root.appendChild(card);
  testCtx.recorded=false;testCtx.usedRate=null;if(skill.type==='speed'){renderSpeed(card,st);return;}testHeader(card,skill,st);
  if(st.confirm)card.appendChild(feedbackBox(null,'فحص تأكيدي: السؤال '+(st.confirm.n+1)+' من '+RAZI.limits.confirm));
  var pending=st.pending;
  if(!pending&&['mathops','mathword'].includes(skill.type)){
    var gen,signature;for(var i=0;i<120;i++){gen=generateMath(skill.type,st.lvl);signature=gen.q+'|'+(gen.visual||'');if(!st.seen[signature])break;}
    st.seen[signature]=1;gen.id=(skill.type==='mathops'?'MA-OPS':skill.type==='mathword'?'MA-WORD':'MA-SPEED')+'-L'+st.lvl+'-'+Math.abs(hashCode(gen.family+'|'+signature)).toString(36);pending=st.pending=gen;saveProg();
  }else if(!pending){pending=st.pending=pickVariant(skill,st);saveProg();}
  if(!pending){st.status='done';st.stoppedAt=st.lvl;saveProg();screen='home';render();return;}
  testCtx.started=performance.now();
  if(skill.group==='math')renderMCQ(card,skill,pending.q,pending.mcq,pending.visual,pending.line);
  else {var v=pending.variant;if(skill.type==='read')renderRead(card,skill,v);else if(skill.type==='listen')renderListen(card,skill,v,v.audio);else if(skill.type==='dict')renderDict(card,skill,v,v.audio);else if(skill.type==='aloud')renderAloud(card,skill,v.text);else renderMCQ(card,skill,v.q,shuffleOpts(v));}
  card.appendChild(exitBtn());
}
function renderSpeed(card,st){
 var standard=60,level=RAZI.expected[gradeOf(session.cls)]||6;
 st.speedMode='minute';st.rounds=st.rounds||[];
 var heading=el('h2',{text:'سرعة الحساب'}), summary=el('div',{cls:'speed-summary','aria-live':'polite'}), body=el('div',{cls:'speed-body'}),back=el('button',{cls:'btn ghost mt',text:'رجوع إلى المهارات'});
 card.append(heading,el('p',{cls:'note',text:'أكمل محاولتين. النتيجة هي أعلى عدد من الإجابات الصحيحة. الإجابة الخاطئة لا تخصم من العدد.'}),summary,body,back);
 function home(){saveProg();screen='home';render();}
 back.onclick=home;
 function scoreText(){
  summary.replaceChildren();
  if(!st.rounds.length){summary.textContent=st.speedRound?'المحاولة الأولى جارية.':'لم تبدأ أي محاولة بعد.';return;}
  summary.append(el('b',{text:'نتائج المحاولات'}));st.rounds.forEach((x,i)=>summary.append(el('p',{text:'المحاولة '+(i+1)+': '+x.correct+' صحيحة في '+x.seconds+' ثانية'})));
 }
 function complete(){
  var r=st.speedRound;if(!r)return;
  st.rounds.push({correct:r.correct,seconds:r.seconds});delete st.speedRound;
  if(st.rounds.length===2){st.status='done';}
  saveProg();render();
 }
 function next(r){
  var gen;for(var i=0;i<80;i++){gen=generateSpeed(level);if(!r.seen.includes(gen.q))break;}
  r.seen.push(gen.q);r.question=gen;r.questionAt=Date.now();
 }
 scoreText();
 if(st.rounds.length>=2){var best=Math.max(...st.rounds.map(x=>x.correct));body.append(el('p',{cls:'speed-best',text:'أفضل نتيجة: '+best+' إجابة صحيحة في '+st.rounds[0].seconds+' ثانية'}));return;}
 var r=st.speedRound;if(!r){
  var seconds=st.rounds[0]?.seconds||(timeExtended(session.sid)?90:standard),start=el('button',{cls:'btn big mt speed-start',text:st.rounds.length?'ابدأ المحاولة الثانية':'ابدأ'});
  body.append(el('p',{text:'المحاولة '+(st.rounds.length+1)+' من 2 | '+seconds+' ثانية'+(seconds!==standard?' (وقت ممتد)':'')}),start);
  start.onclick=()=>{if(st.speedRound)return;st.speedRound={seconds:seconds,deadline:Date.now()+seconds*1000,correct:0,answered:0,seen:st.speedSeen||[]};st.speedSeen=st.speedRound.seen;next(st.speedRound);saveProg();render();};return;
 }
 if(Date.now()>=r.deadline){complete();return;}
 var meter=el('div',{cls:'speed-meter','aria-hidden':'true'},el('span')),time=el('div',{cls:'speed-time',role:'timer','aria-label':'الوقت المتبقي'}),q=el('p',{cls:'speed-question',dir:'ltr'}),form=el('form',{cls:'speed-form'}),inp=el('input',{inputmode:'numeric',type:'text',dir:'ltr',placeholder:'اكتب الناتج','aria-label':'الناتج',autocomplete:'off'}),submit=el('button',{type:'submit',cls:'btn',text:'إجابة'}),feedback=el('p',{cls:'note',role:'status'});
 form.append(inp,submit);body.append(el('p',{cls:'note',text:'المحاولة '+(st.rounds.length+1)+' من 2'}),time,meter,q,form,feedback);q.textContent=r.question.q;back.textContent='الرجوع إلى المهارات (الوقت يستمر)';
 var timer;
 function update(){var left=Math.max(0,r.deadline-Date.now()), sec=Math.ceil(left/1000);time.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');meter.firstChild.style.transform='scaleX('+(left/(1000*r.seconds))+')';if(left<=0){clearInterval(timer);complete();}}
 timer=setInterval(update,75);stopTestAudio=()=>clearInterval(timer);update();
 form.onsubmit=e=>{e.preventDefault();if(Date.now()>=r.deadline){update();return;}var v=inp.value.trim().replace(/[٠-٩۰-۹]/g,d=>'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10);if(!/^-?\d+$/.test(v)){feedback.textContent='أدخل رقمًا صحيحًا.';return;}
  var now=Date.now();if(now>=r.deadline){update();return;}var ok=Number(v)===r.question.answer;r.answered++;if(ok)r.correct++;
  st.log.push({id:'MA-SPEED-MIN-L'+level+'-'+Math.abs(hashCode(r.question.q)).toString(36),lvl:level,answer:v,ok:ok,ms:Math.max(0,now-r.questionAt),rate:null,rushed:false,phase:'محاولة '+(st.rounds.length+1),rule:null});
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
    expression.split(/(-?\d+\/\d+)/g).forEach(function(part){
      if(!part)return;
      var m=part.match(/^(-?\d+)\/(\d+)$/);
      if(!m){root.append(document.createTextNode(part));return;}
      root.appendChild(el('span',{cls:'math-frac',dir:'ltr',role:'math','aria-label':m[1]+' على '+m[2]},
        el('span',{'aria-hidden':'true',text:m[1]}),el('span',{'aria-hidden':'true',text:m[2]})));
    });
  }
  text=String(text);
  if(!/[\u0600-\u06ff]/.test(text)){pieces(node,text);return node;}
  text.split(/(-?\d+\/\d+(?:\s*[+×÷−=<>→-]\s*-?\d+(?:\/\d+)?)*)/g).forEach(function(part,i){
    if(!part)return;
    if(i%2){var math=el('bdi',{dir:'ltr'});pieces(math,part);node.appendChild(math);}
    else if(prompt)appendPromptText(node,part);else node.append(document.createTextNode(part));
  });return node;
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
  var formula=/^[0-9(]/.test(qText)&&qText.endsWith('= ?');
  var math=skill.group==='math',heading=el('div',{cls:'q-text'+((skill.lang==='en'||formula)?' en':'')});
  if(math)appendMathText(heading,qText,true);else appendPromptText(heading,qText);qb.appendChild(heading);
  if(visual)qb.appendChild(appendMathText(el('div',{cls:'task-visual',dir:'ltr'}),visual));
  if(line)qb.appendChild(renderNumberLine(line));
  if(pack.target)pack={options:pack.options,answer:pack.options.indexOf(pack.target)};
  var answered=false;
  pack.options.forEach(function(opt,i){
    var b=el('button',{cls:'opt'+(skill.lang==='en'?' en':''),dir:/^[-<>==0-9]/.test(opt)?'ltr':skill.lang==='en'?'ltr':'rtl'});
    if(math)appendMathText(b,opt);else b.textContent=opt;
    b.addEventListener('click',function(){
      if(answered)return;answered=true;
      var ok=(i===pack.answer);
      var btns=qb.querySelectorAll('.opt');
      btns[pack.answer].classList.add('correct');
      if(!ok)b.classList.add('wrong');
      qb.appendChild(feedbackBox(ok,ok?'إجابة صحيحة، أحسنت!':'إجابة غير صحيحة.'));
      qb.appendChild(continueBtn(ok,opt,true));
    });
    qb.appendChild(b);
  });
  card.appendChild(qb);
}

/* فهم المقروء: نص وسؤال واحد */
function renderRead(card,skill,variant){
  var p=el('div',{cls:'passage'+(skill.lang==='en'?' en':''),lang:skill.lang});
  if(variant.t)p.appendChild(el('div',{cls:'q-text',text:variant.t}));
  p.appendChild(el('div',{text:variant.display||variant.p}));
  card.appendChild(p);
  var item=variant.q[0];
  renderMCQ(card,skill,item.q,shuffleOpts(item));
}
function arabicAudioNotice(card,skill){
  if(skill.lang==='ar')card.appendChild(feedbackBox(null,'الصوت العربي مولّد آليًا، وقد لا ينطق بعض الكلمات نطقًا صحيحًا. إذا لم تتضح كلمة، أعد الاستماع وأخبر معلمك عند الحاجة.'));
}
function audioPlayer(card,text,skill,id){
  var box=el('div',{cls:'audio-controls'}), status=el('p',{cls:'note',role:'status'}), buttons=[];
  var active=null,rate=1;
  function setBusy(busy){buttons.forEach(function(b){b.disabled=busy;});}
  function begin(){
    if(active)return;
    testCtx.usedRate=rate;
    var player=null,timer=null,cancelled=false,switched=false;
    setBusy(true);status.textContent='';
    function stop(){clearTimeout(timer);if(player){player.onended=player.onerror=player.onplaying=null;player.pause();player.removeAttribute('src');player.load();player=null;}}
    function finish(ok){if(cancelled)return;stop();active=null;setBusy(false);if(!ok)status.textContent='تعذّر تشغيل الصوت. أعد المحاولة أو اطلب مساعدة المعلم.';}
    function fallback(){
      if(switched||cancelled)return;switched=true;stop();
      status.textContent='التسجيل غير متاح؛ تُستخدم قراءة المتصفح إن كانت مدعومة.';
      speak(text,skill.lang,rate).then(finish,function(){finish(false);});
    }
    active=function(){cancelled=true;stop();};
    if(!id||typeof Audio!=='function'){fallback();return;}
    try{
      player=new Audio('audio/'+id);player.preload='auto';player.playbackRate=rate;player.preservesPitch=true;
      player.onplaying=function(){clearTimeout(timer);};player.onended=function(){finish(true);};player.onerror=fallback;
      timer=setTimeout(fallback,4500);
      var started=player.play();if(started&&started.catch)started.catch(fallback);
    }catch(e){fallback();}
  }
  var b=el('button',{type:'button',cls:'btn',text:'🔊 استمع'});
  b.addEventListener('click',begin);buttons.push(b);box.appendChild(b);var speed=el('button',{type:'button',cls:'btn secondary',text:'السرعة ×1'});speed.addEventListener('click',function(){rate=rate===1?1.5:rate===1.5?2:1;speed.textContent='السرعة ×'+rate;});buttons.push(speed);box.appendChild(speed);
  if(typeof Audio!=='function'&&!ttsAvailable()){status.textContent='الصوت غير مدعوم في هذا المتصفح.';}
  stopTestAudio=function(){if(active){active();active=null;}};
  box.appendChild(status);return box;
}

/* الاستماع: نص مسموع + سؤال */
function renderListen(card,skill,variant,audioId){
  arabicAudioNotice(card,skill);
  var box=el('div',{cls:'step-card center'});
  box.appendChild(el('p',{cls:'q-text',text:'اضغط للاستماع ثم أجب عن السؤال'}));
  box.appendChild(audioPlayer(card,variant.say,skill,audioId));
  card.appendChild(box);
  renderMCQ(card,skill,variant.q,shuffleOpts(variant));
  if(!ttsAvailable())skipBlock(card);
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

/* الإملاء: استمع واكتب */
function renderDict(card,skill,variant,audioId){
  var isLetter=!!variant.letter,target=isLetter?variant.letter:variant.text,spoken=variant.say||target;
  arabicAudioNotice(card,skill);
  var box=el('div',{cls:'step-card center'});
  box.appendChild(el('p',{cls:'q-text',text:isLetter?'استمع إلى اسم الحرف، ثم اكتب الحرف وحده.':'استمع إلى ما تسمعه ثم اكتبه في المربع'}));
  box.appendChild(audioPlayer(card,spoken,skill,audioId));
  card.appendChild(box);
  var input=el('input',{type:'text',placeholder:'اكتب هنا ما سمعتَه',spellcheck:'false',autocorrect:'off',autocomplete:'off'});
  if(isLetter)input.placeholder='حرف واحد فقط';
  if(skill.lang==='en'){input.classList.add('en');input.dir='ltr';}
  card.appendChild(input);
  var checkBtn=el('button',{cls:'btn big mt',text:'تحقق'});
  function doCheck(){
    var val=input.value;if(!val.trim()||checkBtn.disabled)return;
    var ok=raziDict(val,skill.lang,testCtx.st.lvl)===raziDict(target,skill.lang,testCtx.st.lvl);
    checkBtn.disabled=true;input.disabled=true;
    card.appendChild(feedbackBox(ok,ok?'إملاء صحيح، ممتاز!':'غير صحيح. الصحيح: «'+target+'»'));
    card.appendChild(continueBtn(ok,val,false));
  }
  checkBtn.addEventListener('click',doCheck);
  input.addEventListener('keydown',function(e){if(e.key==='Enter')doCheck();});
  card.appendChild(checkBtn);
  skipBlock(card);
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
