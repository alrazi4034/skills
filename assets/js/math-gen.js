/* ===== توليد أسئلة الرياضيات ===== */
function mcqNum(correct,maker){
  var c=String(correct),seen=new Set(),opts=[];
  function tryAdd(v){
    if(v==null)return;
    var s=String(v);if(s.length!==c.length||!/^-?\d+(?:\.\d+|\/\d+)?$/.test(s))return;
    var parts=s.split('/'),value=Number(parts[0])/(parts.length===2?Number(parts[1]):1);
    if(!Number.isFinite(value)||seen.has(value))return;
    seen.add(value);opts.push(s);
  }
  tryAdd(c);
  for(var i=0;i<24&&opts.length<4;i++)tryAdd(maker(correct));
  if(c.includes('/')){
    var split=c.split('/'), n=Number(split[0]), d=Number(split[1]);
    for(var j=1;opts.length<4;j++){
      [frac(n+j,d),frac(Math.max(0,n-j),d),frac(n,d+j),frac(n,Math.max(1,d-j))].some(function(v){tryAdd(v);return opts.length===4;});
    }
  }else{
    var num=Number(c),dec=(c.split('.')[1]||'').length,step=Math.pow(10,-dec);
    for(var k=1;opts.length<4;k++){
      tryAdd((num+k*step).toFixed(dec));
      if(opts.length<4)tryAdd((num-k*step).toFixed(dec));
    }
  }
  var ordered=shuffle(opts);
  return {options:ordered,answer:ordered.indexOf(c)};
}
function frac(n,d){return n+'/'+d;}
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b){var t=a%b;a=b;b=t;}return a||1;}
function fracStr(n,d){var g=gcd(n,d);n/=g;d/=g;return d===1?String(n):frac(n,d);}

var MATH_OPS_GEN=[
  function(){var a=rndRange(2,9),b=rndRange(2,9),add=Math.random()<0.5;
    if(add)return {q:a+' + '+b+' = ?',mcq:mcqNum(a+b,function(c){return c+rndRange(-3,3)||c+1;})};
    if(a<b){var t=a;a=b;b=t;}return {q:a+' − '+b+' = ?',mcq:mcqNum(a-b,function(c){return Math.max(0,c+rndRange(-3,3))+(rnd(2)?0:1);})};},
  function(){var a=rndRange(15,88),b=rndRange(11,66),add=Math.random()<0.5;
    if(add)return {q:a+' + '+b+' = ?',mcq:mcqNum(a+b,function(c){return c+rndRange(-10,10)||c+2;})};
    if(a<b){var t=a;a=b;b=t;}return {q:a+' − '+b+' = ?',mcq:mcqNum(a-b,function(c){return Math.max(1,c+rndRange(-10,10));})};},
  function(){var a=rndRange(3,10),b=rndRange(3,10);return {q:a+' × '+b+' = ?',mcq:mcqNum(a*b,function(c){return c+[1,-1,a,-a,2,-2][rnd(6)]||c+3;})};},
  function(){var b=rndRange(3,9),q=rndRange(3,12),a=b*q;return {q:a+' ÷ '+b+' = ?',mcq:mcqNum(q,function(c){return Math.max(1,c+rndRange(-3,3));})};},
  function(){if(Math.random()<0.5){var a=rndRange(13,96),b=rndRange(3,9);return {q:a+' × '+b+' = ?',mcq:mcqNum(a*b,function(c){return Math.max(1,c+[b,-b,10,-10,b*2][rnd(5)]);})};}
    var b2=rndRange(3,9),q2=rndRange(12,60),a2=b2*q2;return {q:a2+' ÷ '+b2+' = ?',mcq:mcqNum(q2,function(c){return Math.max(1,c+rndRange(-5,5));})};},
  function(){var kind=rnd(3);
    if(kind===0){var a=rndRange(2,9),b=rndRange(3,9),c=rndRange(2,9);return {q:a+' + '+b+' × '+c+' = ?',mcq:mcqNum(a+b*c,function(cc){return cc=== (a+b)*c?cc+2:(a+b)*c;})};}
    if(kind===1){var a2=rndRange(2,9),b2=rndRange(2,9),c2=rndRange(2,9);return {q:'( '+a2+' + '+b2+' ) × '+c2+' = ?',mcq:mcqNum((a2+b2)*c2,function(cc){return a2+b2*c2;})};}
    var a3=rndRange(4,9),b3=rndRange(3,9),c3=rndRange(2,9);return {q:a3+' × '+b3+' − '+c3+' = ?',mcq:mcqNum(a3*b3-c3,function(cc){return Math.max(1,cc+rndRange(-6,6));})};},
  function(){var d=[2,3,4,6,8][rnd(5)];var n1=rndRange(1,d-1),n2=rndRange(1,d-1),sub=Math.random()<0.4&&n1>n2;
    if(sub){return {q:frac(n1,d)+' − '+frac(n2,d)+' = ?',mcq:mcqNum(fracStr(n1-n2,d),function(c){return fracStr(n1+n2,d);})};}
    return {q:frac(n1,d)+' + '+frac(n2,d)+' = ?',mcq:mcqNum(fracStr(n1+n2,d),function(c){return fracStr(Math.abs(n1-n2)||1,d);})};},
  function(){if(Math.random()<0.5){var a=(rndRange(1,9))/10,b=(rndRange(1,9))/10;return {q:a.toFixed(1)+' + '+b.toFixed(1)+' = ?',mcq:mcqNum((a+b).toFixed(1),function(c){return (parseFloat(c)+0.1*(rnd(3)-1||1)).toFixed(1);})};}
    var p=[10,20,25,50][rnd(4)],base=[20,40,60,80,100,120,200][rnd(7)];return {q:'كم يساوي '+p+'٪ من '+base+'؟',mcq:mcqNum(p*base/100,function(c){return c/2;})};},
  function(){var kind=rnd(3);
    if(kind===0){var a=rndRange(11,25);return {q:a+'² = ؟',mcq:mcqNum(a*a,function(c){return c+a;})};}
    if(kind===1){var b=rndRange(3,8),e=rndRange(2,3);return {q:b+'^'+e+' = ?',mcq:mcqNum(Math.pow(b,e),function(c){return c*b;})};}
    var x=rndRange(3,9),y=rndRange(3,9),z=rndRange(11,30);return {q:z+' − '+x+' × '+y+' + '+x+' = ?',mcq:mcqNum(z-x*y+x,function(c){return Math.abs(c)+4;})};}
];

var NAMES_B=['خالد','سالم','يوسف','عمر','راشد','حمد','ماجد','عيسى'];
function anyName(){return NAMES_B[rnd(NAMES_B.length)];}
var MATH_WORD_GEN=[
  function(){var n=anyName(),a=rndRange(3,12),b=rndRange(2,9);
    if(Math.random()<0.5)return {q:'مع '+n+' '+a+' من الأقلام. ثم اشترى '+b+' أخرى. كم قلمًا معه الآن؟',mcq:mcqNum(a+b,function(c){return Math.abs(c-1);})};
    a=Math.max(a,b+1);return {q:'في سلة '+n+' '+a+' تفاحة في البداية. بعد تناول '+b+' منها، كم تفاحة بقيت؟',mcq:mcqNum(a-b,function(c){return c+2;})};},
  function(){var n=anyName(),a=rndRange(25,80),b=rndRange(12,45);
    if(Math.random()<0.5)return {q:'في حصالة '+n+' '+a+' درهمًا. أُضيف إليها '+b+' درهمًا. كم درهمًا فيها الآن؟',mcq:mcqNum(a+b,function(c){return Math.abs(c-10);})};
    a=Math.max(a,b+5);return {q:'كان مع '+n+' '+a+' درهمًا، فاشترى لعبة بـ '+b+' درهمًا. كم بقي معه؟',mcq:mcqNum(a-b,function(c){return c+5;})};},
  function(){var a=rndRange(3,9),b=rndRange(4,12);
    var items=[['علب','أقلام'],['أكياس','برتقالات'],['رفوف','كتب']][rnd(3)];
    return {q:'في الصف '+a+' من '+items[0]+'. يحتوي كلٌّ منها على '+b+' من '+items[1]+'. ما العدد الكلي؟',mcq:mcqNum(a*b,function(c){return c+a;})};},
  function(){var b=rndRange(3,9),q=rndRange(4,12),a=b*q;
    return {q:'وزّع المعلم '+a+' بطاقة على '+b+' طلاب بالتساوي. كم بطاقة أخذ كل طالب؟',mcq:mcqNum(q,function(c){return c+1;})};},
  function(){var n=anyName(),a=rndRange(40,120),b=rndRange(10,30),c=rndRange(5,20);
    return {q:'كان مع '+n+' '+a+' درهمًا. اشترى كتابًا بـ '+b+' درهمًا ودفترًا بـ '+c+' دراهم. كم بقي معه؟',mcq:mcqNum(a-b-c,function(cc){return a-b;})};},
  function(){var a=rndRange(4,9),b=rndRange(5,12),c=rndRange(2,8);
    return {q:'في الرحلة '+a+' علب عصير. تكفي كل علبة لملء '+b+' أكواب. شرب الطلاب '+c+' أكواب. كم كوبًا بقي؟',mcq:mcqNum(a*b-c,function(cc){return a*b;})};},
  function(){var d=[3,4,6][rnd(3)];var whole=d*rndRange(2,6);var n=whole/d;
    var fracName={2:'نصفهم',3:'ثلثهم',4:'ربعهم',6:'سدسهم'}[d];
    return {q:'في الصف '+whole+' طالبًا، يشارك '+fracName+' في النشاط المدرسي. كم عدد المشاركين؟',mcq:mcqNum(n,function(c){return c+1;})};},
  function(){var p=[10,25,50][rnd(3)],base=[40,60,80,100,120,160][rnd(6)];
    return {q:'سعر حقيبة '+base+' درهمًا، وعليها خصم '+p+'٪. كم قيمة الخصم؟',mcq:mcqNum(p*base/100,function(c){return c*2;})};},
  function(){var kind=rnd(2);
    if(kind===0){var v=[20,30,40,60][rnd(4)],t=rndRange(2,5);return {q:'يسير دراج بسرعة '+v+' كم في الساعة. كم كيلومترًا يقطع في '+t+' ساعات؟',mcq:mcqNum(v*t,function(c){return c+v;})};}
    var L=rndRange(6,15),W=rndRange(3,L-1);return {q:'حديقة مستطيلة طولها '+L+' م وعرضها '+W+' م. ما محيطها بالأمتار؟',mcq:mcqNum(2*(L+W),function(c){return L*W;})};}
];

/* مهارات عددية وتطبيقية إضافية، موزعة على المستويات نفسها. */
function basicMath(question,answer,alternatives){
  var i=0;return {q:question,mcq:mcqNum(answer,function(){return alternatives[i++%alternatives.length];})};
}
var EXTRA_OPS=[
  function(){var a=rndRange(1,9),b=rndRange(1,9);return basicMath('في العدد '+(10*a+b)+'، ما قيمة الرقم '+a+' في خانة العشرات؟',10*a,[a,b,10*a+b]);},
  function(){var n=10*rndRange(1,8)+rndRange(1,9),rounded=Math.round(n/10)*10;return basicMath('قرّب العدد '+n+' إلى أقرب عشرة.',rounded,[rounded-10,rounded+10,n]);},
  function(){var n=2*rndRange(4,20);return basicMath('ما نصف العدد '+n+'؟',n/2,[n*2,n-2,n/2+2]);},
  function(){var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return basicMath('أي كسر يكافئ الكسر '+frac(n,d)+'؟',frac(n*k,d*k),[frac(n,d*k),frac(n*k,d),frac(n+k,d+k)]);},
  function(){var a=rndRange(2,9),b=rndRange(2,9),k=rndRange(2,6);return basicMath('بسّط النسبة '+(a*k)+' إلى '+(b*k)+'. ما قيمة الحد الأول إذا كان الحد الثاني في النسبة المبسّطة '+(b/gcd(a,b))+'؟',a/gcd(a,b),[a*k,a+b,b+1]);},
  function(){var dollars=rndRange(2,9),t=rndRange(1,9);return basicMath('كم يساوي تحويل '+dollars+'.'+t+' متر إلى سنتيمترات؟',100*dollars+10*t,[10*dollars+t,100*dollars+t,dollars+t]);},
  function(){var d=[2,4,5,8,10,20][rnd(6)];return basicMath('حوّل الكسر '+frac(1,d)+' إلى عدد عشري.',1/d,[2/d,1/(d*2),d]);},
  function(){var p=[10,20,25,40,50,75][rnd(6)];return basicMath('حوّل '+p+'٪ إلى كسر في أبسط صورة.',fracStr(p,100),[fracStr(p,10),fracStr(p,200),fracStr(100-p,200)]);},
  function(){var d=[3,4,5,6,8,10][rnd(6)],n=rndRange(1,d-1);return basicMath(frac(n,d)+' + 1/'+(d*2)+' = ?',fracStr(2*n+1,d*2),[fracStr(n+1,d*2),fracStr(n+1,d),fracStr(n+1,d*3)]);}
];
var EXTRA_WORD=[
  function(){var a=rndRange(3,8),b=rndRange(2,5);return basicMath('قدّم حمد '+a+' تمرات في المجلس، ثم أضاف '+b+' تمرات. كم تمرة قدّم؟',a+b,[a-b,a*b,a+b-1]);},
  function(){var a=rndRange(2,8),b=rndRange(2,6);return basicMath('مع راشد '+a+' من قطع الدرهم و'+b+' من أوراق فئة خمسة دراهم. كم درهمًا معه؟',a+5*b,[a+b,5*(a+b),5*a+b]);},
  function(){var a=rndRange(6,14);return basicMath('ساحة مربعة طول ضلعها '+a+' أمتار. ما محيطها بالأمتار؟',4*a,[2*a,a*a,a+4]);},
  function(){var h=rndRange(7,10),m=rndRange(44,56),end=rndRange(10,28);return basicMath('انطلقت حافلة الرحلة عند الساعة '+h+' و'+m+' دقيقة صباحًا، ووصلت عند الساعة '+(h+1)+' و'+end+' دقيقة صباحًا. كم دقيقة استغرقت الرحلة؟',60-m+end,[m-end,m+end,60+end]);},
  function(){var n=rndRange(2,9),g=rndRange(2,8)*100;return basicMath('اشترى ماجد '+n+' كيلوجرامات و'+g+' جرام من التمر. كم جرامًا اشترى؟',1000*n+g,[100*n+g,1000*n,g]);},
  function(){var b=rndRange(3,7),k=rndRange(2,8);return basicMath('يستخدم سالم '+b+' أكواب ماء لكل كوب من العصير المركّز. كم كوب ماء يحتاج مع '+k+' أكواب من العصير المركّز؟',b*k,[b+k,b*k+k,b*k-b]);},
  function(){var d=[5,6,8,10][rnd(4)],a=rndRange(2,d-1),n=d*rndRange(3,9);return basicMath('حضر الورشة '+n+' طالبًا. أكمل '+frac(a,d)+' منهم النشاط. كم طالبًا أكمل النشاط؟',n*a/d,[n/d,n-n*a/d,n+a]);},
  function(){var p=[10,20,25,50][rnd(4)],n=20*rndRange(3,12);return basicMath('اشترى راشد حقيبة سعرها '+n+' درهمًا. حصل على خصم '+p+'٪. كم درهمًا دفع بعد الخصم؟',n*(100-p)/100,[n*p/100,n,n+p]);},
  function(){var a=rndRange(6,15),b=rndRange(4,10);return basicMath('مساحة مستطيلة في معرض تراثي طولها '+a+' مترًا وعرضها '+b+' أمتار. كم مساحتها بالمتر المربّع؟',a*b,[2*(a+b),a+b,a*a]);}
];
function mixGenerators(existing,added){return existing.map(function(gen,i){return function(){return Math.random()<0.5?gen():added[i]();};});}
MATH_OPS_GEN=mixGenerators(MATH_OPS_GEN,EXTRA_OPS);
MATH_WORD_GEN=mixGenerators(MATH_WORD_GEN,EXTRA_WORD);

var COUNT_NOUN={pen:{single:'قلمًا',plural:'أقلام',one:'قلم واحد',two:'قلمان'},box:{single:'علبةً',plural:'علب',one:'علبة واحدة',two:'علبتان'},card:{single:'بطاقةً',plural:'بطاقات',one:'بطاقة واحدة',two:'بطاقتان'},aed:{single:'درهمًا',plural:'دراهم',one:'درهم واحد',two:'درهمان'}};
function counted(n,key){var x=COUNT_NOUN[key];return n===1?x.one:n===2?x.two:n+' '+(n>=3&&n<=10?x.plural:x.single);}
function genPack(family,q,answer,errors,visual,line){
 var canonical=x=>typeof x==='number'?String(+x.toFixed(8)):String(x),a=canonical(answer),opts=[a], key=y=>{if(/^-?\d+\/\d+$/.test(y)){var [n,d]=y.split('/').map(Number);return String(+(n/d).toFixed(8));}return y;},seen=new Set([key(a)]);errors.forEach(x=>{var y=canonical(x),k=key(y);if(!seen.has(k)){seen.add(k);opts.push(y);}});
 if(opts.length<4)return null;opts=shuffle(opts.slice(0,4));return {family,q,answer,mcq:{options:opts,answer:opts.indexOf(a)},visual,line};
}
var OPS13=[
 [()=>{var a=rndRange(3,12),b=rndRange(2,20-a);return genPack('add20',a+' + '+b+' = ?',a+b,[a-b,a*b,a,b]);},()=>{var a=rndRange(6,20),b=rndRange(2,a-1);return genPack('sub20',a+' − '+b+' = ?',a-b,[a+b,a,b,a*b]);},()=>{var n=rndRange(4,18);return genPack('count20','كم دائرة ترى؟',n,[Math.floor(n/2),2*n,n-2,n+2],Array(n).fill('●').join(' '));},()=>{var a=rndRange(0,20),b=rndRange(0,20),x=comparison(a,b);return {...x,answer:a>b?'>':a<b?'<':'=',family:'compare20'};}],
 [()=>({...foundationalParity(),family:'parity'}),()=>{var t=rndRange(1,9),u=rndRange(1,9);return genPack('place','ما قيمة رقم العشرات في '+(10*t+u)+'؟',10*t,[t,u,10*u,10*t+u]);},()=>{var a=rndRange(12,69),b=rndRange(11,100-a);return genPack('add100',a+' + '+b+' = ?',a+b,[a-b,a,b,Math.abs(a-b)]);}],
 [()=>{var a=rndRange(117,489),b=rndRange(118,479);return genPack('regroup',a+' + '+b+' = ?',a+b,[a+b-10,a+b+10,a-b,a+b-100]);},()=>{var a=rndRange(405,950),b=rndRange(105,399);return genPack('regroupSub',a+' − '+b+' = ?',a-b,[a+b,a-b+10,a-b+100,a]);},()=>{var a=rndRange(12,98)*10+rndRange(1,9);return genPack('round10','قرّب '+a+' إلى أقرب عشرة.',10*Math.round(a/10),[a,10*Math.floor(a/10),10*Math.ceil(a/10),100*Math.round(a/100)]);},()=>{var a=[2,5,10][rnd(3)],b=rndRange(3,10);return genPack('tables2510',a+' × '+b+' = ?',a*b,[a+b,a*(b-1),a*(b+1),b]);}],
 [()=>{var a=rndRange(3,10),b=rndRange(3,10);return genPack('tables10',a+' × '+b+' = ?',a*b,[a+b,a*(b-1),a*(b+1)]);},()=>{var a=rndRange(3,10),b=rndRange(3,10);return genPack('division10',a*b+' ÷ '+a+' = ?',b,[a,a*b,a*b-a,a+b]);},()=>{var d=rndRange(3,8),n=rndRange(1,d-1);return genPack('simpleFraction','أي كسر تمثله الدوائر الممتلئة؟',frac(n,d),[frac(d-n,d),frac(n,d+1),frac(d,n),'1'],Array(n).fill('●').concat(Array(d-n).fill('○')).join(' '));},()=>{var a=rndRange(2,8)*100+rndRange(11,89);return genPack('round100','قرّب '+a+' إلى أقرب مئة.',100*Math.round(a/100),[a,100*Math.floor(a/100),100*Math.ceil(a/100),10*Math.round(a/10)]);}],
 [()=>{var a=rndRange(12,89),b=rndRange(2,9);return genPack('multiply2x1',a+' × '+b+' = ?',a*b,[a+b,a*(b-1),a*b%10+10*Math.floor(a/10)]);},()=>{var b=rndRange(3,9),q=rndRange(3,12),r=rndRange(1,b-1);return genPack('remainder','ما باقي قسمة '+(b*q+r)+' على '+b+'؟',r,[q,b-r,b,b*q]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('equivalent','أي كسر يكافئ '+frac(n,d)+'؟',frac(n*k,d*k),[frac(n,d*k),frac(n*k,d),frac(d,n)]);},()=>{var a=rndRange(2,9),b=rndRange(2,9);return genPack('tenths','كم يساوي '+frac(a,10)+' + '+frac(b,10)+'؟',(a+b)/10,[a+b,a/10+b,a*b/10,a/100+b/100]);}],
 [()=>{var a=rndRange(102,249),b=rndRange(11,26);return genPack('multiDigit',a+' × '+b+' = ?',a*b,[a+b,a*(b%10),a*Math.floor(b/10),a*(b-10)]);},()=>{var a=rndRange(12,25),b=rndRange(12,45);return genPack('longDivision',a*b+' ÷ '+a+' = ?',b,[a,a*b-a,a+b,a*b]);},()=>{var a=rndRange(1,4),d=rndRange(a+1,8),b=rndRange(1,3),e=d+rndRange(1,4),sub=rnd(2);return genPack('unlikeFractions',frac(a,d)+(sub?' − ':' + ')+frac(b,e)+' = ?',fracStr(a*e+(sub?-1:1)*b*d,d*e),[fracStr(a+b,d+e),fracStr(a-b,d+e),fracStr(a+b,d*e),fracStr(a*e+b*d,d*e),'0']);},()=>{var a=rndRange(12,89),b=rndRange(11,89);return genPack('hundredths',(a/100).toFixed(2)+' + '+(b/100).toFixed(2)+' = ?',(a+b)/100,[(a+b)/10,(a-b)/100,(a*b)/100,a/100]);},()=>{var a=rndRange(3,9),b=rndRange(3,9),c=rndRange(2,9);return genPack('precedence',a+' + '+b+' × '+c+' = ?',a+b*c,[(a+b)*c,a*b+c,a+b+c,a*b*c]);}],
 [()=>{var a=rndRange(2,9),b=rndRange(2,9);return genPack('decimalMultiply',(a/10)+' × '+(b/10)+' = ?',a*b/100,[a*b/10,(a+b)/10,(a+b)/100,a*b]);},()=>{var a=rndRange(2,9),b=rndRange(2,9),k=rndRange(2,5);return genPack('proportion','في النسبة '+a+' إلى '+b+'، إذا ضربنا الحدّين في '+k+'، فما الحدّ الأول الجديد؟',a*k,[a+k,b*k,a*b,a]);},()=>{var p=[10,20,25,50][rnd(4)],n=20*rndRange(3,12);return genPack('percent','كم يساوي '+p+'٪ من '+n+'؟',p*n/100,[p*n/10,n-p,p,n-p*n/100]);},()=>{var a=rndRange(2,12),b=rndRange(2,12);return genPack('negativeIntro','−'+a+' + '+b+' = ?',b-a,[a+b,a-b,-a-b,b]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('fractionProduct',frac(n,d)+' × '+k+' = ?',fracStr(n*k,d),[fracStr(n,d*k),fracStr(n+k,d),fracStr(n,d),fracStr(n*k,d*k+1)]);}],
 [()=>{var a=rndRange(2,10),b=rndRange(3,9);return genPack('signedProduct','(−'+a+') × (−'+b+') = ?',a*b,[-a*b,-a-b,a+b,a-b]);},()=>{var a=rndRange(3,9),b=rndRange(2,3);return genPack('powers',a+(b===2?'²':'³')+' = ?',a**b,[a*b,a+b,a**(b+1),a]);},()=>{var a=rndRange(2,7),b=rndRange(3,8),x=rndRange(2,9);return genPack('evaluate','إذا كانت قيمة س = '+x+'، فما قيمة '+a+'س + '+b+'؟',a*x+b,[(a+b)*x,a+x+b,a*x-b,a*b+x]);},()=>{var a=rndRange(2,8),b=rndRange(2,9),k=rndRange(2,5);return genPack('proportion8','أكمل النسبة: '+a+' إلى '+b+' مثل '+(a*k)+' إلى كم؟',b*k,[b+k,a*k,b,a+b]);}],
 [()=>{var a=rndRange(2,8),b=rndRange(2,9),x=rndRange(3,11),n=a*x+b;return genPack('linear','حلّ المعادلة: '+a+'س + '+b+' = '+n+'.',x,[n-b,n/a,n-b/a,(n+b)/a]);},()=>{var a=rndRange(4,15);return genPack('sqrt','√'+(a*a)+' = ?',a,[a*a,2*a,(a*a)/2,-a]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('rational',frac(n,d)+' ÷ '+k+' = ?',fracStr(n,d*k),[fracStr(n*k,d),fracStr(d*k,n),fracStr(n,d+k),fracStr(n,d)]);}]
];
var WORD13=[
 [()=>{var a=rndRange(4,12),b=rndRange(2,20-a);return genPack('pens','مع سالم '+counted(a,'pen')+'، وأخذ '+counted(b,'pen')+'. كم قلمًا معه؟',a+b,[a-b,a*b,a,b]);},()=>{var a=rndRange(7,20),b=rndRange(2,a-2);return genPack('cards','كان مع علي '+counted(a,'card')+'، فأعطى صديقه '+counted(b,'card')+'. كم بطاقةً بقيت معه؟',a-b,[a+b,a*b,a,b]);}],
 [()=>{var a=rndRange(2,8),b=rndRange(2,6);return genPack('coins','مع راشد '+a+' من قطع الدرهم و'+b+' من أوراق فئة خمسة دراهم. كم درهمًا معه؟',a+5*b,[a+b,5*(a+b),5*a+b,b]);},()=>{var a=rndRange(51,100),b=rndRange(12,49);return genPack('money','كان مع حمد '+counted(a,'aed')+' ودفع '+counted(b,'aed')+'. كم درهمًا بقي؟',a-b,[a+b,a,b,a-b+10]);}],
 [()=>{var a=rndRange(3,9),b=rndRange(4,12);return genPack('groups','في الصف '+counted(a,'box')+'. في كل علبة '+counted(b,'pen')+'. كم قلمًا في العلب كلها؟',a*b,[a+b,a*(b-1),a*(b+1),b]);},()=>{var a=rndRange(6,14);return genPack('square','ساحة مربعة طول ضلعها '+a+' أمتار. ما محيطها بالأمتار؟',4*a,[2*a,a*a,a+4]);}],
 [()=>{var a=rndRange(3,9),b=rndRange(4,12);return genPack('share','وزّع المعلم '+counted(a*b,'card')+' على '+a+' طلاب بالتساوي. كم بطاقةً أخذ كل طالب؟',b,[a,a+b,a*b,a*b-a]);},()=>{var m=rndRange(35,58),n=rndRange(12,29);return genPack('duration','تحرّكت الحافلة عند 8:'+m+' ووصلت عند 9:'+n+'. كم دقيقةً استغرقت الرحلة؟',60-m+n,[m+n,m-n,60+n,60-m]);}],
 [()=>{var a=rndRange(80,120),b=rndRange(10,30),c=rndRange(5,20);return genPack('change','مع خالد '+counted(a,'aed')+'. دفع '+counted(b,'aed')+' لكتاب و'+counted(c,'aed')+' لدفتر. كم بقي معه؟',a-b-c,[a-b,a-c,b+c,a+b+c]);},()=>{var a=rndRange(2,9),b=100*rndRange(2,8);return genPack('mass','كتلة الطرد '+a+' كيلوجرامات و'+b+' جرام. كم جرامًا تساوي؟',1000*a+b,[100*a+b,1000*a,b,a+b]);}],
 [()=>{var n=rndRange(4,11),d=rndRange(3,7),k=rndRange(2,d-1);return genPack('part','مع ليلى '+counted(n*d,'card')+'. استخدمت '+frac(k,d)+' منها. كم بطاقةً استخدمت؟',n*k,[n,n*d-n*k,n*d+k,n*d]);},()=>{var a=rndRange(3,8),b=rndRange(3,8);return genPack('recipe','تحتاج الوصفة إلى '+a+' أكواب ماء لكل دفعة. كم كوبًا تحتاج إلى '+b+' دفعات؟',a*b,[a+b,a*(b-1),a*(b+1),a]);}],
 [()=>{var p=[10,20,25,50][rnd(4)],a=20*rndRange(3,12);return genPack('discount','سعر حقيبة '+counted(a,'aed')+' قبل خصم '+p+'٪. كم درهمًا يصبح السعر بعد الخصم؟',a*(100-p)/100,[a*p/100,a,a-p,a*(100+p)/100]);},()=>{var a=rndRange(3,10),k=rndRange(2,6);return genPack('mean','قرأ يوسف '+a+' و'+(a+k)+' و'+(a+2*k)+' صفحات في ثلاثة أيام. ما متوسط عدد الصفحات يوميًا؟',a+k,[3*a+3*k,a,a+2*k,k]);}],
 [()=>{var a=rndRange(20,65),b=rndRange(2,5);return genPack('distance','يسير راكب بسرعة '+a+' كم في الساعة. كم كيلومترًا يقطع خلال '+b+' ساعات؟',a*b,[a/b,a+b,a*(b-1),a*(b+1)]);},()=>{var a=rndRange(2,6),b=rndRange(7,12),k=rndRange(2,5);return genPack('scale','على الخريطة كل '+a+' سم تمثّل '+b+' كم. كم كيلومترًا تمثّل '+a*k+' سم؟',b*k,[a*k,b+k,a*b,b]);}],
 [()=>{var a=rndRange(2,8),b=rndRange(3,9),x=rndRange(4,11);return genPack('equationContext','دفعت مريم '+counted(a*x+b,'aed')+' مقابل '+a+' دفاتر متساوية السعر ورسوم '+counted(b,'aed')+'. ما سعر الدفتر؟',x,[a*x,(a*x+b)/a,(a*x+2*b)/a,a+b]);},()=>{var a=rndRange(7,15),b=rndRange(5,10),c=rndRange(2,4),d=rndRange(2,4);return genPack('compositeArea','لوحة مستطيلة طولها '+a+' سم وعرضها '+b+' سم. قُصّ من ركنها مستطيل أبعاده '+c+' سم و'+d+' سم. ما المساحة المتبقية بالسم المربّع؟',a*b-c*d,[a*b,a*b+c*d,2*(a+b)-c*d,(a-c)*(b-d)]);},()=>{var a=rndRange(7,15),b=rndRange(5,10),c=rndRange(2,4),d=rndRange(2,4);return genPack('compositePerimeter','مستطيل طوله '+a+' م وعرضه '+b+' م. أُلصق خارجه مستطيل أبعاده '+c+' م و'+d+' م، وكان طول الضلع المشترك كله '+c+' م. ما محيط الشكل الجديد بالمتر؟',2*(a+b+d),[2*(a+b+c+d),2*(a+b),a*b+c*d,2*(a+b+c+d)-c]);}]
];
function generateSpeed(l){var a,b,q,n; if(l<=3){var max=l===1?10:l===2?20:99;a=rndRange(l===3?12:2,l===3?79:max-2);b=rndRange(l===3?10:1,max-a);if(rnd(2)){q=a+' + '+b;n=a+b;}else{q=(a+b)+' − '+b;n=a;}}
 else if(l<=7){var family=l===4?[2,5,10]:l===5?[3,4,6]:[2,3,4,5,6,7,8,9,10,11,12];a=family[rnd(family.length)];b=rndRange(2,12);if(l>=7||(l===4&&rnd(2))){q=a*b+' ÷ '+a;n=b;}else{q=a+' × '+b;n=a*b;}}
 else if(l===8){a=[10,20,25,50][rnd(4)];b=20*rndRange(2,11);q=a+'٪ × '+b;n=a*b/100;}else{a=rndRange(3,15);b=rndRange(2,9);if(rnd(2)){q=a+'²';n=a*a;}else{q='('+a+' + '+b+') × 2';n=(a+b)*2;}}return {q:q+' = ?',answer:n,family:'speed'+l};}
function generateMath(type,level){if(type==='speed')return generateSpeed(level);var pool=(type==='mathops'?OPS13:WORD13)[level-1],item=null;while(!item)item=pool[rnd(pool.length)]();if(item.answer===undefined)item.answer=item.mcq.options[item.mcq.answer];return item;}
