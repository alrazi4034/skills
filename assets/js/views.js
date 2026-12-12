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
function renderResults(root){
  var card=el('div',{cls:'main-card'});
  card.appendChild(el('h2',{text:'النتيجة النهائية',cls:'center'}));
  card.appendChild(el('p',{cls:'center muted',text:session.name+' — الصف '+session.cls}));
  var op=overallProgress();
  var bar=el('div',{cls:'pbar done mt'});bar.appendChild(el('span'));bar.firstChild.style.width=op+'%';
  card.appendChild(bar);

  var code=makeCode();
  var s1=el('div',{cls:'step-card'});
  var h1=el('div');h1.appendChild(el('span',{cls:'step-num',text:'١'}));h1.appendChild(el('b',{text:'انسخ كود النتيجة'}));
  s1.appendChild(h1);
  var codeLines=code.split('\n'),details=codeLines.pop();
  var preview=el('div',{cls:'code-box mt'},el('div',{},'الاسم: ',el('bdi',{text:session.name})),el('div',{},'الصف: ',el('bdi',{dir:'ltr',text:session.cls})),el('div',{},'رقم الطالب: ',el('bdi',{dir:'ltr',text:session.sid})),el('div',{dir:'ltr',text:details}));
  s1.appendChild(preview);
  s1.appendChild(el('p',{cls:'note',text:'يتضمن الكود اسمك وصفك ورقمك. أرسله فقط عبر الاستبانة الخاصة التي يحددها المعلم.'}));
  var cp=el('button',{cls:'btn mt',text:'نسخ الكود'});
  cp.addEventListener('click',function(){copyText(code,cp);});
  s1.appendChild(cp);
  card.appendChild(s1);

  var s2=el('div',{cls:'step-card'});
  var h2=el('div');h2.appendChild(el('span',{cls:'step-num',text:'٢'}));h2.appendChild(el('b',{text:'ألصق الكود في الاستبانة'}));
  s2.appendChild(h2);
  var formsUrl=(window.PQ_CONFIG&&PQ_CONFIG.formsUrl)||'';
  if(/^https?:\/\//.test(formsUrl)){
    var a=el('a',{cls:'btn mt',href:formsUrl,target:'_blank',rel:'noopener',text:'فتح الاستبانة'});
    a.style.display='inline-block';a.style.textDecoration='none';
    s2.appendChild(a);
    s2.appendChild(el('p',{cls:'note',text:'افتح الاستبانة والصق الكود في مكان الإجابة ثم أرسل.'}));
  }else{
    s2.appendChild(el('p',{cls:'note',text:'لم يُضبط رابط الاستبانة بعد. أخبر المعلم أن يضيف رابط Microsoft Forms في ملف students.js.'}));
  }
  card.appendChild(s2);

  var s3=el('div',{cls:'step-card'});
  var h3=el('div');h3.appendChild(el('span',{cls:'step-num',text:'٣'}));h3.appendChild(el('b',{text:'عرض نتيجتك'}));
  s3.appendChild(h3);
  s3.appendChild(el('p',{cls:'note',text:'لعرض النتيجة أدخل الكود. إن لم يكن معك الكود، تواصل مع المعلم المسؤول.'}));
  s3.appendChild(el('label',{text:'الكود'}));
  var pin=el('input',{type:'password',maxlength:'4',placeholder:'••••'});
  pin.style.maxWidth='200px';pin.dir='ltr';
  s3.appendChild(pin);
  var vb=el('button',{cls:'btn mt',text:'عرض النتيجة'});
  var err=el('div');
  vb.addEventListener('click',function(){
    err.innerHTML='';
    if(pin.value.trim()===session.sid.slice(-4)){
      s3.appendChild(buildResultTable());
  var full=el('button',{cls:'btn secondary mt',text:'التقرير الفردي'});full.onclick=()=>{selectedReport=parseCode(code);screen='report';render();};
  var log=el('button',{cls:'btn secondary mt',text:'تنزيل سجل أسئلتي CSV'});log.onclick=()=>csvFile('alrazi-questions.csv',[['المهارة','المعرّف','المستوى','الإجابة','الصحة','الزمن مللي ثانية','سرعة الصوت','متسرع','المرحلة','القاعدة'],...SKILLS.flatMap(k=>(prog.skills[k.id].log||[]).map(x=>[k.name,x.id,x.lvl,x.answer,x.ok,x.ms,x.rate,x.rushed,x.phase,x.rule]))]);s3.append(full,log);

      vb.disabled=true;pin.disabled=true;
    }else{
      err.appendChild(feedbackBox(false,'الكود غير صحيح. تواصل مع المعلم المسؤول.'));
    }
  });
  s3.appendChild(vb);s3.appendChild(err);
  card.appendChild(s3);

  var back=el('button',{cls:'btn ghost mt',text:'رجوع'});
  back.addEventListener('click',function(){screen='home';render();});
  card.appendChild(back);
  root.appendChild(card);
}
function buildResultTable(){
  var values={};SKILLS.forEach(function(k){var st=prog.skills[k.id];values[k.id]=st.status==='skipped'?'s':k.type==='speed'?null:st.achieved;});
  var grade=gradeOf(session.cls);
  return el('div',{cls:'mt'},el('p',{cls:'note',text:gradeGuide(grade)}),skillBreakdown(values,grade,13,parseCode(makeCode()).m));
}
function gradeGuide(grade){return 'الصف '+grade+' | المكافئات والحدود إرشادية تجريبية، وليست معايير رسمية.';}
function minuteRounds(meta){if(meta?.mode!=='minute'||!Array.isArray(meta.rounds))return [];var rows=meta.rounds.slice(0,2).filter(x=>Number.isInteger(x?.correct)&&x.correct>=0&&[60,90].includes(x.seconds));return rows.length===2&&rows[0].seconds!==rows[1].seconds?[]:rows;}
function minuteScore(meta){var r=minuteRounds(meta);return r.length===2?Math.max(...r.map(x=>x.correct))+' إجابة صحيحة في '+r[0].seconds+' ثانية'+(r[0].seconds===90?' (وقت ممتد)':''):r.length?'محاولة واحدة؛ النتيجة غير مكتملة':'غير مقاسة';}
function classify(value,grade,id,edition,meta){if(id==='math_speed'&&meta?.mode==='minute')return {rank:null,txt:value==='s'?'مُتخطّاة':minuteScore(meta),clsName:'lvl-mid'};var rank=raziRank(value,grade,edition,meta?.e);return {rank,txt:rank!==null?RAZI.classification[rank]:value==='s'?'مُتخطّاة':Number.isInteger(value)?'نتيجة سابقة دون مقارنة':'غير مقاسة',clsName:rank===null?'lvl-mid':['lvl-weak','lvl-mid','lvl-good','lvl-advanced'][rank]};}
function attainment(rec){var score=SKILLS.map(k=>classify(rec.s[k.id],gradeOf(rec.c),k.id,rec.r,rec.m?.[k.id]).rank).filter(x=>x!==null);return {met:score.filter(x=>x>=2).length,total:score.length};}
function skillBreakdown(values,grade,edition,meta){var grid=el('div',{cls:'cards-report'});SKILLS.forEach(k=>{var v=values[k.id],m=meta?.[k.id],c=classify(v,grade,k.id,edition,m),eq=c.rank!==null?RAZI.levelGrades[v]:null,d=eq?grade-eq:null;var card=el('section',{cls:'skill-result'},el('b',{text:k.name}),el('div',{text:k.type==='speed'&&m?.mode==='minute'?(minuteRounds(m).map(r=>r.correct+' صحيحة').join(' | ')||'دون محاولات مسجّلة'):Number.isInteger(v)?'المستوى '+v+' من 9':'دون مستوى مقاس'}),el('small',{text:eq?'المكافئ: الصف '+eq+' | '+(d===0?'في مستواه':d>0?'متأخر '+d+' صفوف':'أعلى بـ'+(-d)+' صفوف'):c.rank!==null?'دون مكافئ صفّي':k.type==='speed'&&m?.mode==='minute'?'مقياس مستقل، بلا تصنيف صفّي':'دون مقارنة صفية'}),el('p',{cls:c.clsName,text:c.txt}));grid.append(card);});return grid;}
function teacherStore(){
  try{return JSON.parse(localStorage.getItem('razi_teacher')||'{}');}catch(e){return {};}
}
function saveTeacherStore(s){try{localStorage.setItem('razi_teacher',JSON.stringify(s));}catch(e){}}

function expectationReference(){var d=el('details',{cls:'mt'},el('summary',{text:'حدود الفرز التجريبية بحسب الصف'}));[5,6,7,8].forEach(g=>d.append(el('p',{text:'الصف '+g+' | دعم عاجل حتى '+RAZI.urgent[g]+'؛ يحقق المتوقع من '+RAZI.expected[g]+'؛ متميّز من '+RAZI.excellent[g]+(g>=7?' مع خطأ واحد أو أقل في المستوى 9':'')})));return d;}
var teacherFilters={grade:'',skill:'',rank:''};
function filters(panel){var row=el('div',{cls:'report-filter'});[['grade','الصف',[5,6,7,8].map(g=>[g,'الصف '+g])],['skill','المهارة',SKILLS.map(k=>[k.id,k.name])],['rank','الفئة',RAZI.classification.map((x,i)=>[i,x])]].forEach(([k,label,items])=>{var sel=el('select',{'aria-label':label},el('option',{value:'',text:'كل '+label}));items.forEach(([v,t])=>sel.append(el('option',{value:v,text:t})));sel.value=teacherFilters[k];sel.onchange=()=>{teacherFilters[k]=sel.value;render();};row.append(sel);});panel.append(row);}
function matchesFilter(r){var g=gradeOf(r.c),f=teacherFilters;if(f.grade&&+f.grade!==g)return false;var list=f.skill?SKILLS.filter(k=>k.id===f.skill):SKILLS;if(!f.rank)return !f.skill||list.some(k=>Number.isInteger(r.s[k.id])||k.type==='speed'&&minuteRounds(r.m?.[k.id]).length===2);return list.some(k=>raziRank(r.s[k.id],g,r.r,r.m?.[k.id]?.e)===+f.rank);}
function setAccommodation(card){var id=el('input',{inputmode:'numeric',placeholder:'رقم الطالب'}),yes=el('input',{type:'checkbox'}),note=el('p',{role:'status'}),btn=el('button',{cls:'btn secondary',text:'حفظ تمديد الوقت'});id.onchange=()=>{yes.checked=timeExtended(id.value.trim());};btn.onclick=()=>{var sid=id.value.trim();if(!/^\d{2,24}$/.test(sid)){note.textContent='أدخل رقم طالب صالحًا.';return;}try{var data=JSON.parse(localStorage.getItem('razi_v13_extra_time')||'{}');data[sid]=yes.checked;localStorage.setItem('razi_v13_extra_time',JSON.stringify(data));note.textContent='حُفظ على هذا المتصفح فقط.';}catch(e){note.textContent='تعذّر الحفظ.';}};card.append(el('details',{},el('summary',{text:'تمديد وقت سرعة الحساب ×1.5'}),id,el('label',{},yes,' تفعيل التمديد'),btn,note));}
function renderTeacher(root){
  var card=el('div',{cls:'main-card'});
  card.appendChild(el('h2',{text:'صفحة المعلم — تقرير النتائج'}));
  card.appendChild(el('p',{cls:'muted',text:'استورد أكواد النتائج من استبانة Microsoft Forms (الصق كل شيء، حتى لو نسخت الجدول كاملًا) وسيُبنى التقرير تلقائيًا.'}));
  card.appendChild(expectationReference());setAccommodation(card);filters(card);

  card.appendChild(el('label',{text:'الصق الأكواد هنا (سطر لكل طالب، أو الصق تصدير الفورم كاملًا)'}));
  var ta=el('textarea',{placeholder:'RAZI1-...'});
  card.appendChild(ta);
  var row=el('div',{cls:'mt'});
  var imp=el('button',{cls:'btn',text:'استيراد النص'});
  imp.addEventListener('click',function(){importCodes(ta.value);ta.value='';render();});
  row.appendChild(imp);
  var fl=el('label',{text:'أو ارفع ملفًا (txt / csv)'});fl.style.marginRight='14px';
  var fi=el('input',{type:'file',accept:'.txt,.csv,.tsv'});
  fi.addEventListener('change',function(){
    var f=fi.files[0];if(!f)return;var r=new FileReader();
    r.onload=function(){importCodes(r.result);render();};
    r.readAsText(f);
  });
  row.appendChild(fl);row.appendChild(fi);
  card.appendChild(row);

  var store=teacherStore();
  var ids=Object.keys(store);
  if(!ids.length){
    card.appendChild(el('p',{cls:'mt muted',text:'لا توجد نتائج مستوردة بعد.'}));
  }else{
    var recs=ids.map(function(k){return store[k];}).filter(matchesFilter);
    recs.sort(function(a,b){return (a.c+a.n).localeCompare(b.c+b.n,'ar');});
    card.appendChild(el('p',{cls:'mt',text:'عدد النتائج: '+recs.length}));
    card.appendChild(buildTeacherTable(recs));
    var versions=Array.from(new Set(recs.map(resultEdition)));
    if(versions.length>1)card.appendChild(el('p',{cls:'note mt',text:'يُعرض تحليل كل نسخة على حدة لأن قواعد التصحيح تغيّرت.'}));
    versions.forEach(function(v){
      if(versions.length>1)card.appendChild(el('h3',{cls:'mt',text:'تحليل '+v}));
      card.appendChild(buildAnalysis(recs.filter(function(r){return resultEdition(r)===v;})));
    });
    var toolsRow=el('div',{cls:'mt'}); var csv=el('button',{cls:'btn secondary',text:'تصدير النتائج CSV'});csv.onclick=()=>csvFile('alrazi-results.csv',[['الرقم','الاسم','الصف','النسخة','المهارة','المستوى','الفئة','سرعة الحساب: الأفضل','مدة المحاولة بالثواني'],...recs.flatMap(r=>SKILLS.map(k=>[r.i,r.n,r.c,r.r,k.name,r.s[k.id],classify(r.s[k.id],gradeOf(r.c),k.id,r.r,r.m?.[k.id]).txt,k.type==='speed'&&minuteRounds(r.m?.[k.id]).length===2?Math.max(...minuteRounds(r.m[k.id]).map(x=>x.correct)):'',k.type==='speed'?(minuteRounds(r.m?.[k.id])[0]?.seconds??''):'']))]);toolsRow.append(csv);
    var cpR=el('button',{cls:'btn secondary',text:'نسخ ملخص التقرير'});
    cpR.addEventListener('click',function(){copyText(reportText(recs),cpR);});
    toolsRow.appendChild(cpR);
    var clr=el('button',{cls:'btn ghost',text:'مسح كل النتائج المستوردة'});
    var armed=false;
    clr.addEventListener('click',function(){
      if(!armed){armed=true;clr.textContent='متأكد؟ اضغط مجددًا للمسح النهائي';return;}
      saveTeacherStore({});render();
    });
    toolsRow.appendChild(clr);
    card.appendChild(toolsRow);
  }
  var back=el('button',{cls:'btn ghost mt',text:'رجوع إلى الدخول'});
  back.addEventListener('click',function(){screen='gate';render();});
  card.appendChild(back);
  root.appendChild(card);
}
function resultEdition(r){return r.r===13?(r.m?.math_speed?.mode==='minute'?'النسخة ١٣ (سرعة بالدقيقة)':'النسخة ١٣ (سرعة لكل سؤال)'):r.r===10?'النسخة ١٠':r.r===9?'النسخة ٩':r.r===8?'النسخة ٨':r.r===7?'النسخة ٧':r.r===6?'النسخة ٦':r.r===5?'النسخة ٥':'النسخ السابقة';}
function importCodes(text){
  var found=String(text).match(/RAZI1-[A-Za-z0-9\-_]+/g)||[];
  var store=teacherStore();var okN=0,badN=0;
  found.forEach(function(code){
    var rec=parseCode(code);
    if(!rec){badN++;return;}
    var key=rec.i+'|'+rec.c+(rec.r===13?(rec.m?.math_speed?.mode==='minute'?'|13-minute':'|13'):rec.r===10?'|10':rec.r===9?'|9':rec.r===8?'|8':rec.r===7?'|7':rec.r===6?'|6':rec.r===5?'|5':'');
    if(!store[key]||String(rec.d)>=String(store[key].d)){store[key]=rec;}
    okN++;
  });
  saveTeacherStore(store);
  teacherNotice='استُورد '+okN+' كود بنجاح'+(badN?'، وتجُوهل '+badN+' كود غير صالح':'')+'.';
}
var teacherNotice='';
function buildTeacherTable(recs){
  var wrap=el('div');wrap.style.overflowX='auto';
  var t=el('table',{cls:'report'});
  var tr=el('tr');
  ['الطالب','الصف','النسخة'].concat(SKILLS.map(function(k){return k.name;})).concat(['مهارات حققت المتوقع','تقرير فردي']).forEach(function(x){tr.appendChild(el('th',{text:x}));});
  t.appendChild(tr);
  recs.forEach(function(rec){
    var g=gradeOf(rec.c);
    var r=el('tr');
    r.appendChild(el('td',{text:rec.n}));r.appendChild(el('td',{text:rec.c}));r.appendChild(el('td',{text:rec.r===13?'١٣':rec.r===10?'١٠':rec.r===9?'٩':rec.r===8?'٨':rec.r===7?'٧':rec.r===6?'٦':rec.r===5?'٥':'سابقة'}));
    SKILLS.forEach(function(k){
      var v=rec.s[k.id],c=classify(v,g,k.id,rec.r,rec.m?.[k.id]);
      r.appendChild(el('td',{cls:'lvl-cell '+c.clsName,text:c.txt,title:typeof v==='number'?'المستوى المجتاز: '+v:'لا يوجد مستوى مجتاز'}));
    });
    var a=attainment(rec);r.appendChild(el('td',{dir:'ltr',text:a.total?a.met+' من '+a.total:'—'}));
    var detail=el('button',{cls:'btn secondary report-open',text:'فتح التقرير'});
    detail.addEventListener('click',function(){selectedReport=rec;screen='report';render();});
    r.appendChild(el('td',{},detail));
    t.appendChild(r);
  });
  wrap.appendChild(t);
  if(teacherNotice){wrap.insertBefore(feedbackBox('info',teacherNotice),wrap.firstChild);teacherNotice='';}
  return wrap;
}
function buildAnalysis(recs){
  var box=el('div',{cls:'analysis-box'},el('h4',{text:'التحليل مقابل توقعات الصف'}));
  var rows=SKILLS.map(function(k){
    var ranks=recs.map(function(r){return classify(r.s[k.id],gradeOf(r.c),k.id,r.r,r.m?.[k.id]).rank;}).filter(function(r){return r!==null;});
    return {k:k,n:ranks.length,under:ranks.filter(function(r){return r<2;}).length};
  }).filter(function(x){return x.n;}).sort(function(a,b){return b.under/b.n-a.under/a.n||b.under-a.under;});
  if(!rows.length){box.appendChild(el('p',{text:'لا توجد نتائج قابلة للتقدير حسب الصف.'}));return box;}
  box.appendChild(el('p',{text:'عدد النتائج دون المتوقع في كل مهارة، من النتائج القابلة للمقارنة:'}));
  var ul=el('ul');rows.forEach(function(x){ul.appendChild(el('li',{text:x.k.name+': '+x.under+' من '+x.n}));});box.appendChild(ul);
  return box;
}
function reportText(recs){
  var lines=['تقرير منصة مدرسة الرازي لقياس المهارات','عدد النتائج: '+recs.length,''];
  recs.forEach(function(r){
    var g=gradeOf(r.c),a=attainment(r);
    lines.push(r.n+' ('+r.c+' | '+resultEdition(r)+') | مهارات حققت المتوقع: '+(a.total?a.met+' من '+a.total:'غير متاحة'));
    SKILLS.forEach(function(k){var v=r.s[k.id];lines.push('  - '+k.name+': '+classify(v,g,k.id,r.r,r.m?.[k.id]).txt+(Number.isInteger(v)?' ('+v+' من 9)':''));});
    lines.push('');
  });
  return lines.join('\n');
}

/* ===== الإقلاع ===== */
window.addEventListener('DOMContentLoaded',function(){
  if(!window.PQ_CLASSES){try{var saved=localStorage.getItem('razi_students_js');if(saved)(0,eval)(saved);}catch(e){}}
  if('speechSynthesis' in window){speechSynthesis.getVoices();speechSynthesis.onvoiceschanged=function(){speechSynthesis.getVoices();};}
  var page=document.body.dataset.page;
  if(page!=='index')try{
    var route=JSON.parse(sessionStorage.getItem('razi_v13_route')||'null');
    if(route&&route.page===page){
      session=route.session;if(session)loadProg();
      if(page==='test'&&session&&skillById(route.extra)&&skillState(route.extra).status==='active'){testCtx={skill:skillById(route.extra),st:skillState(route.extra)};screen='test';}
      if(page==='report'&&['teacher','results'].includes(route.view)&&(route.view==='teacher'||session))screen=route.view;
    }
  }catch(e){}
  render();
});

var selectedReport=null;
function drawProfile(root, rec, source){
 var panel=el('div',{cls:'main-card report-page'}),grade=gradeOf(rec.c),sum=attainment(rec);
 var action=el('div',{cls:'report-actions'}), back=el('button',{cls:'btn secondary',text:'رجوع'}),print=el('button',{cls:'btn',text:'طباعة A4 / حفظ PDF'});
 back.onclick=()=>{screen=source;render();};print.onclick=()=>window.print();action.append(back,print);panel.append(action);
 panel.append(el('h2',{text:'تقرير الطالب | مدرسة الرازي'}),el('p',{cls:'report-meta'},el('bdi',{text:rec.n}),' | الصف ',el('bdi',{dir:'ltr',text:rec.c}),' | ',el('bdi',{dir:'ltr',text:rec.i}),' | ',el('bdi',{dir:'ltr',text:rec.d})),el('p',{cls:'note',text:gradeGuide(grade)}));
 panel.append(el('p',{cls:'report-meta',text:sum.total?'أقل من المتوقع: '+(sum.total-sum.met)+' من '+sum.total+' مهارة مقاسة':'لا توجد مهارات قابلة للتصنيف على السلم الحالي'}));
 var groups=el('div',{cls:'report-groups'});GROUPS.forEach(g=>{var rs=SKILLS.filter(k=>k.group===g.id).map(k=>raziRank(rec.s[k.id],grade,rec.r,rec.m?.[k.id]?.e)).filter(r=>r!==null);groups.append(el('div',{text:g.name+': '+(rs.length?rs.filter(r=>r>=2).length+' من '+rs.length+' حققت المتوقع':'لا نتائج مقارنة')}));});panel.append(groups,skillBreakdown(rec.s,grade,rec.r,rec.m));
 var rushed=0, now=rec.r===RAZI.edition, errors=[];if(now)SKILLS.forEach(k=>{var m=rec.m?.[k.id];if(!m)return;rushed+=Number(m.h)||0;Object.entries(m.dict||{}).forEach(([name,n])=>errors.push(k.name+': '+name+' ('+n+')'));});
 panel.append(el('p',{cls:'note',text:'أخطاء الإملاء المسجلة بحسب وسم السؤال: '+(errors.join('، ')||'لا بيانات')}),el('p',{cls:'note',text:(rec.m?.math_speed?.mode==='minute'?'سرعة الحساب: '+minuteScore(rec.m.math_speed):'سرعة الحساب (الصيغة السابقة)، متوسط زمن الإجابة الصحيحة: '+(now&&Number.isFinite(rec.m?.math_speed?.ms)?(rec.m.math_speed.ms/1000).toFixed(1)+' ثانية':'لا بيانات'))+' | إجابات متسرّعة مستثناة: '+(now?rushed:'لا بيانات')}));
 var weak=k=>{var r=raziRank(rec.s[k],grade,rec.r,rec.m?.[k]?.e);return r!==null&&r<2;},good=k=>raziRank(rec.s[k],grade,rec.r,rec.m?.[k]?.e)>=2,notes=[];
 for(var l of (RAZI.scienceMathInEnglish?['en','ar']:['ar','en'])){var p=l==='ar'?'العربية: ':'الإنجليزية: ';if(weak(l+'_read')&&weak(l+'_vocab'))notes.push(p+RAZI.notes.language);if(weak(l+'_aloud')&&good(l+'_listen'))notes.push(p+RAZI.notes.decoding);if(weak(l+'_listen')&&weak(l+'_read'))notes.push(p+RAZI.notes.general);}
 if(good('math_ops')&&weak('math_word')&&weak(RAZI.scienceMathInEnglish?'en_read':'ar_read'))notes.push(RAZI.notes.words);
 if(good('math_ops')&&weak('math_speed'))notes.push(RAZI.notes.speed);
 if(notes.length)panel.append(el('h3',{text:'ملاحظات إرشادية وليست تشخيصًا'}),el('ul',{},...notes.map(n=>el('li',{text:n}))));
 root.append(panel);
}
function renderIndividualReport(root){if(!selectedReport){screen='teacher';render();return;}drawProfile(root,selectedReport,session?'results':'teacher');}
