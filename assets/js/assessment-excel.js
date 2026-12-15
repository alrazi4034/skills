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
 const tab=text.includes('\t'),sep=tab?'\t':',';
 if(!tab&&!text.split(/\r?\n/u).slice(0,15).some(l=>l.includes(',')&&l.split(',').some(c=>FINAL_FORM_COLUMNS.has(finalColumnLabel(c.replace(/^"|"$/g,''))))))return text.split(/\r?\n/u).map(s=>[s]);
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
function finalJoinTextCodes(cells){
 const result=[];
 for(let i=0;i<cells.length;i++){
  const code=cells[i];
  if(/^RAZI-C2-ALL(?:\s|\||$)/u.test(code)&&!/[\r\n]/u.test(code)){
   if(/^AR\s*\|/u.test(cells[i+1]??'')&&/^EN\s*\|/u.test(cells[i+2]??'')&&/^MATH\s*\|/u.test(cells[i+3]??'')){
    result.push(cells.slice(i,i+4).join('\n'));i+=3;continue;
   }
  }
  result.push(code);
 }
 return result;
}
function finalCodeFromText(text){
 if(text.length>4000000)throw Error('size');const rows=finalTableRows(text.replace(/^\ufeff/u,''));
 if(rows.length>FINAL_XLS_MAX_ROWS)throw Error('size');const codes=finalExtractColumn(rows,true);
 if(!codes)throw Error('header');return finalJoinTextCodes(codes);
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
 if(!result)throw Error('header');return result;
}
function finalImportError(e){switch(e.message){
 case 'size':return 'الدفعة كبيرة. ارفع ملفًا لا يتجاوز ٨ ميغابايت، وقسّم الردود إلى دفعات لا تتجاوز ٢٥٠٠ رد.';
 case 'header':return 'لم نجد عمود «'+FINAL_IMPORT_QUESTION+'». انسخ صف العناوين أيضًا، أو الصق عمود الأكواد فقط. في Excel تأكّد من عنوان السؤال ثم أعد تصدير الملف.';
 case 'multiple':return 'وجدنا أكثر من عمود أو ورقة للأكواد. أبقِ عمود إجابات واحدًا ثم أعد المحاولة.';
 case 'browser':return 'هذا المتصفّح لا يدعم قراءة Excel هنا. انسخ الردود والصقها، أو استخدم إصدارًا حديثًا من Chrome أو Edge.';
 case 'table':return 'تعذّرت قراءة الجدول الملصق. انسخه مجددًا من Excel مع صف العناوين، أو انسخ عمود الأكواد وحده.';
 default:return 'تعذّرت قراءة الملف. أعد تنزيل ملف .xlsx عادي غير محمي من Microsoft Forms، أو الصق عمود الأكواد.';
}}
