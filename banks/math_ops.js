/* قوالب الأعداد والعمليات؛ ٩ مستويات، وتوليد متغيّر لكل سؤال. لا تغيّر اسم عائلة السؤال المنشورة دون ترحيل. */
(window.RAZI_TEST_BANKS ||= Object.create(null))["math_ops"]={meta:{key:"math_ops",mode:"generated",description:"قوالب الأعداد والعمليات؛ ٩ مستويات، وتوليد متغيّر لكل سؤال.",release:"separate-v1",rubric:"assessment-guide-ar.html#rubric"}};
function compareReversedDigits(level){
 var a=rndRange(level===1?1:2,9),b=rndRange(1,8);if(b>=a)b++;
 var x=10*a+b,y=10*b+a;
 if(rnd(2))[x,y]=[y,x];
 var item=comparison(x,y);return {...item,answer:x>y?'>':'<',family:'compareReversedDigits'};
}
function missingTerm100(){
 var a=rndRange(19,59),b=rndRange(11,98-a),add=rnd(2)===0;
 return add?genPack('missingAddend100',a+' + ? = '+(a+b),b,[a+b,a,a+b+1,b+1,b-1]):genPack('missingSubtrahend100',(a+b)+' − ? = '+a,b,[a+b,a,a+b+1,b+1,b-1]);
}
function levelEightPowers(){
 var a=rndRange(3,6),b=rndRange(2,5),sub=rnd(2)===1;
 var first=a**3,second=b**2,answer=first+(sub?-second:second);
 return genPack('powers',a+'³ '+(sub?'−':'+')+' '+b+'² = ?',answer,[first+(sub?second:-second),a*3+(sub?-b*2:b*2),a**2+(sub?-second:second),first,first+second+1]);
}
function comparison(a,b){var options=shuffle(['<','>','=','لا يمكن التحديد']);return {q:'ما العلامة المناسبة في الفراغ؟',visual:a+'   □   '+b,mcq:{options:options,answer:options.indexOf(a>b?'>':a<b?'<':'=')}};}
function foundationalParity(){
  var base=rndRange(6,19)*2, wantEven=rnd(2)===0, target=wantEven?base:base+1, start=wantEven?base+1:base;
  var options=shuffle([target,start,start+2,start+4].map(String));
  return {q:wantEven?'أيّ الأعداد الآتية زوجي؟':'أيّ الأعداد الآتية فردي؟',mcq:{options:options,answer:options.indexOf(String(target))}};
}
var OPS13=[
 [()=>{var a=rndRange(3,12),b=rndRange(2,20-a);return genPack('add20',a+' + '+b+' = ?',a+b,[a-b,a*b,a,b]);},()=>{var a=rndRange(6,20),b=rndRange(2,a-1);return genPack('sub20',a+' − '+b+' = ?',a-b,[a+b,a,b,a*b]);},()=>{var n=rndRange(4,18);return genPack('count20','كم دائرة ترى؟',n,[Math.floor(n/2),2*n,n-2,n+2],Array(n).fill('●').join(' '));},()=>{var a=rndRange(3,8),b=rndRange(3,8),x=comparison(a,b);return {...x,q:'قارن عدد الدوائر في المجموعتين.',visual:Array(a).fill('●').join('')+' □ '+Array(b).fill('○').join(''),answer:a>b?'>':a<b?'<':'=',family:'compareCountedGroups'};}],
 [()=>({...foundationalParity(),family:'parity'}),()=>{var t=rndRange(1,9),u=rndRange(1,9);return genPack('place','ما قيمة رقم العشرات في '+(10*t+u)+'؟',10*t,[t,u,10*u,10*t+u]);},missingTerm100,()=>compareReversedDigits(2)],
 [()=>{var a=rndRange(117,489),b=rndRange(118,479);return genPack('regroup',a+' + '+b+' = ?',a+b,[a+b-10,a+b+10,a-b,a+b-100]);},()=>{var a=rndRange(405,950),b=rndRange(105,399);return genPack('regroupSub',a+' − '+b+' = ?',a-b,[a+b,a-b+10,a-b+100,a]);},()=>{var a=rndRange(12,98)*10+rndRange(1,9);return genPack('round10','قرّب '+a+' إلى أقرب عشرة.',10*Math.round(a/10),[a,10*Math.floor(a/10),10*Math.ceil(a/10),100*Math.round(a/100)]);},()=>{var a=rndRange(12,890);return genPack('times10PlaceShift',a+' × 10 = ?',a*10,[a+10,a*100,a,Math.floor(a/10)]);}],
 [()=>{var a=rndRange(3,10),b=rndRange(3,10);return genPack('tables10',a+' × '+b+' = ?',a*b,[a+b,a*(b-1),a*(b+1)]);},()=>{var a=rndRange(3,10),b=rndRange(3,10);return genPack('division10',a*b+' ÷ '+a+' = ?',b,[a,a*b,a*b-a,a+b]);},()=>{var d=rndRange(3,8),n=rndRange(1,d-1);return genPack('simpleFraction','أي كسر تمثله الدوائر الممتلئة؟',frac(n,d),[frac(d-n,d),frac(n,d+1),frac(d,n),'1'],Array(n).fill('●').concat(Array(d-n).fill('○')).join(' '));},()=>{var a=rndRange(2,8)*100+rndRange(11,89);return genPack('round100','قرّب '+a+' إلى أقرب مئة.',100*Math.round(a/100),[a,100*Math.floor(a/100),100*Math.ceil(a/100),10*Math.round(a/10)]);}],
 [()=>{var a=rndRange(12,89),b=rndRange(2,9);return genPack('multiply2x1',a+' × '+b+' = ?',a*b,[a+b,a*(b-1),a*b%10+10*Math.floor(a/10)]);},()=>{var b=rndRange(3,9),q=rndRange(3,12),r=rndRange(1,b-1);return genPack('remainder','ما باقي قسمة '+(b*q+r)+' على '+b+'؟',r,[q,b-r,b,b*q]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('equivalent','أي كسر يكافئ '+frac(n,d)+'؟',frac(n*k,d*k),[frac(n,d*k),frac(n*k,d),frac(d,n)]);},()=>{var a=rndRange(2,9),b=rndRange(2,9);return genPack('tenths','كم يساوي '+frac(a,10)+' + '+frac(b,10)+'؟',(a+b)/10,[a+b,a/10+b,a*b/10,a/100+b/100]);}],
 [()=>{var a=rndRange(102,249),b=rndRange(11,26);return genPack('multiDigit',a+' × '+b+' = ?',a*b,[a+b,a*(b%10),a*Math.floor(b/10),a*(b-10)]);},()=>{var a=rndRange(12,25),b=rndRange(12,45);return genPack('longDivision',a*b+' ÷ '+a+' = ?',b,[a,a*b-a,a+b,a*b]);},()=>{var a=rndRange(1,4),d=rndRange(a+1,8),b=rndRange(1,3),e=d+rndRange(1,4),sub=rnd(2);return genPack('unlikeFractions',frac(a,d)+(sub?' − ':' + ')+frac(b,e)+' = ?',fracStr(a*e+(sub?-1:1)*b*d,d*e),[fracStr(a+b,d+e),fracStr(a-b,d+e),fracStr(a+b,d*e),fracStr(a*e+b*d,d*e),'0']);},()=>{var a=rndRange(12,89),b=rndRange(11,89);return genPack('hundredths',(a/100).toFixed(2)+' + '+(b/100).toFixed(2)+' = ?',(a+b)/100,[(a+b)/10,(a-b)/100,(a*b)/100,a/100]);},()=>{var a=rndRange(3,9),b=rndRange(3,9),c=rndRange(2,9);return genPack('precedence',a+' + '+b+' × '+c+' = ?',a+b*c,[(a+b)*c,a*b+c,a+b+c,a*b*c]);}],
 [()=>{var a=rndRange(2,9),b=rndRange(2,9);return genPack('decimalMultiply',(a/10)+' × '+(b/10)+' = ?',a*b/100,[a*b/10,(a+b)/10,(a+b)/100,a*b]);},()=>{var a=rndRange(2,9),b=rndRange(2,9),k=rndRange(2,5);return genPack('simplifyRatio','بسّط النسبة '+(a*k)+' : '+(b*k)+' إلى أبسط صورة.',(a/gcd(a,b))+' : '+(b/gcd(a,b)),[(b/gcd(a,b))+' : '+(a/gcd(a,b)),(a*k)+' : '+b,a+' : '+(b*k),(a+1)+' : '+(b+2)]);},()=>{var p=[10,20,25,50][rnd(4)],n=20*rndRange(3,12);return genPack('percent','كم يساوي '+p+'٪ من '+n+'؟',p*n/100,[p*n/10,n-p,p,n-p*n/100]);},()=>{var a=rndRange(2,12),b=rndRange(2,12);return genPack('negativeIntro','−'+a+' + '+b+' = ?',b-a,[a+b,a-b,-a-b,b]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('fractionProduct',frac(n,d)+' × '+k+' = ?',fracStr(n*k,d),[fracStr(n,d*k),fracStr(n+k,d),fracStr(n,d),fracStr(n*k,d*k+1)]);}],
 [()=>{var a=rndRange(3,9),b=rndRange(4,9),c=rndRange(2,12),v=a*b-c;return genPack('signedProduct8','(−'+a+') × (−'+b+') − '+c+' = ?',v,[-a*b-c,a*b+c,a*(b-c),-v]);},levelEightPowers,()=>{var a=rndRange(2,7),b=rndRange(3,8),x=rndRange(2,9),v=a*x*x-b;return genPack('evaluate8','إذا كانت قيمة x = '+x+'، فما قيمة '+a+'x² − '+b+'؟',v,[a*x-b,(a*x)**2-b,a*x*x+b,a*(x*x-b)]);},()=>{var a=rndRange(2,6),b=rndRange(3,9),k=rndRange(3,7),c=rndRange(2,5),v=b*k-c;return genPack('ratioThenDifference8','إذا كان x/'+b+' = '+frac(a*k,a)+'، فما قيمة x − '+c+'؟',v,[b*k,b*k+c,a*k-c,b+k-c,b*k+1]);}],
 [()=>{var a=rndRange(2,8),b=rndRange(2,9),x=rndRange(3,11),n=a*x+b;return genPack('linear','حلّ المعادلة: '+a+'x + '+b+' = '+n+'.',x,[x+b,x-b,x+1,x-1,a*x]);},()=>{var a=rndRange(4,15);return genPack('sqrt','√'+(a*a)+' = ?',a,[a*a,2*a,a+1,-a]);},()=>{var d=rndRange(3,9),n=rndRange(1,d-1),k=rndRange(2,5);return genPack('rational',frac(n,d)+' ÷ '+k+' = ?',fracStr(n,d*k),[fracStr(n*k,d),fracStr(d*k,n),fracStr(n,d+k),fracStr(n,d)]);}]
];

// ENR-1: توسيع عائلات المستوى 9 بنفس مهارات الروبرك (معادلة خطية، جذور تربيعية، أعداد نسبية).
const MORE_OPS9=[
 ()=>{var a=rndRange(2,8),x=rndRange(2,9),b=rndRange(1,12),c=a*x+b;return genPack('linearSubtract9','حلّ المعادلة: '+c+' − '+a+'x = '+b+'.',x,[x+1,x-1,c-b,a+b]);},
 ()=>{var a=rndRange(2,12),b=rndRange(2,12);return genPack('sqrtSum9','√'+(a*a)+' + √'+(b*b)+' = ?',a+b,[a*a+b*b,a*b,Math.abs(a-b),a+b+2]);},
 ()=>{var k=rndRange(2,9),d=rndRange(2,9);return genPack('unitFractionDivision9',k+' ÷ '+frac(1,d)+' = ?',k*d,[k+d,k*d-d,k*d+d,Math.max(1,Math.round(k/d))]);}
];
MORE_OPS9.forEach(fn=>OPS13[8].push(fn));
