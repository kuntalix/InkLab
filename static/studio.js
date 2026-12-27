'use strict';
// Rich text + keyboard workspace. Notebook JSON retains a plain-text copy for search.
const NOTE_FONTS={
 'Caveat':'Caveat, "Segoe Print", cursive',
 'Segoe Print':'"Segoe Print", Caveat, cursive',
 'Segoe Script':'"Segoe Script", Caveat, cursive',
 'Bradley Hand':'"Bradley Hand", Caveat, cursive',
 'Comic Sans MS':'"Comic Sans MS", Caveat, cursive',
 'Lucida Handwriting':'"Lucida Handwriting", Caveat, cursive',
 'Kristen ITC':'"Kristen ITC", Caveat, cursive',
 'Ink Free':'"Ink Free", Caveat, cursive',
 'Segoe UI':'"Segoe UI", Arial, sans-serif',
 'Arial':'Arial, sans-serif',
 'Georgia':'Georgia, serif',
 'Times New Roman':'"Times New Roman", serif',
 'Consolas':'Consolas, monospace'
};
function addInstalledFont(name){name=String(name||'').trim();if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,58}$/.test(name)||['__proto__','constructor','prototype'].includes(name))return null;if(!Object.hasOwn(NOTE_FONTS,name))NOTE_FONTS[name]='"'+name+'", Caveat, sans-serif';return name}
try{for(const n of JSON.parse(localStorage.getItem('inklab-custom-fonts')||'[]'))addInstalledFont(n)}catch{}
function fontName(v){return Object.hasOwn(NOTE_FONTS,v)?v:addInstalledFont(v)}
function colorValue(v){return /^(#[\da-f]{3,8}|rgba?\([0-9., %]+\)|transparent)$/i.test(v||'')?v:''}
function sizeValue(v){return Math.max(10,Math.min(72,Number(v)||16))}
function screenshotData(src){return typeof src==='string'&&src.length<=3000000&&/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)?src:''}
async function screenshotFile(file){
 if(!file||!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)||file.size>20*1024*1024)throw Error('Choose a PNG, JPEG, WebP, GIF or BMP image under 20 MB.');
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();const ratio=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.max(1,Math.round(img.naturalWidth*ratio)),h=Math.max(1,Math.round(img.naturalHeight*ratio)),cv=document.createElement('canvas');cv.width=w;cv.height=h;const ctx=cv.getContext('2d');ctx.drawImage(img,0,0,w,h);let src=cv.toDataURL('image/png');if(src.length>1800000)src=cv.toDataURL('image/webp',.9);if(src.length>2900000)src=cv.toDataURL('image/webp',.75);if(!screenshotData(src))throw Error('Image is too large. Crop or resize the screenshot first.');return {src,w,h}}finally{URL.revokeObjectURL(url)}
}
function screenshotFits(src){if(typeof book!=='undefined'&&book&&JSON.stringify(book).length+src.length>60000000)throw Error('Notebook is near its size limit. Use a smaller screenshot or another notebook.')}
function clipboardImage(data){return [...(data?.items||[])].find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile()||[...(data?.files||[])].find(x=>x.type.startsWith('image/'))}
function screenshotShape(src,w,h){const scale=Math.min(1,850/w,950/h);return {id:uid(),kind:'image',src,rotation:0,pts:[[30,30],[30+Math.max(20,w*scale),30+Math.max(20,h*scale)]],color:'#485b86',width:1,fill:'transparent',label:''}}
// A media row has one editable text region beside its screenshot. Its safe
// layout is reconstructed on load and exported with inline styles, without
// storing contenteditable attributes or arbitrary imported styles.
function noteImageWidth(img,max=100){const w=parseFloat(img.style.width);return Math.max(10,Math.min(max,Number.isFinite(w)?w:80))}
function noteMediaRow(img){const p=img?.parentElement;return p?.dataset.noteMedia?p:null}
function noteMediaStyle(row,img,copy,side){
 const copies=Array.isArray(copy)?copy:[copy],center=side==='center';
 row.dataset.noteMedia=side;row.style.cssText='display:flex;flex-direction:row;align-items:flex-start;gap:12px;margin:10px 0;max-width:100%';
 img.dataset.align=side;img.style.width=noteImageWidth(img,center?65:80)+'%';img.style.maxWidth=(center?65:80)+'%';img.style.height='auto';img.style.flex='0 0 auto';img.style.margin='0';
 for(const c of copies){c.dataset.noteCopy='true';c.style.cssText='flex:1 1 0%;min-width:0;min-height:90px;overflow-wrap:anywhere;white-space:pre-wrap'}
 if(center)row.replaceChildren(copies[0],img,copies[1]);
 else if(side==='left')row.replaceChildren(img,copies[0]);
 else row.replaceChildren(copies[0],img);
}
function safeRich(html){const tmp=document.createElement('template');tmp.innerHTML=String(html||'').slice(0,64000000);const result=document.createElement('div');const allowed=new Set(['P','DIV','SPAN','BR','B','STRONG','I','EM','U','S','STRIKE','H1','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','PRE','CODE','HR','SUB','SUP','FONT','A','TABLE','TBODY','THEAD','TR','TD','TH']);
 function add(n,parent){if(n.nodeType===3){parent.append(document.createTextNode(n.data));return}if(n.nodeType!==1)return;
 if(n.tagName==='DIV'&&['left','right','center'].includes(n.dataset.noteMedia)){
  const image=[...n.children].find(x=>x.tagName==='IMG'),contents=[...n.children].filter(x=>x.tagName==='DIV'&&x.dataset.noteCopy==='true');
  if(image&&contents.length&&screenshotData(image.getAttribute('src'))){
   const row=document.createElement('div');add(image,row);const img=row.firstElementChild,side=n.dataset.noteMedia,copies=Array.from({length:side==='center'?2:1},()=>document.createElement('div'));
   contents.forEach((content,i)=>{const copy=copies[Math.min(i,copies.length-1)];if(copy.childNodes.length&&content.childNodes.length)copy.append(document.createElement('br'));for(const k of content.childNodes)add(k,copy)});
   for(const k of n.childNodes)if(k!==image&&!contents.includes(k))add(k,copies.at(-1));
   noteMediaStyle(row,img,copies,side);parent.append(row);return
  }
 }
 if(n.tagName==='IMG'){
 const src=screenshotData(n.getAttribute('src'));if(!src)return;const img=document.createElement('img');img.src=src;img.alt=String(n.getAttribute('alt')||'Screenshot').slice(0,300);img.style.maxWidth='100%';img.style.height='auto';img.style.display='block';const w=parseFloat(n.style.width);img.style.width=(n.style.width.endsWith('%')&&Number.isFinite(w)?Math.max(10,Math.min(100,w)):80)+'%';const align=n.dataset.align;if(['left','center','right'].includes(align)){img.dataset.align=align;img.style.marginLeft=align==='left'?'0':'auto';img.style.marginRight=align==='right'?'0':'auto'}applyImageAppearance(img,appearanceFromImage(n));parent.append(img);return
 }if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','EMBED','LINK','META','IMG','VIDEO','AUDIO'].includes(n.tagName))return;
 if(!allowed.has(n.tagName)){for(const k of n.childNodes)add(k,parent);return}const e=document.createElement(n.tagName==='FONT'?'span':n.tagName.toLowerCase());const s=n.style;
 if(n.tagName==='A'&&!configureLink(e,n.getAttribute('href'))){for(const k of n.childNodes)add(k,parent);return}
 const f=n.tagName==='FONT'?n.getAttribute('face'):s.fontFamily;
 if(f){const first=f.split(',')[0].replace(/['"]/g,'').trim();if(fontName(first))e.style.fontFamily=NOTE_FONTS[first]}
 if(/^\d+(\.\d+)?px$/.test(s.fontSize))e.style.fontSize=sizeValue(parseFloat(s.fontSize))+'px';
 if(n.tagName==='FONT'&&n.hasAttribute('size'))e.style.fontSize=([12,14,16,18,24,32,48][Number(n.getAttribute('size'))-1]||16)+'px';
 const ink=colorValue(s.color||n.getAttribute('color'));if(ink)e.style.color=ink;const bg=colorValue(s.backgroundColor);if(bg)e.style.backgroundColor=bg;
 if(/^(bold|normal|[1-9]00)$/.test(s.fontWeight))e.style.fontWeight=s.fontWeight;
 if(['italic','normal'].includes(s.fontStyle))e.style.fontStyle=s.fontStyle;
 if(/^(underline|line-through|none|underline line-through)$/.test(s.textDecorationLine))e.style.textDecorationLine=s.textDecorationLine;
 if(['left','center','right','justify'].includes(s.textAlign))e.style.textAlign=s.textAlign;
 for(const k of n.childNodes)add(k,e);parent.append(e)
 }for(const n of tmp.content.childNodes)add(n,result);return result.innerHTML}
function noteFont(c){return fontName(c.font)||(c.style==='handwritten'?'Caveat':'Segoe UI')}
function noteSize(c){return sizeValue(c.fontSize||(c.style==='handwritten'?24:16))}
function noteMarkup(c){return c.richHtml!=null?safeRich(c.richHtml):safeRich(markdown(c.text||''))}
function importNote(base,x,sourceBook,idMap){return {...base,text:String(x.text||''),style:x.style==='handwritten'?'handwritten':'typed',font:fontName(x.font)||undefined,fontSize:x.fontSize?sizeValue(x.fontSize):undefined,...(typeof x.richHtml==='string'?{richHtml:idMap?remapRichLinks(x.richHtml,sourceBook,idMap):safeRich(x.richHtml)}:{})}}
function exportNote(c){return '<section style="font-family:'+esc(NOTE_FONTS[noteFont(c)])+';font-size:'+noteSize(c)+'px;line-height:1.6">'+noteMarkup(c)+'</section>'}
let embeddedFontCSS='',fontLicense='';fetch('/fonts/Caveat-OFL.txt').then(r=>r.ok?r.text():'').then(x=>fontLicense=x.replace(/\*\//g,'* /')).catch(()=>{});
const exportFontsReady=Promise.all(['Regular','Bold'].map(async weight=>{try{const res=await fetch('/fonts/Caveat-'+weight+'.ttf');if(!res.ok)return '';const blob=await res.blob();const url=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob)});return '@font-face{font-family:Caveat;src:url("'+url+'") format("truetype");font-weight:'+(weight==='Bold'?700:400)+';font-display:swap}'}catch{return ''}})).then(x=>embeddedFontCSS=x.join(''));
function exportFontCSS(){return embeddedFontCSS+(fontLicense?'/* '+fontLicense+' */':'')}
function textCell(c,cell,head,spacer){
 const body=el('div','rich-body'),toolbar=el('div','format-toolbar'),editor=el('div','rich-note note');editor.contentEditable='true';editor.setAttribute('role','textbox');editor.setAttribute('aria-label','Formatted note');editor.setAttribute('aria-multiline','true');editor.dataset.placeholder='Write your notes here…';editor.spellcheck=true;editor.innerHTML=noteMarkup(c);
 let lastRange=null,preview=false,selectedImage=null;
 const font=el('select','format-font');font.title='Font family — bundled Caveat and installed system fonts';for(const [name,f] of Object.entries(NOTE_FONTS)){const opt=el('option','',name);opt.value=name;opt.style.fontFamily=f;font.append(opt)}const currentFont=noteFont(c);if(!Array.from(font.options).some(o=>o.value===currentFont)){const o=el('option','',currentFont);o.value=currentFont;font.append(o)}font.value=currentFont;const customOption=el('option','','＋ Add installed font…');customOption.value='__custom__';font.append(customOption);
 const sizes=el('select','format-size');sizes.title='Font size (px)';for(const n of [...new Set([10,12,14,16,18,20,22,24,26,28,32,36,40,48,56,64,72,noteSize(c)])].sort((a,b)=>a-b)){const opt=el('option','',String(n)+' px');opt.value=n;sizes.append(opt)}sizes.value=noteSize(c);
 function applyBase(){editor.style.fontFamily=NOTE_FONTS[noteFont(c)];editor.style.fontSize=noteSize(c)+'px'}
 function capture(){const sel=getSelection();if(sel?.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))lastRange=sel.getRangeAt(0).cloneRange()}
 function restore(){const node=lastRange?.commonAncestorContainer,host=(node?.nodeType===1?node:node?.parentElement)?.closest('[data-note-copy]');(host&&editor.contains(host)?host:editor).focus();if(lastRange&&editor.contains(lastRange.commonAncestorContainer)){const sel=getSelection();sel.removeAllRanges();sel.addRange(lastRange)}}
 function save(){c.richHtml=safeRich(editor.innerHTML);c.text=editor.innerText||'';mark();if(readerMode)readerControls()}
 function command(cmd,value=null){restore();document.execCommand(cmd,false,value);capture();save()}
 function styleSelection(key,val){restore();const sel=getSelection();if(sel?.rangeCount&&!sel.isCollapsed&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode)){
   const range=sel.getRangeAt(0),span=document.createElement('span');span.style[key]=val;span.append(range.extractContents());range.insertNode(span);range.selectNodeContents(span);sel.removeAllRanges();sel.addRange(range);capture();save();return true
  }return false}
 const make=(t,cmd,v,title)=>{const b=button(t,()=>command(cmd,v),'fmt-button',title||t);b.addEventListener('pointerdown',e=>e.preventDefault());return b};
 font.onchange=()=>{if(font.value==='__custom__'){const n=addInstalledFont(prompt('Enter the exact family name of a font installed in Windows:',''));if(!n){font.value=noteFont(c);return}if(!Array.from(font.options).some(o=>o.value===n)){const o=el('option','',n);o.value=n;font.insertBefore(o,customOption)}font.value=n;try{const a=JSON.parse(localStorage.getItem('inklab-custom-fonts')||'[]');localStorage.setItem('inklab-custom-fonts',JSON.stringify([...new Set([...a,n])]))}catch{}}if(!styleSelection('fontFamily',NOTE_FONTS[font.value])){c.font=font.value;applyBase();mark()}};
 sizes.onchange=()=>{if(!styleSelection('fontSize',sizes.value+'px')){c.fontSize=Number(sizes.value);applyBase();mark()}};
 const block=el('select');block.title='Paragraph style';for(const [v,t] of [['p','Paragraph'],['h1','Heading 1'],['h2','Heading 2'],['h3','Heading 3'],['blockquote','Quote'],['pre','Code block']]){const o=el('option','',t);o.value=v;block.append(o)}block.onchange=()=>command('formatBlock',block.value);
 const ink=el('input');ink.type='color';ink.value='#29334d';ink.title='Text color';ink.onchange=()=>command('foreColor',ink.value);
 const high=el('input');high.type='color';high.value='#fff19f';high.title='Highlight color';high.onchange=()=>command('hiliteColor',high.value);
 const toggle=button('Preview',()=>{preview=!preview;editor.contentEditable=String(!preview);for(const copy of editor.querySelectorAll('[data-note-copy]'))copy.contentEditable=String(!preview);toolbar.hidden=preview;imageTools.hidden=preview||!selectedImage;toggle.textContent=preview?'Edit':'Preview';if(!preview)editor.focus()});head.insertBefore(toggle,spacer);
 const imageInput=el('input');imageInput.type='file';imageInput.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp';imageInput.hidden=true;
 const imageTools=el('div','note-image-tools');imageTools.hidden=true;
 const imageSize=el('input');imageSize.type='range';imageSize.min=10;imageSize.max=100;imageSize.value=80;imageSize.setAttribute('aria-label','Screenshot width percent');
 const imageAlt=el('input','note-image-alt');imageAlt.placeholder='Image description';imageAlt.setAttribute('aria-label','Screenshot description');
 function hydrateRow(row){
  const copies=row.querySelectorAll(':scope > [data-note-copy]');
  row.contentEditable='false';
  for(const copy of copies){copy.contentEditable=String(!preview);copy.tabIndex=0;copy.setAttribute('role','textbox');copy.setAttribute('aria-label','Explanation beside screenshot');copy.setAttribute('aria-multiline','true');copy.dataset.empty=String(!copy.innerText.trim()&&!copy.querySelector('img'))}
 }
 function focusCopy(copy){if(!copy||preview)return;copy.focus();const r=document.createRange();r.selectNodeContents(copy);r.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);capture()}
 function insertMediaRow(img,row,copy){
  const host=img.closest('[data-note-copy]')||editor;
  if(img.parentNode===host){img.replaceWith(row);row.prepend(img)}
  else{
   // Split only the containing block at the image, preserving text and
   // formatting on both sides instead of moving the surrounding paragraph.
   let top=img;while(top.parentNode!==host)top=top.parentNode;
   const r=document.createRange();r.setStartAfter(img);r.setEnd(top,top.childNodes.length);const tail=r.extractContents();
   img.remove();top.after(row);row.prepend(img);
   if(tail.childNodes.length){const suffix=top.cloneNode(false);suffix.removeAttribute('id');suffix.append(tail);row.after(suffix)}
  }
  row.append(copy);
  if(!row.nextSibling){const after=document.createElement('div');after.append(document.createElement('br'));row.after(after)}
 }
 function makeSide(img,side){
  let row=noteMediaRow(img),copies=row?[...row.querySelectorAll(':scope > [data-note-copy]')]:[];
  const previous=row?.dataset.noteMedia;
  if(!row){row=document.createElement('div');const copy=document.createElement('div');insertMediaRow(img,row,copy);copies=[copy]}
  if(side==='center'){
   if(copies.length===1){const empty=document.createElement('div');copies=previous==='right'?[copies[0],empty]:[empty,copies[0]]}
  }else if(copies.length>1){
   const keep=copies[0],other=copies[1];if(other.childNodes.length&&other.innerText.trim()){if(keep.childNodes.length)keep.append(document.createElement('br'));while(other.firstChild)keep.append(other.firstChild)}copies=[keep];
  }
  noteMediaStyle(row,img,copies,side);hydrateRow(row);return side==='center'?copies[0]:copies[0]
 }
 function ungroupImage(img,remove=false){
  const row=noteMediaRow(img);if(!row){if(remove)img.remove();return}
  const copies=[...row.querySelectorAll(':scope > [data-note-copy]')],blocks=[];
  for(const copy of copies){const explanation=document.createElement('div');while(copy.firstChild)explanation.append(copy.firstChild);if(explanation.childNodes.length)blocks.push(explanation)}
  if(remove)row.replaceWith(...blocks);else row.replaceWith(img,...blocks);
 }
 function selectImage(img){
  selectedImage=img&&editor.contains(img)?img:null;imageTools.hidden=!selectedImage||preview;if(!selectedImage)return;
  imageSize.max=noteMediaRow(selectedImage)?.dataset.noteMedia==='center'?65:noteMediaRow(selectedImage)?80:100;imageSize.value=noteImageWidth(selectedImage,Number(imageSize.max));imageAlt.value=selectedImage.alt||'';imageMode.value=appearanceFromImage(selectedImage).mode;
 }
 function alignImage(align){
  if(!selectedImage)return;const img=selectedImage;
  if(align==='center'&&noteImageWidth(img)>60)img.style.width='45%';
  else if(!noteMediaRow(img)&&noteImageWidth(img)>75)img.style.width='55%';
  const copy=makeSide(img,align);selectImage(img);save();focusCopy(copy)
 }
 const imageMode=appearanceSelect({});
 imageMode.onchange=()=>{if(selectedImage){const a=appearanceFromImage(selectedImage);a.mode=imageMode.value;applyImageAppearance(selectedImage,a);save()}};
 const night=button('◐ Night',()=>{if(selectedImage){applyImageAppearance(selectedImage,imageModeToggle(appearanceFromImage(selectedImage)));imageMode.value=appearanceFromImage(selectedImage).mode;save()}},'','Toggle night-page appearance for this screenshot');
 const editPic=button('Edit image…',()=>{if(!selectedImage)return;const img=selectedImage;editMedia(img.src,appearanceFromImage(img),result=>{if(!editor.contains(img))throw Error('The image has been removed.');if(result.src!==img.src)screenshotFits(result.src);img.src=result.src;applyImageAppearance(img,result.appearance);selectImage(img);save()})});
 imageSize.oninput=()=>{if(selectedImage){selectedImage.style.width=imageSize.value+'%';save()}};
 imageAlt.oninput=()=>{if(selectedImage){selectedImage.alt=imageAlt.value;save()}};
 imageTools.append(el('span','','Screenshot'),imageSize,button('Left',()=>alignImage('left'),'','Image left, explanation right'),button('Center',()=>alignImage('center'),'','Image centered with editable text on both sides'),button('Right',()=>alignImage('right'),'','Image right, explanation left'),imageAlt,imageMode,night,editPic,button('Full width',()=>{if(!selectedImage)return;const img=selectedImage;ungroupImage(img);img.dataset.align='center';img.style.maxWidth='100%';img.style.width='100%';img.style.flex='';img.style.margin='8px auto';selectImage(img);save()},'','Center image alone at full width'),button('Annotate in drawing',()=>{if(!selectedImage)return;const src=screenshotData(selectedImage.src);if(!src)return;try{screenshotFits(src);const shape=screenshotShape(src,selectedImage.naturalWidth||800,selectedImage.naturalHeight||400);shape.appearance=appearanceFromImage(selectedImage);const d={id:uid(),type:'draw',paper:'blank',paperColor:'#ffffff',height:Math.max(320,Math.ceil(shape.pts[1][1]+35)),shapes:[shape]};if(c.problemId)d.problemId=c.problemId;book.cells.splice(book.cells.indexOf(c)+1,0,d);mark();renderCells();updateMeta();document.getElementById('cell-'+d.id)?.scrollIntoView({behavior:'smooth',block:'center'})}catch(e){toast(e.message)}}),button('Remove image',()=>{if(selectedImage){ungroupImage(selectedImage,true);selectImage(null);save()}}));
 // Upgrade previously aligned screenshots in this note, on render. The next
 // edit saves the new layout; the original image and surrounding text stay intact.
 for(const row of editor.querySelectorAll('[data-note-media]'))hydrateRow(row);
 for(const img of [...editor.querySelectorAll('img[data-align=left],img[data-align=right]')])if(!noteMediaRow(img))makeSide(img,img.dataset.align);
 async function addScreenshot(file){if(!file)return;const range=lastRange?.cloneRange();try{const data=await screenshotFile(file);if(!editor.isConnected||!book?.cells.includes(c))return;screenshotFits(data.src);if(range&&editor.contains(range.commonAncestorContainer))lastRange=range;restore();const sel=getSelection();const r=sel?.rangeCount&&editor.contains(sel.anchorNode)?sel.getRangeAt(0):null;const img=el('img');img.src=data.src;img.alt='Screenshot';img.style.cssText='display:block;width:80%;max-width:100%;height:auto';const br=el('br');if(r){r.deleteContents();r.insertNode(br);r.insertNode(img);r.setStartAfter(br);r.collapse(true);sel.removeAllRanges();sel.addRange(r)}else{editor.append(img,br)}capture();save();selectImage(img)}catch(e){toast(e.message)}}
 imageInput.onchange=()=>{const file=imageInput.files[0];imageInput.value='';addScreenshot(file)};
 const addImage=button('＋ Screenshot',()=>{capture();imageInput.click()},'fmt-button','Insert screenshot or paste an image with Ctrl+V');
 function insertNoteLink(){
  capture();const target=lastRange?.cloneRange(),picked=target?.toString()||'',body=popup('Insert clickable link'),url=field('Paste local cell link or web URL',''),label=field('Display text',picked);
  body.append(url,label,button('Insert link',()=>{const href=safeNotebookHref(url.value);if(!href)return toast('Enter a valid local cell or HTTP(S) link.');$('#advancedDialog').close();lastRange=target;restore();const a=el('a','',label.value||href);configureLink(a,href);document.execCommand('insertHTML',false,a.outerHTML);capture();save()},'primary'));url.focus()
 }
 function insertNoteTable(){capture();const r=lastRange?.cloneRange(),body=popup('Insert table'),rows=field('Rows','3','number'),columns=field('Columns','3','number');rows.min=1;rows.max=20;columns.min=1;columns.max=10;body.append(plusRow(plusField('Rows',rows),plusField('Columns',columns)),button('Insert table',()=>{const nr=Math.max(1,Math.min(20,Number(rows.value)||3)),nc=Math.max(1,Math.min(10,Number(columns.value)||3));const t=el('table');for(let i=0;i<nr;i++){const tr=el('tr');for(let j=0;j<nc;j++)tr.append(el(i===0?'th':'td','',i===0?'Heading '+(j+1):' '));t.append(tr)}$('#advancedDialog').close();lastRange=r;restore();document.execCommand('insertHTML',false,t.outerHTML+'<p><br></p>');capture();save()},'primary'))}
 const linkBtn=button('🔗 Link',insertNoteLink,'fmt-button','Insert a clickable cell reference or web link');linkBtn.addEventListener('pointerdown',e=>e.preventDefault());
 const md=button('Markdown…',()=>{const raw=prompt('Replace this note with Markdown? Current formatting will be reset.',c.text||'');if(raw===null)return;editor.innerHTML=safeRich(markdown(raw));save()},'fmt-button');md.title='Convert Markdown text into formatted notes';
 toolbar.append(font,sizes,block,make('B','bold',null,'Bold · Ctrl+B'),make('I','italic',null,'Italic · Ctrl+I'),make('U','underline',null,'Underline · Ctrl+U'),make('S','strikeThrough',null,'Strikethrough'),el('span','fmt-divider'),ink,high,make('≡','justifyLeft',null,'Align left'),make('≣','justifyCenter',null,'Align center'),make('≡→','justifyRight',null,'Align right'),make('• List','insertUnorderedList'),make('1. List','insertOrderedList'),make('X²','superscript'),make('X₂','subscript'),make('Tx','removeFormat',null,'Clear formatting'),linkBtn,button('Table',insertNoteTable,'fmt-button'),md,addImage,imageInput);
 editor.addEventListener('input',e=>{const copy=e.target.closest?.('[data-note-copy]');if(copy)copy.dataset.empty=String(!copy.innerText.trim()&&!copy.querySelector('img'));capture();save()});editor.addEventListener('keyup',capture);editor.addEventListener('pointerup',capture);editor.addEventListener('focusout',capture);
 editor.addEventListener('paste',e=>{e.preventDefault();const picture=clipboardImage(e.clipboardData);if(picture){capture();addScreenshot(picture);return}const raw=e.clipboardData?.getData('text/plain')||'';const href=raw.trim()===raw&& !/\s/.test(raw)?safeNotebookHref(raw):'';if(href){const a=el('a','',raw);configureLink(a,href);document.execCommand('insertHTML',false,a.outerHTML+' ')}else document.execCommand('insertText',false,raw);capture();save()});
 editor.addEventListener('drop',e=>{e.preventDefault();const picture=clipboardImage(e.dataTransfer);if(picture){capture();addScreenshot(picture)}});editor.addEventListener('dragover',e=>{if([...e.dataTransfer.items].some(i=>i.type.startsWith('image/')))e.preventDefault()});editor.addEventListener('click',e=>{if(e.target.tagName==='IMG')selectImage(e.target);else if(!e.target.closest('[data-note-copy]'))selectImage(null)});
 editor.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();insertNoteLink()}else if(e.key==='Escape'){e.preventDefault();toggle.click()}});
 body.append(toolbar,imageTools,editor);cell.append(body);applyBase();
}
function lineSpan(value,start,end){const a=start===0?0:value.lastIndexOf('\n',start-1)+1;const probe=end>start&&value[end-1]==='\n'?end-1:end;let b=value.indexOf('\n',probe);if(b<0)b=value.length;return [a,b]}
function codeTransform(value,start,end,action,lang='java'){
 const [a,b]=lineSpan(value,start,end),chunk=value.slice(a,b),before=value.slice(0,a),after=value.slice(b),lines=chunk.split('\n'),sel=(v,s,e)=>({value:v,start:s,end:e});
 if(action==='selectLine'){const e=b<value.length?b+1:b;return sel(value,a,e)}
 if(action==='duplicateDown'){const v=before+chunk+'\n'+chunk+after,shift=chunk.length+1;return sel(v,start+shift,end+shift)}
 if(action==='duplicateUp')return sel(before+chunk+'\n'+chunk+after,start,end);
 if(action==='deleteLine'){if(b<value.length)return sel(before+value.slice(b+1),a,a);if(a>0)return sel(value.slice(0,a-1),a-1,a-1);return sel('',0,0)}
 if(action==='moveUp'){if(a===0)return sel(value,start,end);const p=value.lastIndexOf('\n',a-2)+1;const prev=value.slice(p,a-1);return sel(value.slice(0,p)+chunk+'\n'+prev+after,start-(prev.length+1),end-(prev.length+1))}
 if(action==='moveDown'){if(b===value.length)return sel(value,start,end);let n=value.indexOf('\n',b+1);if(n<0)n=value.length;const next=value.slice(b+1,n);return sel(before+next+'\n'+chunk+value.slice(n),start+next.length+1,end+next.length+1)}
 if(['indent','unindent','comment','uncomment','toggleComment'].includes(action)){
  const prefix=['python','powershell'].includes(lang)?'# ':lang==='sql'?'-- ':lang==='html'?'<!-- ':'// ';
  const isHtml=lang==='html',commented=l=>isHtml?/^\s*<!--.*-->\s*$/.test(l):l.trimStart().startsWith(prefix.trim()),all=lines.filter(l=>l.trim()).every(commented);
  let output=lines.map(l=>{if(action==='indent')return '    '+l;if(action==='unindent')return l.replace(/^( {1,4}|\t)/,'');if(action==='uncomment'||action==='toggleComment'&&all){if(isHtml)return l.replace(/^(\s*)<!-- ?(.*?) ?-->\s*$/,'$1$2');const ws=l.match(/^\s*/)[0],rest=l.slice(ws.length),token=prefix.trim();return rest.startsWith(token)?ws+rest.slice(token.length).replace(/^ /,''):l}if(!l.trim())return l;const ws=l.match(/^\s*/)[0];return ws+prefix+l.slice(ws.length)+(isHtml?' -->':'')}).join('\n');
  if(start===end&&['indent','unindent'].includes(action)){
   const removed=lines[0].length-output.split('\n')[0].length,position=Math.max(a,start-removed);
   return sel(before+output+after,position,position)
  }
  return sel(before+output+after,a,a+output.length)
 }
 return sel(value,start,end)
}
// Python indentation is based on the incomplete logical statement, not just
// the final character of the current physical line. Never reformat pasted code.
const PY_INDENT=4;
function pyLineStart(v,p){return p<=0?0:v.lastIndexOf('\n',p-1)+1}
function pyIndent(s){return (s.match(/^[ \t]*/)||[''])[0]}
function pyColumns(s){let col=0;for(const x of s)col=x==='\t'?col+PY_INDENT-col%PY_INDENT:col+1;return col}
function pyOutdent(s){const width=pyColumns(s);if(!width)return '';const target=Math.floor((width-1)/PY_INDENT)*PY_INDENT;let i=s.length;while(i>0&&pyColumns(s.slice(0,i))>target)i--;return s.slice(0,i)}
function pyState(v,end){
 let quote='',comment=false,stack=[],logical='',logicalStart=0,lineStart=0;
 const pairs={'(':')','[':']','{':'}'},closed=new Set(Object.values(pairs));
 for(let i=0;i<end;i++){
  const ch=v[i];
  if(ch==='\n'){
   comment=false;
   if(quote.length===1)quote='';
   if(!quote&&!stack.length&&!logical.trimEnd().endsWith('\\')){logical='';logicalStart=i+1}
   else logical+=' ';
   lineStart=i+1;continue
  }
  if(comment)continue;
  if(quote){
   if(ch==='\\'&&i+1<end){if(v[i+1]!=='\n')i++;continue}
   if(v.startsWith(quote,i)&&i+quote.length<=end){i+=quote.length-1;quote=''}
   continue
  }
  if(ch==='#'){comment=true;continue}
  if(ch==='"'||ch==="'"){
   quote=v.startsWith(ch.repeat(3),i)&&i+3<=end?ch.repeat(3):ch;
   logical+='S';i+=quote.length-1;continue
  }
  if(pairs[ch])stack.push({ch,close:pairs[ch],at:i,lineStart});
  else if(closed.has(ch)&&stack.at(-1)?.close===ch)stack.pop();
  logical+=ch
 }
 return {quote,comment,stack,logical,logicalStart,lineStart}
}
function pyBlockHeader(s){return /^\s*(?:(?:async\s+)?(?:def|for|with)\b|(?:class|if|elif|else|while|try|except|finally|match|case)\b)[\s\S]*:\s*$/.test(s)}
function pyReplace(value,start,end,insert,caret=insert.length){return {value:value.slice(0,start)+insert+value.slice(end),start:start+caret,end:start+caret}}
function pythonNewline(value,start,end=start){
 const lineStart=pyLineStart(value,start),left=value.slice(lineStart,start),leading=pyIndent(left),state=pyState(value,start);
 const logicalIndent=pyIndent(value.slice(state.logicalStart,value.indexOf('\n',state.logicalStart)<0?value.length:value.indexOf('\n',state.logicalStart)));
 let indent=leading;
 if(!state.quote&&state.stack.length){
  const open=state.stack.at(-1),beforeOpen=value.slice(open.lineStart,open.at),base=pyIndent(beforeOpen);
  const sameLine=value.slice(open.at+1,Math.min(start,(value.indexOf('\n',open.at)<0?start:value.indexOf('\n',open.at))));
  const first=sameLine.search(/[^ \t]/);
  // Align under the first argument when there is one, otherwise use a hanging indent.
  if(first>=0&&sameLine[first]!=='#')indent=' '.repeat(pyColumns(beforeOpen)+1+pyColumns(sameLine.slice(0,first)));
  else if(open.lineStart!==lineStart&&pyColumns(leading)>pyColumns(base))indent=leading;
  else indent=base+' '.repeat(PY_INDENT);
  // Auto-paired (), [] and {}: split the empty pair and place its closer on the base line.
  if(start===end&&open.at===start-1&&value[start]===open.close){
   const insert='\n'+indent+'\n'+base;return pyReplace(value,start,end,insert,1+indent.length)
  }
 }else if(!state.quote&&pyBlockHeader(state.logical)){
  indent=logicalIndent+' '.repeat(PY_INDENT)
 }else if(!state.quote&&state.logical.trimEnd().endsWith('\\')){
  indent=pyColumns(leading)>pyColumns(logicalIndent)?leading:logicalIndent+' '.repeat(PY_INDENT)
 }else if(!state.quote&&state.logicalStart!==lineStart&&state.logical.trim()){
  // A multiline logical statement has ended: return to its original indentation.
  indent=logicalIndent
 }
 return pyReplace(value,start,end,'\n'+indent)
}
function pythonTab(value,start,end=start,reverse=false){
 const at=pyLineStart(value,start),prefix=value.slice(at,start);
 if(reverse){
  if(start!==end)return codeTransform(value,start,end,'unindent','python');
  const firstLine=value.slice(at,value.indexOf('\n',at)<0?value.length:value.indexOf('\n',at)),indent=pyIndent(firstLine),newIndent=pyOutdent(indent),removed=indent.length-newIndent.length;
  if(!removed)return {value,start,end};
  const pos=start<=at+indent.length?at+Math.min(start-at,newIndent.length):start-removed;
  return {value:value.slice(0,at)+newIndent+value.slice(at+indent.length),start:pos,end:pos}
 }
 if(start!==end)return codeTransform(value,start,end,'indent','python');
 return pyReplace(value,start,end,' '.repeat(PY_INDENT-pyColumns(prefix)%PY_INDENT))
}
function pythonBackspace(value,start,end=start){
 if(start!==end)return null;
 const at=pyLineStart(value,start),left=value.slice(at,start);
 if(!left||!/^\s+$/.test(left)||!/^[ \t]+$/.test(left))return null;
 const indent=pyOutdent(left);
 return pyReplace(value,at,start,indent)
}
// When a clause is typed one indentation level too deep, line it up with
// its nearest compatible preceding header. Respect already aligned clauses.
function pythonClauseColon(value,start,end=start){
 if(start!==end)return null;
 const at=pyLineStart(value,start),left=value.slice(at,start),leading=pyIndent(left),width=pyColumns(leading),trim=left.trim();
 const clause=trim.match(/^(elif\b.+|else|except(?:\*?(?:\s+.+)?)?|finally|case\b.+)$/);
 if(!clause||!width||!/^\s*(?:#.*)?$/.test(value.slice(start,value.indexOf('\n',start)<0?value.length:value.indexOf('\n',start))))return null;
 const state=pyState(value,start);if(state.quote||state.stack.length||state.comment)return null;
 const kind=trim.match(/^\w+/)[0],allowed=kind==='elif'?['if','elif']:kind==='else'?['if','elif','for','while','try','except']:kind==='except'?['try','except']:kind==='finally'?['try','except','else']:['case','match'];
 const lines=value.slice(0,at).split('\n');let target=null;
 for(let i=lines.length-1;i>=0;i--){
  const line=lines[i],st=line.trim();if(!st||st.startsWith('#'))continue;
  const ind=pyIndent(line),w=pyColumns(ind);if(w>width)continue;
  const p=pyState(line,line.length);const head=p.logical.trim().match(/^(?:(?:async\s+)?)([A-Za-z]+)\b/);
  if(head&&pyBlockHeader(p.logical)&&allowed.includes(head[1])){
   const candidate=head[1]==='match'&&kind==='case'?ind+' '.repeat(PY_INDENT):ind;
   if(pyColumns(candidate)<=width)target=candidate;
   break
  }
  if(w<width&&!(head&&pyBlockHeader(p.logical)))break
 }
 if(target===null||pyColumns(target)>=width)return null;
 return pyReplace(value,at,start,target+left.slice(leading.length)+':')
}
function keyboardEditor(editor,c){
 const history=[{value:editor.value,start:0,end:0}];let cursor=0,restoring=false,chord=0;
 const push=()=>{if(restoring)return;const st={value:editor.value,start:editor.selectionStart,end:editor.selectionEnd};if(st.value===history[cursor].value)return;history.splice(cursor+1);history.push(st);if(history.length>100)history.shift();cursor=history.length-1};
 editor.addEventListener('input',push);
 function set(st){editor.value=st.value;editor.setSelectionRange(st.start,st.end);editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus()}
 function change(action){set(codeTransform(editor.value,editor.selectionStart,editor.selectionEnd,action,c.lang))}
 function find(term,from){let i=editor.value.indexOf(term,from);if(i<0)i=editor.value.indexOf(term);if(i>=0){editor.setSelectionRange(i,i+term.length);editor.focus();return true}return false}
 editor.addEventListener('keydown',e=>{
  if(editor.inklabCompletionKey?.(e))return;
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey,s=editor.selectionStart,en=editor.selectionEnd;let action=null;
  if(e.altKey&&!ctrl&&['arrowup','arrowdown'].includes(k))action=e.shiftKey?(k==='arrowup'?'duplicateUp':'duplicateDown'):(k==='arrowup'?'moveUp':'moveDown');
  else if(ctrl&&k==='l')action='selectLine';else if(ctrl&&e.shiftKey&&k==='k')action='deleteLine';
  else if(ctrl&&k==='/')action='toggleComment';else if(ctrl&&k===']')action='indent';else if(ctrl&&k==='[')action='unindent';
  else if(k==='tab'&&c.lang==='python'&&!ctrl&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();set(pythonTab(editor.value,s,en,e.shiftKey));return}
  else if(k==='tab'){if(e.shiftKey)action='unindent';else if(s!==en)action='indent';else{e.preventDefault();e.stopImmediatePropagation();const v=editor.value;set({value:v.slice(0,s)+'    '+v.slice(en),start:s+4,end:s+4});return}}
  if(action){e.preventDefault();e.stopImmediatePropagation();change(action);return}
  if(ctrl&&k==='k'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();chord=Date.now();toast('Ctrl+K: press Ctrl+C to comment, Ctrl+U to uncomment');return}
  if(ctrl&&Date.now()-chord<2500&&['c','u'].includes(k)){chord=0;e.preventDefault();e.stopImmediatePropagation();change(k==='c'?'comment':'uncomment');return}
  if(ctrl&&(k==='z'||k==='y')){e.preventDefault();e.stopImmediatePropagation();const redo=k==='y'||e.shiftKey;const nxt=cursor+(redo?1:-1);if(nxt>=0&&nxt<history.length){cursor=nxt;restoring=true;set(history[cursor]);restoring=false}return}
  if(ctrl&&k==='d'){e.preventDefault();e.stopImmediatePropagation();let word=editor.value.slice(s,en);if(!word){let left=s,right=s;while(left>0&&/[\w$]/.test(editor.value[left-1]))left--;while(right<editor.value.length&&/[\w$]/.test(editor.value[right]))right++;editor.setSelectionRange(left,right)}else if(!find(word,en))toast('No matching occurrence');return}
  if(ctrl&&['f','h'].includes(k)&&!e.shiftKey&&typeof codeFindDialog==='function'){e.preventDefault();e.stopImmediatePropagation();codeFindDialog(c,editor);return}
  if(ctrl&&['f','h','g'].includes(k)&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();if(k==='g'){const n=Number(prompt('Go to line number:','1'));if(n>=1){const arr=editor.value.split('\n');const pos=arr.slice(0,Math.min(n-1,arr.length-1)).reduce((a,l)=>a+l.length+1,0);editor.setSelectionRange(pos,pos)}return}const term=prompt(k==='f'?'Find in this code cell:':'Find text to replace:',editor.value.slice(s,en));if(!term)return;if(k==='f'){if(!find(term,en))toast('Not found');return}const rep=prompt('Replace every occurrence with:','');if(rep!==null){const v=editor.value.split(term).join(rep);set({value:v,start:0,end:0})}return}
  if(!ctrl&&!e.altKey&&!e.isComposing&&c.lang==='python'){
   let edit=null;
   if(k==='backspace')edit=pythonBackspace(editor.value,s,en);
   else if(e.key===':')edit=pythonClauseColon(editor.value,s,en);
   else if(k==='enter'&&!e.shiftKey)edit=pythonNewline(editor.value,s,en);
   if(edit){e.preventDefault();e.stopImmediatePropagation();set(edit);return}
  }
  if(!ctrl&&!e.altKey&&!e.isComposing){
   const pairs={'(':')','[':']','{':'}','"':'"',"'":"'"},v=editor.value,prev=v[s-1],next=v[en];
   if(s===en&&[')',']','}','"',"'"].includes(e.key)&&next===e.key){e.preventDefault();e.stopImmediatePropagation();editor.setSelectionRange(s+1,s+1);return}
   if(Object.hasOwn(pairs,e.key)&&(!(e.key==='"'||e.key==="'")||s!==en||!/[\w]/.test(prev||''))){e.preventDefault();e.stopImmediatePropagation();const selection=v.slice(s,en);set({value:v.slice(0,s)+e.key+selection+pairs[e.key]+v.slice(en),start:s+1,end:en+1});return}
   if(k==='backspace'&&s===en&&prev&&pairs[prev]===next){e.preventDefault();e.stopImmediatePropagation();set({value:v.slice(0,s-1)+v.slice(s+1),start:s-1,end:s-1});return}
  }
  if(k==='enter'&&!ctrl&&!e.shiftKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();const start=editor.value.lastIndexOf('\n',s-1)+1;const line=editor.value.slice(start,s);let indent=(line.match(/^\s*/)||[''])[0];if(/[{: ]$/.test(line.trimEnd())&&/[{:]/.test(line.trimEnd().at(-1)))indent+='    ';const insert='\n'+indent;set({value:editor.value.slice(0,s)+insert+editor.value.slice(en),start:s+insert.length,end:s+insert.length})}
 },true)
}
const baseEnhance=enhanceEditor;
enhanceEditor=function(editor,host,c){baseEnhance(editor,host,c);keyboardEditor(editor,c)};
const shortcutRows=[['Alt+Shift+↓ / ↑','Duplicate current line or selected lines'],['Alt+↓ / ↑','Move lines down or up'],['Ctrl+L / Ctrl+Alt+L','Select complete line(s)'],['Ctrl+Shift+K','Delete selected lines'],['Ctrl+/','Toggle comments'],['Ctrl+K, Ctrl+C / Ctrl+U','Comment / uncomment lines'],['Tab / Shift+Tab','Indent / unindent'],['Ctrl+] / Ctrl+[','Indent / unindent'],['Ctrl+D','Select word / jump to next match (one selection)'],['Ctrl+F','Find in code cell'],['Ctrl+H','Replace all in code cell'],['Ctrl+G','Go to line'],['Ctrl+Space','Open language-specific suggestions'],['↑ / ↓ then Tab or Enter','Choose and insert a suggestion'],['( [ { “','Auto-close bracket / quote'],['Ctrl+Z / Ctrl+Y','Undo / redo code edits'],['Ctrl+Enter','Run code cell without adding another'],['Shift+Enter','Run code cell and insert a new code cell immediately below'],['Ctrl+S','Save notebook locally'],['Ctrl+Shift+S','Save As (choose location)'],['Ctrl+Shift+F','Search across notebooks']];
$('#shortcutsBtn').onclick=()=>{const b=popup('Keyboard shortcuts');b.append(el('p','adv-caption','Common VS Code-style actions are available inside code cells. Browser/OS-reserved keys and full multi-cursor behavior are not reproduced.'));for(const [key,desc] of shortcutRows){const row=el('div','shortcut-row');row.append(el('kbd','',key),el('span','',desc));b.append(row)}};
function saveFileName(ext){return ((book?.title||'notebook').replace(/[^a-zA-Z0-9 _-]/g,'_').slice(0,80)||'notebook')+ext}
async function saveAs(kind='json'){
 if(!book)return;$('#saveAsMenu').hidden=true;if(kind==='json'&&typeof explorerPicker==='function'){return explorerPicker('save_as')}const ext=kind==='html'?'.html':'.inklab.json',name=saveFileName(ext),text=kind==='html'?exportHtml():JSON.stringify(book,null,2),mime=kind==='html'?'text/html':'application/json';
 if(typeof window.showSaveFilePicker==='function'){
  try{const handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:kind==='html'?'HTML web page':'InkLab notebook',accept:{[mime]:[kind==='html'?'.html':'.json']}}]});const stream=await handle.createWritable();await stream.write(new Blob([text],{type:mime}));await stream.close();toast('Saved as '+handle.name);await persist();return}catch(e){if(e.name==='AbortError')return;/* fall through to native chooser if blocked */}
 }
 try{const r=await api('/api/save-as',{kind,name,content:text});if(r.saved){toast('Saved to your chosen location');await persist()}return}catch(e){toast('Save picker unavailable; enable Ask where to save in browser downloads.');download(name,text,mime)}
}
$('#saveAsBtn').onclick=()=>$('#saveAsMenu').hidden=!$('#saveAsMenu').hidden;
$('#saveAsJson').onclick=()=>saveAs('json');$('#saveAsHtml').onclick=()=>saveAs('html');$('#saveAsPdf').onclick=()=>{$('#saveAsMenu').hidden=true;document.querySelector('[data-export="print"]').click()};
document.addEventListener('click',e=>{if(!e.target.closest('#saveAsBtn')&&!e.target.closest('#saveAsMenu'))$('#saveAsMenu').hidden=true});
document.addEventListener('keydown',e=>{if(document.body.classList.contains('pdf-studio-open'))return;if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopPropagation();saveAs('json')}else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();$('#globalSearch').click()}},true);
