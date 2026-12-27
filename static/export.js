'use strict';
// A single export pipeline for the active notebook, with an explicit theme.
const exportFormats={
 json:{label:'InkLab notebook',ext:'.json',mime:'application/json',desc:'Complete, editable notebook'},
 html:{label:'HTML document',ext:'.html',mime:'text/html',desc:'Offline styled web page'},
 print:{label:'PDF document',ext:'.pdf',mime:'application/pdf',desc:'Print-ready, styled document'},
 md:{label:'Markdown',ext:'.md',mime:'text/markdown',desc:'Portable notes and source'},
 ipynb:{label:'Jupyter notebook',ext:'.ipynb',mime:'application/x-ipynb+json',desc:'Python code cells and study notes'}
};
const exportPalettes={
 light:{page:'#eef1f8',paper:'#ffffff',ink:'#182740',body:'#263550',muted:'#607089',line:'#d7dfec',code:'#f4f6fc',accent:'#5148b9',kw:'#5244b5',str:'#087c60',num:'#aa4c12',comment:'#687890',green:'#176246'},
 dark:{page:'#111827',paper:'#1b2434',ink:'#e4eaf5',body:'#e4eaf5',muted:'#a6b1c5',line:'#313e53',code:'#131c2b',accent:'#ab9bfa',kw:'#b8a9fc',str:'#92dcbe',num:'#edbe8b',comment:'#a0adc2',green:'#70d4ae'}
};
function exportTheme(request='current'){return ['light','dark'].includes(request)?request:currentNotebookTheme()}
function exportImage(src,alt='Notebook image',appearance,width){return safeImage(src)?'<img src="'+esc(src)+'" alt="'+esc(alt)+'" style="filter:'+esc(imageFilter(appearance))+(width?';width:'+cleanImageWidth(width)+'%':'')+'">':''}
function exportCanvas(c){
 if(c.type==='draw'){const canvas=el('canvas');drawPaper(canvas,{...c,shapes:normalizeShapes(c.shapes)});return canvas.toDataURL('image/png')}
 const canvas=document.getElementById('cell-'+c.id)?.querySelector('canvas');
 if(canvas)return canvas.toDataURL('image/png');
 const host=el('div');if(c.type==='visual')visualCell(clone(c),host);else if(c.type==='chart')chartCell(clone(c),host);else return '';
 return host.querySelector('canvas')?.toDataURL('image/png')||'';
}
function exportTable(t){
 if(!Array.isArray(t.columns)||!Array.isArray(t.rows))return '';
 return '<table><thead><tr>'+t.columns.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+t.rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'NULL')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
 (t.truncated?'<p class="muted">Stored query preview is truncated.</p>':'');
}
function exportOutput(c){
 if(!c.output)return '';
 const o=c.output;let s='<div class="export-output"><div class="small output-title">OUTPUT · '+esc(o.status||'saved')+(Number.isFinite(o.elapsedMs)?' · '+(o.elapsedMs/1000).toFixed(2)+' s':'')+'</div>';
 if(o.html!=null)s+='<pre>'+esc('HTML source preview:\n'+o.html)+'</pre>';
 else if(o.output!=null)s+='<pre>'+esc(o.output||'(No output)')+'</pre>';
 for(const src of o.images||[])s+=exportImage(src,'Code output plot');
 for(const t of o.tables||[])s+=exportTable(t);
 if(o.tests?.length)s+='<h4>Test cases</h4>'+o.tests.map(t=>'<p>'+esc(t.name)+' · '+(t.passed===true?'PASS':t.passed===false?'FAIL':esc(t.status))+'</p><pre>'+esc('Expected: '+(t.expected||'')+'\nActual: '+(t.actual||''))+'</pre>').join('');
 if(o.variables?.length)s+='<h4>Variables</h4>'+exportTable({columns:['Name','Type','Value'],rows:o.variables.map(v=>[v.name,v.type,v.value])});
 return s+'</div>';
}
function exportCellBody(c,opts={}){
 if(c.type==='text')return exportNote(c);
 if(c.type==='problem')return exportProblem(c);
 if(c.type==='code'){
  let body='<section class="code-section"><div class="small">'+esc(LANG[c.lang]||c.lang||'Code')+' · CODE</div><pre class="source">'+highlightCode(String(c.code||''),c.lang)+'</pre>';
  for(const f of c.files||[])body+='<h4>'+esc(f.name)+'</h4><pre class="source">'+highlightCode(String(f.code||''),'java')+'</pre>';
  if(c.javaMode==='dsa'&&c.expression)body+='<p class="muted">Method call: '+esc(c.expression)+'</p>';
  if(opts.outputs!==false)body+=exportOutput(c);return body+'</section>';
 }
 if(c.type==='math')return '<section class="media">'+(safeImage(c.image)?exportImage(c.image,c.latex,c.appearance,c.imageWidth):'<pre>'+esc(c.latex||'')+'</pre>')+'</section>';
 if(c.type==='image')return '<section class="media">'+exportImage(c.src,c.caption,c.appearance,c.imageWidth)+(c.caption?'<p>'+esc(c.caption)+'</p>':'')+'</section>';
 if(['draw','visual','chart'].includes(c.type)){
  const img=exportCanvas(c);
  return '<section class="media">'+exportImage(img,c.type==='draw'?'Notebook drawing':'Visualization')+
   (c.pdfTitle?'<p>'+esc(c.pdfTitle)+'</p>':'')+((c.type==='visual'||c.type==='chart')?'<p class="muted">'+esc(c.type==='visual'?(MODES[c.config?.mode]||'Algorithm visualization'):(c.config?.kind||'')+' chart')+'</p>':'')+'</section>';
 }
 return '';
}
function exportFilename(base,kind){
 const ext=exportFormats[kind].ext;
 let clean=String(base||book?.title||'Notebook').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').trim().slice(0,100)||'Notebook';
 if(clean.toLowerCase().endsWith(ext))clean=clean.slice(0,-ext.length).trim()||'Notebook';
 if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(clean))clean='Notebook '+clean;
 return clean+ext;
}
function exportLinkHref(url){
 const safe=safeNotebookHref(url),target=parseCellHash(safe);
 if(!target)return safe;
 if(!target.book||target.book===book?.id)return '#cell-'+target.cell;
 return location.origin+'/'+cellHash(target.book,target.cell)
}
function exportReferenceLinks(c){
 return cleanCellLinks(c.links).map(r=>{const href=exportLinkHref(r.url);return href?'<a href="'+esc(href)+'">'+esc(r.label||r.url)+'</a>':''}).join(' · ')
}
function exportAnchoredBody(c,opts){
 const host=el('div');host.innerHTML=exportCellBody(c,opts);
 for(const a of host.querySelectorAll('a[href]')){const href=exportLinkHref(a.getAttribute('href'));if(href)a.setAttribute('href',href);else a.removeAttribute('href')}
 const references=exportReferenceLinks(c);
 return '<div id="cell-'+esc(c.id)+'">'+(c.titleOverride?'<h3>'+esc(c.titleOverride)+'</h3>':'')+host.innerHTML+(references?'<p class="muted">References: '+references+'</p>':'')+'</div>'
}
exportHtml=function(opts={}){
 const theme=exportTheme(opts.theme),p=exportPalettes[theme],size=opts.page==='letter'?'Letter':'A4';
 const body=book.cells.map(c=>exportAnchoredBody(c,opts)).join('');
 return '<!doctype html><html lang="en" data-theme="'+theme+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:"><meta name="color-scheme" content="'+theme+'"><title>'+esc(book.title)+'</title><style>'+exportFontCSS()+`
 :root{color-scheme:${theme};--page:${p.page};--paper:${p.paper};--ink:${p.ink};--body:${p.body};--muted:${p.muted};--line:${p.line};--code:${p.code};--accent:${p.accent};}
 *{box-sizing:border-box}html{background:var(--page);color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
 body{font:15px/1.7 'Segoe UI',Arial,sans-serif;max-width:950px;margin:30px auto;padding:36px 44px;background:var(--paper);color:var(--body);border:1px solid var(--line);border-radius:12px;overflow-wrap:anywhere}
 h1{font-size:34px;line-height:1.2;letter-spacing:-1px;color:var(--ink);margin:0 0 8px}header{padding-bottom:20px;border-bottom:1px solid var(--line);margin-bottom:20px}
 .meta,.small,.muted,small{font-size:11px;color:var(--muted)}.small{letter-spacing:.5px;font-weight:650;color:var(--accent)}section{padding:12px 0;margin:0 0 12px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}section:last-child{border-bottom:0}
 section p{margin:.3em 0 .8em}h2,h3,h4{line-height:1.35;margin:.5em 0;color:var(--ink)}pre{font:13px/1.55 Consolas,'Courier New',monospace;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;border:1px solid var(--line);background:var(--code);border-radius:7px;padding:12px;margin:7px 0 11px;color:var(--ink)}code{font-family:Consolas,monospace}
 .kw{color:${p.kw};font-weight:600}.str{color:${p.str}}.num{color:${p.num}}.comment{color:${p.comment};font-style:italic}.export-output{padding:8px 10px;border-left:3px solid ${p.green};margin:10px 0;background:var(--code);border-radius:4px}.output-title{color:${p.green}}
 img{max-width:100%;height:auto;vertical-align:middle;border-radius:4px}.media{text-align:center}.media img{display:block;margin:5px auto}.export-output img{display:block;margin:8px 0}.export-output pre{border:0;padding:3px 0}.muted{font-size:12px}a{color:var(--accent)}table{border-collapse:collapse;width:100%;font-size:12px;table-layout:auto;margin:10px 0}td,th{border:1px solid var(--line);padding:6px;text-align:left;overflow-wrap:anywhere}th{background:var(--code)}blockquote{border-left:3px solid var(--accent);margin-left:0;padding-left:12px}
 @media(max-width:650px){body{margin:0;border:0;border-radius:0;padding:20px}[data-note-media]{flex-direction:column!important}[data-note-media]>img{max-width:100%!important;width:100%!important}[data-note-copy]{width:100%}}
 @page{size:${size};margin:12mm;background:${p.paper}}
 @media print{html,body{background:${p.paper}!important;color:${p.body}!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}body{padding:0;margin:0;max-width:none;border:0;border-radius:0;font-size:12px}header{break-after:avoid}section{break-inside:auto}h1,h2,h3,h4,.small{break-after:avoid}img{max-height:240mm;object-fit:contain;break-inside:avoid}pre{font-size:10px;orphans:2;widows:2}table{break-inside:auto}tr{break-inside:avoid}thead{display:table-header-group}[data-note-media]{break-inside:avoid}}
 </style></head><body><header><h1>${esc(book.title)}</h1><div class="meta">${book.cells.length} cells · ${esc(new Date(book.updated||Date.now()).toLocaleDateString())}</div></header>${body}</body></html>`;
};
async function readyForExport(owner){
 if(!book||book.id!==owner)throw Error('The notebook changed. Reopen export options.');
 if(running.size||runAllActive)throw Error('Finish or stop running code before exporting.');
 saveAppearance();await persist();if(dirty)throw Error('Please save the notebook before exporting.');
 // Images may not have finished decoding immediately after reopening a notebook.
 const imageSources=new Set();
 for(const c of book.cells)if(c.type==='draw'){if(safeImage(c.background))imageSources.add(c.background);for(const s of c.shapes||[])if(s.kind==='image'&&screenshotData(s.src))imageSources.add(s.src)}
 await Promise.allSettled([...imageSources].map(src=>backgroundImage(src,()=>{}).decode()));
 await Promise.race([Promise.allSettled([exportFontsReady,document.fonts.ready]),new Promise(r=>setTimeout(r,2500))]);
 if(book?.id!==owner||running.size||dirty)throw Error('The notebook changed while preparing the export. Try again.');
}
function fenced(source,lang=''){
 const s=String(source||''),max=Math.max(2,...(s.match(/`+/g)||[]).map(x=>x.length)),f='`'.repeat(max+1);
 return f+lang+'\n'+s+'\n'+f;
}
function exportMarkdown(opts={}){
 const parts=['# '+String(book.title||'Notebook').replace(/[\r\n]+/g,' '),'<!-- InkLab theme: '+exportTheme(opts.theme)+' (Markdown viewer controls appearance) -->'];
 for(const c of book.cells){
  if(c.type==='code'){
   parts.push('### '+(LANG[c.lang]||'Code'),fenced(c.code,c.lang));for(const f of c.files||[])parts.push('**'+String(f.name).replace(/[\r\n]/g,' ')+'**',fenced(f.code,'java'));
   if(opts.outputs!==false&&c.output){parts.push('**Output**',fenced(c.output.html??c.output.output??''));for(const im of c.output.images||[])parts.push(exportImage(im,'Output plot'));for(const t of c.output.tables||[])parts.push(exportTable(t))}
  }else parts.push(exportAnchoredBody(c,opts));
  if(c.type==='code'&&c.links?.length)parts.push(exportReferenceLinks(c));
 }
 return parts.join('\n\n')+'\n';
}
function exportJupyter(opts={}){
 const cells=[],markdownCell=source=>({cell_type:'markdown',id:uid().slice(0,12),metadata:{},source});
 for(const c of book.cells){
  if(c.type==='code'&&c.lang==='python'){
   const outputs=[];
   if(opts.outputs!==false&&c.output){if(c.output.output)outputs.push({output_type:'stream',name:c.output.status==='error'?'stderr':'stdout',text:String(c.output.output)});
    for(const src of c.output.images||[]){const m=src.match(/^data:image\/(png|jpeg);base64,(.+)$/);if(m)outputs.push({output_type:'display_data',metadata:{},data:{['image/'+m[1]]:m[2]}})}
   }
   cells.push({cell_type:'code',id:uid().slice(0,12),metadata:{inklab:{theme:exportTheme(opts.theme),stdin:c.stdin||''}},execution_count:null,source:String(c.code||''),outputs});
  }else if(c.type==='code')cells.push(markdownCell('### '+(LANG[c.lang]||'Code')+' (reference)\n\n'+fenced(c.code,c.lang)+'\n\n'+(c.files||[]).map(f=>'**'+f.name+'**\n\n'+fenced(f.code,'java')).join('\n\n')+(opts.outputs!==false&&c.output?'\n\n**Output**\n\n'+fenced(c.output.output||c.output.html||''):'')));
  else {
   // Use notebook attachments for embedded figures; no external assets required.
   let html=exportCellBody(c,opts),attachments={},index=0;
   html=html.replace(/src="data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)"/g,(_,mime,base64)=>{const name='figure-'+(++index)+'.'+mime;attachments[name]={['image/'+mime]:base64};return 'src="attachment:'+name+'"'});
   const cell=markdownCell(html);if(index)cell.attachments=attachments;cells.push(cell);
  }
 }
 return JSON.stringify({cells,metadata:{kernelspec:{display_name:'Python 3',language:'python',name:'python3'},language_info:{name:'python',file_extension:'.py',mimetype:'text/x-python'},inklab:{title:book.title,theme:exportTheme(opts.theme)}},nbformat:4,nbformat_minor:5},null,2);
}
function exportContent(kind,opts){
 if(kind==='json')return JSON.stringify({...book,theme:currentNotebookTheme()},null,2);
 if(kind==='md')return exportMarkdown(opts);
 if(kind==='ipynb')return exportJupyter(opts);
 return exportHtml(opts);
}
async function openExportPreview(opts,print=false){
 const owner=book?.id;
 // Open synchronously from a real click, so browser popup settings are respected.
 const w=window.open('','_blank');if(!w)throw Error('Allow browser pop-ups for the document preview.');
 try{
  w.document.title='Preparing InkLab document…';w.document.body.textContent='Preparing your notebook…';w.opener=null;
  await readyForExport(owner);
  if(w.closed)return;
  w.document.open();w.document.write(exportHtml(opts));w.document.close();w.focus();
  await Promise.race([Promise.allSettled([w.document.fonts.ready,...[...w.document.images].map(img=>img.decode())]),new Promise(r=>setTimeout(r,2500))]);
  if(print&&!w.closed)w.print();
 }catch(e){if(!w.closed)w.close();throw e}
}
async function chooseExportFile(kind,name,opts,owner){
 const f=exportFormats[kind];
 // The browser chooser must be opened before lengthy rendering to retain its
 // user-activation grant. Native Tk Save As is available as a fallback.
 if(typeof window.showSaveFilePicker==='function'){
  let handle;
  try{handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:f.label,accept:{[f.mime]:[f.ext]}}],excludeAcceptAllOption:true})}
  catch(e){if(e.name==='AbortError')return false}
  if(handle){
   if(!handle.name.toLowerCase().endsWith(f.ext))throw Error('Please use the '+f.ext+' file extension.');
   await readyForExport(owner);const data=exportContent(kind,opts);
   const stream=await handle.createWritable();try{await stream.write(new Blob([data],{type:f.mime}));await stream.close()}catch(e){await stream.abort().catch(()=>{});throw e}
   return true;
  }
 }
 await readyForExport(owner);const content=exportContent(kind,opts);
 const r=await api('/api/save-as',{kind,name,content});return r.saved;
}
function exportDialog(initial='html'){
 if(!book)return;
 $('#saveAsMenu').hidden=true;$('#exportMenu').hidden=true;
 const owner=book.id,body=popup('Save & export notebook'),form=el('div','export-form');
 const list=el('div','export-format-list');
 let kind=exportFormats[initial]?initial:'html';
 const filename=el('input'),theme=el('select'),page=el('select'),outputs=el('input');filename.value=book.title||'Notebook';filename.setAttribute('aria-label','Export filename');
 for(const [value,label] of [['current','Current theme ('+currentNotebookTheme()+')'],['light','Light paper'],['dark','Dark document']]){const o=el('option','',label);o.value=value;theme.append(o)}theme.setAttribute('aria-label','Export theme');
 for(const [value,label] of [['a4','A4'],['letter','Letter']]){const o=el('option','',label);o.value=value;page.append(o)}page.setAttribute('aria-label','PDF page size');
 outputs.type='checkbox';outputs.checked=true;outputs.setAttribute('aria-label','Include saved outputs');
 const label=(t,input)=>{const l=el('label','export-field');l.append(el('span','',t),input);return l};
 const filenameField=label('Filename (extension added automatically)',filename),themeField=label('Appearance',theme),pageField=label('PDF page size',page),fields=el('div','export-fields');fields.append(themeField,pageField);
 const outputLabel=el('label','reader-option');outputLabel.append(outputs,document.createTextNode('Include saved code outputs'));
 const hint=el('p','export-hint'),status=el('div','export-status');status.setAttribute('role','status');
 const actions=el('div','export-footer');let busy=false;
 function opts(){return {theme:theme.value,page:page.value,outputs:outputs.checked}}
 async function operation(fn){
  if(busy)return;busy=true;for(const b of form.querySelectorAll('button'))b.disabled=true;status.textContent='Preparing…';
  try{if(book?.id!==owner)throw Error('Notebook changed. Reopen export options.');await fn();status.textContent='Ready.'}
  catch(e){status.textContent=e.message||String(e)}
  finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false}
 }
 const preview=button('Preview document',()=>operation(()=>openExportPreview(opts())),''),downloadBtn=button('Download',()=>operation(async()=>{await readyForExport(owner);download(exportFilename(filename.value,kind),exportContent(kind,opts()),exportFormats[kind].mime);toast('Export prepared')}));
 const save=button('Choose location…',()=>{
   if(kind==='json'){saveAppearance();$('#advancedDialog').close();explorerPicker('save_as');return}
   operation(async()=>{if(kind==='print'){await openExportPreview(opts(),true);return}
     const saved=await chooseExportFile(kind,exportFilename(filename.value,kind),opts(),owner);if(saved)toast('Saved to chosen location')
   })
 },'primary');
 function paint(){
  list.replaceChildren();for(const [k,f] of Object.entries(exportFormats)){const b=button('',()=>{kind=k;paint()},'export-choice'+(kind===k?' selected':''));b.setAttribute('aria-pressed',String(kind===k));b.append(el('strong','',f.label+' ('+f.ext+')'),el('small','',f.desc));list.append(b)}
  const documentFormat=['html','print'].includes(kind);
  pageField.hidden=kind!=='print';themeField.hidden=kind==='json';outputLabel.hidden=kind==='json';filenameField.hidden=kind==='json'||kind==='print';
  preview.hidden=!documentFormat;downloadBtn.hidden=kind==='print';save.textContent=kind==='print'?'Print / Save as PDF':kind==='json'?'Save editable copy…':'Choose location…';
  hint.textContent=kind==='json'?'Editable Save As creates an independent notebook at your selected path, keeps all cells and uses the active theme. Download makes a portable copy.':kind==='print'?'Your browser opens the PDF print dialog. Select Save as PDF and enable Background graphics if necessary. The document preserves the selected theme; the PDF is read-only.':kind==='html'?'Offline HTML preserves the document theme, formatting, drawings and saved outputs. It does not run code; open the editable notebook in InkLab to execute it.':kind==='ipynb'?'Python cells are runnable in a configured Jupyter environment. Other languages become reference notes. Jupyter controls its own appearance; theme preference is stored in metadata.':'Markdown includes code, notes, embedded figures and optional outputs. Markdown viewers control their own appearance and may not render embedded image data.';
  status.textContent='';
 }
 actions.append(preview,downloadBtn,save);form.append(list,filenameField,fields,outputLabel,hint,status,actions);body.append(form);paint();
}
$('#saveAsHtml').onclick=()=>exportDialog('html');$('#saveAsPdf').onclick=()=>exportDialog('print');$('#saveAsMd').onclick=()=>exportDialog('md');$('#saveAsJupyter').onclick=()=>exportDialog('ipynb');
$('#exportOptionsBtn').onclick=()=>exportDialog('html');$('#shareOptionsBtn').onclick=()=>exportDialog('html');
$$('[data-export]').forEach(b=>b.onclick=()=>exportDialog(b.dataset.export));
$('#saveAsJson').onclick=()=>{saveAppearance();$('#saveAsMenu').hidden=true;explorerPicker('save_as')};
const priorShareClick=$('#shareLive').onclick;$('#shareLive').onclick=()=>{saveAppearance();priorShareClick()};

const oldSaveAsFormat=saveAs;
saveAs=function(kind='json'){saveAppearance();if(kind==='json')return oldSaveAsFormat(kind);return exportDialog(kind==='pdf'?'print':kind)};
