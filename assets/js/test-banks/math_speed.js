/* جمع وطرح وضرب وقسمة أساسيّة؛ النتيجة عدد الإجابات الصحيحة خلال ٦٠ ثانية، وليست مستوى صفّيًا. لا تغيّر اسم عائلة السؤال المنشورة دون ترحيل. */
(window.RAZI_TEST_BANKS ||= Object.create(null))["math_speed"]={meta:{key:"math_speed",mode:"generated",description:"جمع وطرح وضرب وقسمة أساسيّة؛ النتيجة عدد الإجابات الصحيحة خلال ٦٠ ثانية، وليست مستوى صفّيًا.",release:"separate-v1",rubric:"assessment-guide-ar.html#rubric"}};
var SPEED_BASIC_OPS=['+','−','×','÷'];
function basicSpeedQuestion(op, seen){
 var pool=[],add=(a,b,n)=>pool.push({q:a+' '+op+' '+b+' = ?',answer:n,family:'speed-basic',operation:op});
 if(op==='+')for(var a=1;a<=12;a++)for(var b=1;b<=Math.min(10,20-a);b++)add(a,b,a+b);
 if(op==='−')for(var a=3;a<=20;a++)for(var b=1;b<=Math.min(10,a-1);b++)add(a,b,a-b);
 if(op==='×'||op==='÷')for(var a of [2,3,4,5,10])for(var b=2;b<=10;b++){
  if(op==='×'){if(a*b<=50)add(a,b,a*b);}else if(a*b<=50)add(a*b,a,b);
 }
 if(!pool.length)throw new Error('Unknown speed operation');
 var fresh=pool.filter(x=>!seen.includes(x.q)),available=fresh.length?fresh:pool;
 return available[rnd(available.length)];
}
function generateSpeed(position){return basicSpeedQuestion(SPEED_BASIC_OPS[((position||1)-1)%4],[]);}
