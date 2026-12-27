'use strict';
// Document-mode views are built from the same live cells, never a second copy.
let readerMode=false,readerHideAnswers=false,readerOwner=null,readerCreating=0,readerOutputs=true;
const readerEditing=new Set();
function currentNotebookTheme(){return document.body.classList.contains('dark')?'dark':'light'}
function applyNotebookTheme(theme){
 if(!['dark','light'].includes(theme))return;
 document.body.classList.toggle('dark',theme==='dark');
 localStorage.setItem('inklab-theme',theme);
 $('#themeBtn').title=theme==='dark'?'Switch to light theme':'Switch to dark theme';
 if(window.monaco?.editor)window.monaco.editor.setTheme(theme==='dark'?'vs-dark':'vs');
}
function saveAppearance(){
 if(book&&book.theme!==currentNotebookTheme()){book.theme=currentNotebookTheme();mark()}
}
$('#themeBtn').onclick=()=>{applyNotebookTheme(currentNotebookTheme()==='dark'?'light':'dark');saveAppearance()};
$('#saveBtn').onclick=()=>{saveAppearance();persist()};
document.addEventListener('keydown',e=>{if(document.body.classList.contains('pdf-studio-open'))return;if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='s')saveAppearance()},true);
function preferReader(){return localStorage.getItem('inklab-open-view')!=='editor'}
function labelForCell(c,i){
 const type=c.type==='code'?(LANG[c.lang]||'Code'):c.type==='draw'?(c.pdfTitle?'PDF page':'Drawing'):c.type==='problem'?'Practice question':c.type==='math'?'Equation':c.type==='visual'?'DSA visualization':c.type==='chart'?'Chart':c.type==='image'?'Image':'Note';
 let label=c.type==='text'?String(c.text||'').trim().split('\n')[0].replace(/^#+\s*/,''):c.type==='problem'?c.title:c.type==='code'?String(c.code||'').trim().split('\n')[0]:c.caption||c.pdfTitle||'';
 return type+(label?' · '+label.slice(0,65):'');
}
function readerControls(){
 const toolbar=$('#readerBar'),toggle=$('#readerToggle');
 toggle.disabled=!book;toggle.textContent=readerMode?'✎ Edit notebook':'▤ Revision';toggle.setAttribute('aria-pressed',String(readerMode));
 toolbar.hidden=!book||!readerMode;
 document.body.classList.toggle('document-view',!!book&&readerMode);
 document.body.classList.toggle('reader-hide-output',readerMode&&!readerOutputs);
 $('#titleInput').readOnly=readerMode;
 if(toolbar.hidden)return;
 const select=el('select','reader-outline');select.setAttribute('aria-label','Jump to notebook cell');
 const noteEntries=book.cells.filter(c=>c.type==='text').map(c=>({c,line:firstNoteLine(c)})).filter(x=>x.line);
 const placeholder=el('option','','Contents · '+noteEntries.length+' notes');placeholder.value='';select.append(placeholder);
 noteEntries.forEach(({c,line},i)=>{const opt=el('option','',(i+1)+'. '+line.slice(0,100));opt.value=c.id;select.append(opt)});
 select.onchange=()=>{if(select.value)followCellLink({book:book.id,cell:select.value});select.value=''};
 function checkbox(label,checked,fn){const l=el('label','reader-option'),x=el('input');x.type='checkbox';x.checked=checked;x.onchange=()=>fn(x.checked);l.append(x,document.createTextNode(label));return l}
 const options=el('div','reader-options');
 options.append(checkbox('Outputs',readerOutputs,v=>{readerOutputs=v;document.body.classList.toggle('reader-hide-output',!v)}),checkbox('Hide practice answers',readerHideAnswers,v=>{if(running.size||runAllActive){toast('Finish or stop execution before hiding answers.');readerControls();return}readerHideAnswers=v;revealed.clear();if(v&&readerEditing.size){readerEditing.clear();renderCells()}applyRevision()}));
 const settings=el('details','reader-settings');settings.append(el('summary','','View settings'),checkbox('Open saved notebooks in revision',preferReader(),v=>localStorage.setItem('inklab-open-view',v?'revision':'editor')));
 toolbar.replaceChildren(el('div','reader-bar-label','Reading & revision'),select,options,settings);
}
function setReaderMode(value){
 if(!book)return;
 if(running.size||runAllActive){toast('Finish or stop execution before switching views.');return}
 const anchor=[...document.querySelectorAll('#cells .cell')].find(n=>n.getBoundingClientRect().bottom>90);
 const wasTop=window.scrollY<100,offset=anchor?.getBoundingClientRect().top;
 readerMode=!!value;revisionMode=readerMode;readerEditing.clear();revealed.clear();
 readerControls();renderCells();applyRevision();
 const updated=anchor&&document.getElementById(anchor.id);
 if(!wasTop&&updated)window.scrollBy(0,updated.getBoundingClientRect().top-offset);
}
$('#readerToggle').onclick=()=>setReaderMode(!readerMode);
$('#revisionBtn').onclick=()=>setReaderMode(!readerMode);
const originalReaderBook=renderBook;
renderBook=function(){
 const id=book?.id||null;
 if(id!==readerOwner){
   readerOwner=id;readerMode=!!book&&(!readerCreating&&preferReader());revisionMode=readerMode;readerEditing.clear();readerHideAnswers=StudyCore.prefs.hideAnswers;readerOutputs=StudyCore.prefs.outputs;revealed.clear();
   if(book?.theme)applyNotebookTheme(book.theme);
 }
 readerControls();originalReaderBook();readerControls();applyRevision();
};
const originalReaderNew=newBook;
newBook=async function(data){
 readerCreating++;
 try{await originalReaderNew(data)}finally{readerCreating--}
};
const originalReaderAdd=addCell;
addCell=function(...args){if(readerMode){readerMode=false;revisionMode=false;readerEditing.clear();readerControls()}return originalReaderAdd(...args)};
const originalReaderMeta=updateMeta;
updateMeta=function(){originalReaderMeta();if(readerMode)readerControls()};
function readerChangeCell(c,editing,focus=true){
 if(!book||!book.cells.includes(c)||!readerMode)return;
 if(running.has(c.id)){toast('Stop the running cell before editing it.');return}
 const node=document.getElementById('cell-'+c.id);if(!node)return;
 if(editing)readerEditing.add(c.id);else readerEditing.delete(c.id);
 const i=book.cells.indexOf(c),replacement=editing?buildEditorCell(c,i):buildReaderCell(c,i);
 if(editing)decorateReaderEditor(c,replacement);
 node.replaceWith(replacement);applyRevision();readerControls();
 if(editing&&focus){const input=replacement.querySelector('.code-input,.rich-note,textarea');input?.focus({preventScroll:true})}
}
function decorateReaderEditor(c,cell){
 cell.classList.add('reader-editing');
 const bar=el('div','reader-edit-banner');
 bar.append(el('strong','','Editing cell'),button('✓ Done',()=>{readerChangeCell(c,false);saveAppearance();persist()},'primary','Return to document view'));
 cell.prepend(bar);
}
function readerImage(src,alt,appearance,width){
 if(!safeImage(src))return el('p','reader-muted','No image attached.');
 const image=el('img','reader-img');image.loading='lazy';image.decoding='async';image.src=src;image.alt=alt||'Notebook image';applyImageAppearance(image,appearance);if(width)image.style.width=cleanImageWidth(width)+'%';return image;
}
function readerCode(c,cell){
 const frame=el('div','reader-code-frame'),pre=el('pre','reader-code highlight-static'),code=el('code');
 code.innerHTML=highlightCode(String(c.code||''),c.lang);
 // Use individually numbered lines without injecting source into HTML attributes.
 // Multi-line tokens may span line breaks; CSS counter is not needed for safe highlighting.
 const gutter=el('pre','reader-line-numbers',Array.from({length:String(c.code||'').split('\n').length},(_,i)=>i+1).join('\n'));
 pre.append(code);frame.append(gutter,pre);cell.append(frame);
 if(c.files?.length){const details=el('details','reader-extras');details.append(el('summary','','Additional Java source files ('+c.files.length+')'));for(const f of c.files){details.append(el('h4','',f.name),el('pre','reader-code',f.code))}cell.append(details)}
 if(c.javaMode==='dsa'&&c.expression)cell.append(el('p','reader-muted','Method call: '+c.expression));
 const out=el('div','output');out.id='out-'+c.id;cell.append(out);paintOutput(c,out);
}
function buildReaderCell(c,i){
 const cell=el('article','cell reader-cell reader-type-'+c.type);cell.id='cell-'+c.id;
 const head=el('div','cell-head reader-cell-head'),type=labelForCell(c,i).split(' · ')[0];
 head.append(el('span','reader-kind',String(i+1).padStart(2,'0')+'  '+type),el('span','spacer'));
 if(c.type==='code'){
  const run=button('▷ Run',()=>runCell(c),'run','Run this code using the configured local runtime');run.dataset.run=c.id;run.disabled=running.has(c.id);head.append(run,button('Copy',()=>copyCodeText(c.code||'','Code copied'),'ghost'));
 }
 const edit=button('✎ Edit',()=>readerChangeCell(c,true),'reader-edit','Edit this cell in place');head.append(edit);
 cell.append(head);
 if(c.type==='text'){
  const body=el('div','note reader-note');body.innerHTML=noteMarkup(c);body.style.fontFamily=NOTE_FONTS[noteFont(c)];body.style.fontSize=noteSize(c)+'px';cell.append(body);
 }else if(c.type==='code')readerCode(c,cell);
 else if(c.type==='draw'){
  const canvas=el('canvas','reader-drawing');canvas.setAttribute('aria-label','Saved drawing');drawPaper(canvas,{...c,shapes:normalizeShapes(c.shapes)});cell.append(canvas);
  if(c.pdfTitle)cell.append(el('p','reader-muted',c.pdfTitle));
 }else if(c.type==='image'){
  const body=el('figure','reader-media');body.append(readerImage(c.src,c.caption,c.appearance,c.imageWidth));if(c.caption)body.append(el('figcaption','',c.caption));cell.append(body);
 }else if(c.type==='math'){
  const body=el('div','reader-media');body.append(safeImage(c.image)?readerImage(c.image,c.latex,c.appearance,c.imageWidth):el('pre','reader-code',c.latex||''));cell.append(body);
 }else if(c.type==='problem'){
  const body=el('div','reader-problem');body.append(el('h2','',c.title||'Practice question'),el('p','reader-muted',(c.difficulty||'Unknown')+' · '+(c.status||'To do')+(c.reviewDate?' · Revise '+c.reviewDate:'')),el('div','reader-problem-text',c.problemText||'No saved problem statement.'));
  const link=sourceLink(c);if(link)body.append(link);body.append(button('Pin beside solution',()=>pinProblem(c),'reader-edit'));cell.append(body);
 }else if(c.type==='visual'){
  // Keep the step controls interactive, but configuration is editable only on demand.
  visualCell(c,cell);cell.querySelector('.dsa-controls')?.setAttribute('hidden','');
 }else if(c.type==='chart'){
  chartCell(c,cell);const body=cell.querySelector('.cell-content');
  body?.querySelector('.adv-row')?.setAttribute('hidden','');body?.querySelector('textarea')?.setAttribute('hidden','');
 }
 decorateNotebookCell(c,cell,true);return cell;
}
const readerGoTo=goToCodeLine;
goToCodeLine=function(c,line){if(readerMode&&!readerEditing.has(c.id))readerChangeCell(c,true,false);readerGoTo(c,line)};
