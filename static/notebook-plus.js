'use strict';
// Offline notebook tools. Appearance is metadata, not an irreversible filter.
const IMAGE_MODES={original:'Original',night:'Night page',gray:'Grayscale',reading:'Warm paper',contrast:'High contrast'};
function cleanAppearance(value){
 const a=value&&typeof value==='object'?value:{};
 const limit=(x,min,max,def)=>Number.isFinite(Number(x))&&x!=null?Math.min(max,Math.max(min,Number(x))):def;
 return {mode:Object.hasOwn(IMAGE_MODES,a.mode)?a.mode:'original',brightness:limit(a.brightness,50,150,100),contrast:limit(a.contrast,50,200,100)};
}
function imageFilter(value){
 const a=cleanAppearance(value),base={original:'',night:'invert(1) hue-rotate(180deg)',gray:'grayscale(1)',reading:'sepia(.38) saturate(.85)',contrast:'grayscale(1) contrast(1.5)'}[a.mode];
 return [base,a.brightness!==100?'brightness('+a.brightness/100+')':'',a.contrast!==100?'contrast('+a.contrast/100+')':''].filter(Boolean).join(' ')||'none';
}
function appearanceFromImage(img){return cleanAppearance({mode:img.dataset.imageMode,brightness:img.dataset.brightness,contrast:img.dataset.contrast})}
function applyImageAppearance(img,value){const a=cleanAppearance(value);img.dataset.imageMode=a.mode;img.dataset.brightness=String(a.brightness);img.dataset.contrast=String(a.contrast);img.style.filter=imageFilter(a);return img}
function cleanImageWidth(value){return Math.min(100,Math.max(10,Number(value)||100))}
function appearanceSelect(value){
 const s=el('select','media-mode');s.title='Image appearance';s.setAttribute('aria-label','Image appearance');
 for(const [key,name] of Object.entries(IMAGE_MODES)){const o=el('option','',name);o.value=key;s.append(o)}
 s.value=cleanAppearance(value).mode;return s
}
function imageModeToggle(a){const v=cleanAppearance(a);v.mode=v.mode==='night'?'original':'night';return v}
function drawStyledImage(ctx,img,args,appearance){ctx.save();ctx.filter=imageFilter(appearance);ctx.drawImage(img,...args);ctx.restore()}
function plusField(name,control){const l=el('label','plus-field');l.append(el('span','',name),control);return l}
function plusRow(...args){const r=el('div','plus-row');r.append(...args);return r}
function rangeControl(min,max,value,label,step=1){const n=el('input');n.type='range';n.min=min;n.max=max;n.step=step;n.value=value;n.setAttribute('aria-label',label);return n}
function imageToCanvas(src,appearance,cb){
 const i=new Image();i.src=src;i.decode().then(()=>{const cv=el('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;drawStyledImage(cv.getContext('2d'),i,[0,0,cv.width,cv.height],appearance);cb(cv)}).catch(()=>toast('Image could not be decoded.'))
}
async function downloadMedia(src,appearance,name='inklab-image.png'){
 if(!safeImage(src))return toast('Choose an image first.');
 imageToCanvas(src,appearance,cv=>{const a=el('a');a.href=cv.toDataURL('image/png');a.download=name;a.click()})
}
// Common editor for note screenshots, drawing image objects, and standalone images.
// Crop & rotate are opt-in and committed only when Apply is selected.
function editMedia(src,appearance,onApply,allowGeometry=true){
 if(!safeImage(src))return toast('Choose an image first.');
 const body=popup('Image editor'),state=cleanAppearance(appearance),frame=el('div','media-preview-frame'),cv=el('canvas','media-preview'),img=new Image();
 const mode=appearanceSelect(state),brightness=rangeControl(50,150,state.brightness,'Image brightness'),contrast=rangeControl(50,200,state.contrast,'Image contrast');
 let rotation=0,flip=false,loaded=false;const crop={};for(const k of ['Left','Right','Top','Bottom'])crop[k]=rangeControl(0,45,0,'Crop '+k+' (%)');
 const status=el('p','plus-muted','Loading image…'),apply=button('Apply image changes',commit,'primary');apply.disabled=true;
 function reset(){mode.value='original';brightness.value=contrast.value='100';rotation=0;flip=false;Object.values(crop).forEach(x=>x.value=0);paint()}
 function geometry(){
  const x=Math.round(img.naturalWidth*Number(crop.Left.value)/100),y=Math.round(img.naturalHeight*Number(crop.Top.value)/100),w=Math.max(1,img.naturalWidth-x-Math.round(img.naturalWidth*Number(crop.Right.value)/100)),h=Math.max(1,img.naturalHeight-y-Math.round(img.naturalHeight*Number(crop.Bottom.value)/100));
  const odd=rotation%180!==0;return {x,y,w,h,width:odd?h:w,height:odd?w:h}
 }
 function paint(){
  if(!loaded)return;
  const g=geometry(),scale=Math.min(1,850/g.width,510/g.height);cv.width=Math.max(1,Math.round(g.width*scale));cv.height=Math.max(1,Math.round(g.height*scale));
  render(cv,g,scale,true);status.textContent=g.width+' × '+g.height+' px · '+rotation+'°'+(flip?' · Mirrored':'')+' · '+IMAGE_MODES[mode.value];
 }
 function render(canvas,g,scale,filtered){
  const ctx=canvas.getContext('2d');ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/180);ctx.scale(flip?-1:1,1);
  if(filtered)ctx.filter=imageFilter({mode:mode.value,brightness:brightness.value,contrast:contrast.value});
  ctx.drawImage(img,g.x,g.y,g.w,g.h,-g.w*scale/2,-g.h*scale/2,g.w*scale,g.h*scale);ctx.restore();
 }
 function commit(){
  if(!loaded)return;apply.disabled=true;
  try{
   const g=geometry(),changed=!!rotation||flip||Object.values(crop).some(x=>Number(x.value)>0);
   let out=src;
   if(changed){const temp=el('canvas'),scale=Math.min(1,2200/Math.max(g.width,g.height));temp.width=Math.max(1,Math.round(g.width*scale));temp.height=Math.max(1,Math.round(g.height*scale));render(temp,g,scale,false);out=temp.toDataURL('image/png');if(out.length>2500000)out=temp.toDataURL('image/webp',.88);if(!screenshotData(out))throw Error('Edited image is too large. Reduce crop size.');}
   onApply({src:out,appearance:cleanAppearance({mode:mode.value,brightness:brightness.value,contrast:contrast.value}),width:g.width,height:g.height,geometryChanged:changed});
   $('#advancedDialog').close();
  }catch(e){status.textContent=e.message;apply.disabled=false}
 }
 frame.append(cv);body.append(frame,plusRow(plusField('Appearance',mode),plusField('Brightness',brightness),plusField('Contrast',contrast)));
 if(allowGeometry)body.append(plusRow(button('↶ Rotate left',()=>{rotation=(rotation+270)%360;paint()}),button('↷ Rotate right',()=>{rotation=(rotation+90)%360;paint()}),button('Flip horizontally',()=>{flip=!flip;paint()}),button('Reset',reset)),el('h4','','Crop edges (%)'),plusRow(...Object.entries(crop).map(([label,control])=>plusField(label,control))));
 else body.append(button('Reset appearance',reset),el('p','plus-muted','The page geometry stays fixed so existing annotations remain aligned.'));
 body.append(status,el('p','plus-muted',allowGeometry?'Appearance changes are reversible. Crop, flip and rotation replace the image in this cell when you apply; the original file on your laptop is untouched.':'Appearance changes are reversible.'),plusRow(button('Cancel',()=>$('#advancedDialog').close()),apply));
 for(const ctrl of [mode,brightness,contrast,...Object.values(crop)]){ctrl.oninput=paint;ctrl.onchange=paint}
 img.src=src;img.decode().then(()=>{if(!frame.isConnected)return;loaded=true;apply.disabled=false;paint()}).catch(()=>status.textContent='The image could not be decoded.')
}

// Stable notebook/cell addresses, with strict protocol validation. Relative local
// links work offline and can be converted to anchors in independent HTML exports.
const CELL_ID=/^[a-zA-Z0-9_-]{1,80}$/;
function parseCellHash(raw){
 const s=String(raw||'');if(!s.startsWith('#'))return null;
 const q=new URLSearchParams(s.slice(1)),cell=q.get('cell'),id=q.get('note');
 return CELL_ID.test(cell||'')&&(!id||CELL_ID.test(id))?{book:id||null,cell}:null
}
function cellHash(id,cell){return '#'+(id?'note='+encodeURIComponent(id)+'&':'')+'cell='+encodeURIComponent(cell)}
function cellAddress(c){return location.origin+'/'+cellHash(book.id,c.id)}
function safeNotebookHref(value){
 const s=String(value||'').trim().slice(0,3000);
 if(!s)return '';
 if(s.startsWith('#')){const t=parseCellHash(s);return t?cellHash(t.book,t.cell):/^#cell-[\w-]{1,80}$/.test(s)?s:''}
 try{
  const u=new URL(s);
  if(!['http:','https:','mailto:'].includes(u.protocol)||u.username||u.password)return '';
  const t=parseCellHash(u.hash);
  if(t&&['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname==='/')return cellHash(t.book===book?.id?null:t.book,t.cell);
  return u.href
 }catch{return ''}
}
function cleanCellLinks(links,sourceBook=null,idMap=null){
 return (Array.isArray(links)?links:[]).slice(0,50).map(x=>{
  let url=safeNotebookHref(x?.url);
  const t=parseCellHash(url);
  if(t&&idMap&&(!t.book||t.book===sourceBook)&&idMap.has(t.cell))url=cellHash(null,idMap.get(t.cell));
  return {url,label:String(x?.label||'').slice(0,200)}
 }).filter(x=>x.url)
}
function remapRichLinks(html,sourceBook,idMap){
 const container=el('div');container.innerHTML=safeRich(html);
 for(const a of container.querySelectorAll('a[href]')){
  const t=parseCellHash(safeNotebookHref(a.getAttribute('href')));
  if(t&&(!t.book||t.book===sourceBook)&&idMap.has(t.cell))a.href=cellHash(null,idMap.get(t.cell));
 }
 return container.innerHTML
}
function configureLink(a,url){const safe=safeNotebookHref(url);if(!safe)return false;a.setAttribute('href',safe);if(!safe.startsWith('#')){a.target='_blank';a.rel='noopener noreferrer'}return true}
function linkElement(url,label){const a=el('a','cell-reference',label||url);return configureLink(a,url)?a:null}
async function followCellLink(t){
 if(!t)return;if(t.book&&book?.id!==t.book){await openBook(t.book);if(book?.id!==t.book){toast('Linked notebook unavailable or not in this workspace.');return}}
 if(!book)return;const c=book.cells.find(x=>x.id===t.cell);
 if(!c){toast('Linked cell no longer exists.');return}
 const node=document.getElementById('cell-'+c.id);if(!node)return;
 if(c.collapsed){c.collapsed=false;mark();node.classList.remove('cell-collapsed');const b=node.querySelector('.cell-collapse');if(b){b.textContent='−';b.title='Collapse cell'}}
 node.scrollIntoView({behavior:typeof StudyCore!=='undefined'&&(!StudyCore.prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)?'auto':'smooth',block:'center'});node.classList.remove('cell-landing');void node.offsetWidth;node.classList.add('cell-landing');setTimeout(()=>node.classList.remove('cell-landing'),2200)
}
window.addEventListener('hashchange',()=>{const t=parseCellHash(location.hash);if(t)followCellLink(t)});
document.addEventListener('click',e=>{
 const a=e.target.closest?.('a[href]');if(!a)return;
 const t=parseCellHash(a.getAttribute('href'));if(!t){if(a.closest('.rich-note[contenteditable=true]')&&(e.ctrlKey||e.metaKey)){const href=safeNotebookHref(a.getAttribute('href'));if(href){e.preventDefault();window.open(href,'_blank','noopener,noreferrer')}}return}
 if(a.closest('.rich-note[contenteditable=true]')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();return}
 e.preventDefault();history.pushState(null,'',cellHash(t.book||book?.id,t.cell));followCellLink(t)
});
function firstNoteLine(c){
 if(c.type!=='text')return '';
 const text=String(c.text||'').split(/\r?\n/).map(x=>x.trim()).find(Boolean);
 return String(text||'').replace(/^#{1,6}\s+/,'').trim()
}
function cellSearchLabel(c,i){return (c.titleOverride||firstNoteLine(c)||c.caption||c.pdfTitle||c.title||labelForCell(c,i)).slice(0,130)}
function decorateNotebookCell(c,cell,reading=false){
 const head=cell.querySelector('.cell-head');if(!head)return;
 const collapse=button(c.collapsed?'+':'−',()=>{if(running.has(c.id))return toast('Stop the running cell first.');c.collapsed=!c.collapsed;cell.classList.toggle('cell-collapsed',!!c.collapsed);collapse.textContent=c.collapsed?'+':'−';collapse.title=c.collapsed?'Expand cell':'Collapse cell';mark()},'ghost cell-collapse',c.collapsed?'Expand cell':'Collapse cell');
 const more=button('🔗',()=>cellReferenceDialog(c),'ghost cell-link-button','Cell links, name and bookmark');more.setAttribute('aria-label','Cell links and options');
 const link=button('↗',()=>copyCodeText(cellAddress(c),'Cell link copied'),'ghost cell-copy-link','Copy direct link to this cell');
 link.setAttribute('aria-label','Copy cell link');
 if(c.titleOverride){const title=el('span','cell-custom-title',c.titleOverride);head.insertBefore(title,head.querySelector('.spacer'))}
 if(c.starred){const star=el('span','cell-star','★');star.title='Bookmarked cell';head.insertBefore(star,head.querySelector('.spacer'))}
 head.append(link,more,collapse);cell.classList.toggle('cell-collapsed',!!c.collapsed);
 const refs=cleanCellLinks(c.links);if(refs.length){const bar=el('div','cell-references');bar.append(el('span','plus-muted','References'));for(const ref of refs){const a=linkElement(ref.url,ref.label);if(a)bar.append(a)}cell.append(bar)}
}
function cellReferenceDialog(c){
 const owner=book.id,body=popup('Cell links & options'),title=field('Optional cell name',c.titleOverride||''),label=field('Reference label',''),url=field('Paste cell link or web address',''),list=el('div','plus-link-list'),star=el('input');star.type='checkbox';star.checked=!!c.starred;
 const direct=field('Direct cell link',cellAddress(c));direct.readOnly=true;
 let links=cleanCellLinks(c.links);
 function redraw(){list.replaceChildren();for(const [index,ref] of links.entries()){const row=plusRow(linkElement(ref.url,ref.label)||el('span','',ref.url),button('Remove',()=>{links.splice(index,1);redraw()},'danger'));list.append(row)}}
 function add(){const href=safeNotebookHref(url.value);if(!href){toast('Paste a valid local cell link, HTTP(S) URL or mailto address.');return}if(links.length>=50)return toast('Up to 50 references per cell.');links.push({url:href,label:label.value.trim().slice(0,200)||href});url.value=label.value='';redraw()}
 body.append(plusField('Cell name',title),plusField('Direct link',direct),plusRow(button('Copy cell link',()=>copyCodeText(direct.value,'Cell link copied')),plusField('Bookmark cell',star)),el('h4','','References'),plusRow(label,url,button('Add link',add)),list,
  el('p','plus-muted','Cell links open the corresponding notebook and cell on this computer. They are not public sharing links.'),
  plusRow(button('Cancel',()=>$('#advancedDialog').close()),button('Save cell options',()=>{if(book?.id!==owner||!book.cells.includes(c))return;if(url.value.trim()){const href=safeNotebookHref(url.value);if(!href)return toast('Enter a valid reference URL.');if(links.length>=50)return toast('Too many references.');links.push({url:href,label:label.value.trim()||href})}c.titleOverride=title.value.trim().slice(0,150);c.starred=star.checked;c.links=cleanCellLinks(links);mark();$('#advancedDialog').close();renderCells();updateMeta()},'primary')));
 redraw();
}
function notebookNavigator(){
 if(!book)return toast('Open a notebook first.');
 const body=popup('Notebook navigator'),q=field('Find cell by name or content…'),only=el('input');only.type='checkbox';const list=el('div','plus-navigator');
 function render(){list.replaceChildren();const query=q.value.trim().toLowerCase();book.cells.forEach((c,i)=>{
  const name=cellSearchLabel(c,i);if(only.checked&&!c.starred||query&&![name,c.text,c.code,c.caption,c.pdfText,c.latex,c.problemText].some(v=>String(v||'').toLowerCase().includes(query)))return;
  const b=button('',()=>{$('#advancedDialog').close();followCellLink({book:book.id,cell:c.id})},'nav-cell');b.append(el('span','plus-muted',String(i+1).padStart(2,'0')+' · '+c.type),el('strong','',(c.starred?'★ ':'')+name));list.append(b)
 });if(!list.children.length)list.append(el('p','plus-muted','No matching cells.'))}
 q.oninput=only.onchange=render;body.append(plusRow(q,plusField('Bookmarks only',only)),list);render();q.focus()
}
const navBtn=button('⌕ Cells',notebookNavigator,'','Search or jump to any cell, including code and bookmarks');$('#readerToggle').before(navBtn);
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='o'&&!document.querySelector('dialog[open]')){e.preventDefault();notebookNavigator()}});
function codeQuickPanel(c,cell){
 // An inline compact action bar is placed directly above the fast editor.
 const editor=cell.querySelector('.code-input');if(!editor)return;
 const bar=el('div','code-quick-tools');
 const count=el('span','plus-muted');const refresh=()=>{const v=editor.value,pos=editor.selectionStart,line=v.slice(0,pos).split('\n');count.textContent=v.split('\n').length+' lines · Ln '+line.length+', Col '+(line.at(-1).length+1)};
 editor.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();codeFindDialog(c,editor)}});editor.addEventListener('input',refresh);editor.addEventListener('click',refresh);editor.addEventListener('keyup',refresh);refresh();
 bar.append(button('Find / replace',()=>codeFindDialog(c,editor)),button('Save source',()=>{const ext={python:'py',java:'java',cpp:'cpp',c:'c',javascript:'js',sql:'sql',html:'html',go:'go',rust:'rs',kotlin:'kt',powershell:'ps1'}[c.lang]||'txt';download('cell-'+c.id.slice(0,8)+'.'+ext,c.code||'','text/plain')}),count);
 cell.querySelector('.code-area')?.before(bar)
}
function codeFindDialog(c,editor){
 const body=popup('Find & replace in code'),q=field('Find text',editor.value.slice(editor.selectionStart,editor.selectionEnd)),rep=field('Replace with',''),caseBox=el('input');caseBox.type='checkbox';caseBox.checked=true;const status=el('p','plus-muted','Literal search (not regular expressions).');let cursor=editor.selectionEnd;
 function matches(){const needle=q.value,src=editor.value;if(!needle)return [];const escaped=needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),re=new RegExp(escaped,caseBox.checked?'gu':'giu'),found=[];for(const match of src.matchAll(re)){found.push([match.index,match.index+match[0].length]);if(found.length>=100000)break}return found}
 function find(){const m=matches();if(!m.length){status.textContent='No matches.';return}const hit=m.find(a=>a[0]>=cursor)||m[0];cursor=hit[1];editor.setSelectionRange(...hit);status.textContent='Match '+(m.indexOf(hit)+1)+' of '+m.length+' · line '+editor.value.slice(0,hit[0]).split('\n').length}
 function change(all){if(running.has(c.id))return toast('Stop execution before modifying code.');const m=matches();if(!m.length)return;let result=editor.value;if(all){if(!confirm('Replace '+m.length+' matches in this cell?'))return;for(const [a,b] of m.reverse())result=result.slice(0,a)+rep.value+result.slice(b)}else{const hit=m.find(x=>x[0]===editor.selectionStart&&x[1]===editor.selectionEnd)||m.find(x=>x[0]>=cursor)||m[0];result=result.slice(0,hit[0])+rep.value+result.slice(hit[1]);cursor=hit[0]+rep.value.length}
  if(typeof saveCodeSnapshot==='function')saveCodeSnapshot(c,'Before replace');
  editor.value=result;editor.dispatchEvent(new Event('input',{bubbles:true}));status.textContent=all?'All matches replaced.':'Replaced one match.'}
 q.oninput=()=>{cursor=0;status.textContent=matches().length+' matches'};q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find()}};
 body.append(q,rep,plusField('Match case',caseBox),status,plusRow(button('Find next',find),button('Replace one',()=>change(false)),button('Replace all',()=>change(true)),button('Done',()=>{$('#advancedDialog').close();editor.focus()},'primary')));q.focus()
}
const baseCodeCellPlus=codeCell;
codeCell=function(c,cell,head,spacer){baseCodeCellPlus(c,cell,head,spacer);codeQuickPanel(c,cell)};
// Standalone image cell: paste, drag/drop, non-destructive night mode and a common editor.
imageCell=function(c,cell){
 const wrap=el('div','plus-image-cell'),tools=el('div','plus-media-toolbar'),frame=el('figure','plus-image-frame'),pic=el('img'),file=el('input'),caption=field('Image caption',c.caption||'');
 file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp';file.hidden=true;
 frame.tabIndex=0;frame.setAttribute('aria-label','Image paste and drop area');
 const empty=el('div','media-empty','Paste a screenshot (Ctrl+V), drop an image, or choose a file.');
 const mode=appearanceSelect(c.appearance),width=rangeControl(10,100,cleanImageWidth(c.imageWidth),'Image width (%)');
 const choose=button('Choose / replace image',()=>file.click()),night=button('◐ Night',()=>{c.appearance=imageModeToggle(c.appearance);mark();paint()}),
 edit=button('Edit image…',()=>editMedia(c.src,c.appearance,r=>{if(!book?.cells.includes(c))throw Error('Cell changed.');if(r.src!==c.src)screenshotFits(r.src);c.src=r.src;c.appearance=r.appearance;mark();paint()})),
 ocr=button('OCR / transcribe',()=>imageToCanvas(c.src,{mode:'original'},cv=>recognizeDrawing(c,cv))),
 downloadBtn=button('PNG',()=>downloadMedia(c.src,c.appearance)),
 annotate=button('Annotate in drawing',()=>{if(!safeImage(c.src)||!pic.naturalWidth)return;try{screenshotFits(c.src);const shape=screenshotShape(c.src,pic.naturalWidth,pic.naturalHeight);shape.appearance=cleanAppearance(c.appearance);const d={id:uid(),type:'draw',paper:'blank',paperColor:'#ffffff',height:Math.max(320,Math.ceil(shape.pts[1][1]+35)),shapes:[shape]};if(c.problemId)d.problemId=c.problemId;book.cells.splice(book.cells.indexOf(c)+1,0,d);mark();renderCells();updateMeta();showCell(d.id)}catch(e){toast(e.message)}});
 function paint(){const valid=!!safeImage(c.src);empty.hidden=valid;pic.hidden=!valid;if(valid){if(pic.getAttribute('src')!==c.src)pic.src=c.src;pic.alt=c.caption||'Notebook image';applyImageAppearance(pic,c.appearance);pic.style.width=cleanImageWidth(c.imageWidth)+'%'}mode.value=cleanAppearance(c.appearance).mode;width.value=cleanImageWidth(c.imageWidth);for(const b of [night,edit,ocr,downloadBtn,annotate,mode,width])b.disabled=!valid}
 async function load(f){if(!f)return;try{const r=await screenshotFile(f);if(!wrap.isConnected||!book?.cells.includes(c))return;screenshotFits(r.src);delete c.plot;cell.querySelector('.edit-plot')?.remove();c.src=r.src;c.appearance=cleanAppearance();mark();paint()}catch(e){toast(e.message)}}
 file.onchange=()=>{const f=file.files[0];file.value='';load(f)};
 frame.onpaste=e=>{const f=clipboardImage(e.clipboardData);if(f){e.preventDefault();load(f)}};
 frame.ondragover=e=>e.preventDefault();frame.ondrop=e=>{e.preventDefault();load(clipboardImage(e.dataTransfer))};
 mode.onchange=()=>{c.appearance=cleanAppearance({...c.appearance,mode:mode.value});mark();paint()};
 width.oninput=()=>{c.imageWidth=Number(width.value);pic.style.width=c.imageWidth+'%';mark()};
 caption.oninput=()=>{c.caption=caption.value;pic.alt=c.caption;mark()};
 frame.append(pic,empty);tools.append(choose,night,mode,plusField('Width',width),edit,annotate,ocr,downloadBtn,file);wrap.append(tools,frame,caption);cell.append(wrap);paint()
};
const MATH_SNIPPETS={
 'Fraction':'\\frac{a}{b}','Square root':'\\sqrt{x}','Power':'x^{2}','Subscript':'a_{n}','Sum':'\\sum_{i=1}^{n} i','Integral':'\\int_{a}^{b} f(x)\\,dx','Limit':'\\lim_{x\\to 0} f(x)','Product':'\\prod_{i=1}^{n} x_i','Greek alpha':'\\alpha','Derivative':'\\frac{dy}{dx}','Vector':'\\vec{v}','Infinity':'\\infty','Piece / brackets':'\\left(\\frac{a}{b}\\right)','Binomial':'\\binom{n}{k}','Partial derivative':'\\frac{\\partial f}{\\partial x}'
};
function cleanMathSettings(value){
 const v=value&&typeof value==='object'?value:{};
 return {size:Math.max(12,Math.min(36,Number(v.size)||20)),ink:/^#[\da-f]{6}$/i.test(v.ink||'')?v.ink:'#272840',dpi:[120,160,240].includes(Number(v.dpi))?Number(v.dpi):160}
}
mathCell=function(c,cell){
 const body=el('div','plus-equation'),controls=el('div','plus-media-toolbar'),a=area('LaTeX equation',c.latex||''),preview=el('div','equation-preview plus-equation-preview'),status=el('p','plus-muted'),snippet=el('select'),size=el('input'),color=el('input'),quality=el('select'),width=rangeControl(10,100,cleanImageWidth(c.imageWidth),'Equation width (%)');
 const settings=cleanMathSettings(c.mathSettings);
 size.type='number';size.min=12;size.max=36;size.value=settings.size;size.setAttribute('aria-label','Equation font size');
 color.type='color';color.value=settings.ink;color.setAttribute('aria-label','Equation ink color');
 for(const n of [120,160,240]){const o=el('option','',n+' DPI');o.value=n;quality.append(o)}quality.value=settings.dpi;quality.setAttribute('aria-label','Equation rendering quality');
 const empty=el('option','','Insert math symbol…');empty.value='';snippet.append(empty);for(const [key,value] of Object.entries(MATH_SNIPPETS)){const o=el('option','',key);o.value=value;snippet.append(o)}
 const mode=appearanceSelect(c.appearance);let generation=0,active=false,timer;
 const render=button('Render equation',run,'primary');
 function paint(){preview.replaceChildren();if(safeImage(c.image)){const pic=el('img');pic.src=c.image;pic.alt=c.latex;pic.style.width=cleanImageWidth(c.imageWidth)+'%';applyImageAppearance(pic,c.appearance);preview.append(pic)}else preview.append(el('pre','',c.latex||'Enter a LaTeX equation.'))}
 function saveSettings(){c.mathSettings=cleanMathSettings({size:size.value,ink:color.value,dpi:quality.value});mark()}
 async function run(){if(active||!a.value.trim())return;clearTimeout(timer);const version=++generation,text=a.value;saveSettings();active=true;render.disabled=true;status.textContent='Rendering locally…';try{const r=await api('/api/math',{latex:text,...c.mathSettings});if(version!==generation||c.latex!==text||!body.isConnected)return;c.image=r.image;mark();paint();status.textContent='Rendered offline'}catch(e){status.textContent=e.message}finally{active=false;render.disabled=false}}
 function change(){generation++;c.latex=a.value;c.image='';mark();paint();status.textContent='Press Render or Ctrl+Enter to update preview.'}
 a.oninput=change;snippet.onchange=()=>{if(snippet.value){a.setRangeText(snippet.value,a.selectionStart,a.selectionEnd,'end');a.focus();change();snippet.value=''}};
 a.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run()}};
 for(const control of [size,color,quality])control.onchange=()=>{saveSettings();status.textContent='Render to apply equation settings.'};
 mode.onchange=()=>{c.appearance=cleanAppearance({...c.appearance,mode:mode.value});mark();paint()};
 width.oninput=()=>{c.imageWidth=Number(width.value);mark();paint()};
 controls.append(snippet,plusField('Font size',size),plusField('Ink',color),quality,render,button('Copy LaTeX',()=>copyCodeText(a.value,'LaTeX copied')),button('PNG',()=>downloadMedia(c.image,c.appearance,'equation.png')));
 body.append(controls,a,plusRow(mode,button('◐ Night',()=>{c.appearance=imageModeToggle(c.appearance);mode.value=c.appearance.mode;mark();paint()}),plusField('Width',width)),status,preview,el('p','plus-muted','Local MathText renderer supports common LaTeX math commands (not a complete TeX distribution). Install optional math dependencies once, then render offline.'));cell.append(body);paint()
};
