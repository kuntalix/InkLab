'use strict';
const indentationPatchVersion=document.querySelector('#sidebar .version');
if(indentationPatchVersion)indentationPatchVersion.textContent='v4.0';
// InkLab v3: local runtime configuration, code workbench and study tools.
const runtimeKeys={java:'jdk',python:'python',cpp:'cpp',c:'c',javascript:'javascript',go:'go',rust:'rust',kotlin:'kotlin',powershell:'powershell',git:'git',vscode:'vscode'};
const displayTools={...LANG,git:'Git',vscode:'VS Code'};
const v3Words={
 go:'package import func var const type struct interface map chan go defer select range for if else switch case default return break continue fallthrough nil true false fmt Println Printf Scan Sprintf len cap append make new panic recover',
 rust:'fn let mut pub crate use struct enum impl trait match if else loop while for in return break continue mod self Self super as const static move ref unsafe async await dyn Box Vec String Option Result Some None Ok Err println print dbg',
 kotlin:'fun val var class object interface data sealed enum abstract override open private public protected internal import package if else when for while do return break continue is in as null true false println print readln listOf mutableListOf arrayOf intArrayOf mapOf',
 powershell:'function param if else elseif foreach for while do switch try catch finally return throw break continue Write-Output Write-Host Get-ChildItem Get-Content Set-Location Get-Location Test-Path Select-Object Where-Object ForEach-Object'
};
Object.entries(v3Words).forEach(([lang,words])=>{languageWords[lang]=words;wordSets[lang]=new Set(words.split(' '))});
snippetCatalog.go=[['main','package main\nimport "fmt"\nfunc main() {\n    ◊\n}','Go program'],['print','fmt.Println(◊)','Print value'],['fori','for i := 0; i < ◊; i++ {\n    \n}','Indexed loop']];
snippetCatalog.rust=[['main','fn main() {\n    ◊\n}','Rust program'],['print','println!("{}", ◊);','Print value'],['fori','for i in 0..◊ {\n    \n}','Range loop']];
snippetCatalog.kotlin=[['main','fun main() {\n    ◊\n}','Kotlin program'],['print','println(◊)','Print value'],['fori','for (i in 0 until ◊) {\n    \n}','Range loop']];
snippetCatalog.powershell=[['write','Write-Output ◊','Write output'],['get','Get-ChildItem ◊','List items']];
function cellPayload(c){return {id:book?.id,cell:c.id,lang:c.lang,code:c.code||'',stdin:c.stdin||'',javaMode:c.javaMode||'program',files:c.files||[],jars:c.jars||[],mainClass:c.mainClass||'',expression:c.expression||'',nodeHelpers:!!c.nodeHelpers,timeout:c.timeout||60}}
function cleanTasks(v){return Array.isArray(v)?v.slice(0,120).filter(x=>x&&typeof x.text==='string').map(x=>({id:uid(),text:x.text.slice(0,500),done:!!x.done,due:StudyCore.validDate(x.due),priority:!!x.priority,kind:StudyCore.kind(x.kind)})):[]}
function importCodeExtras(x){
 const string=(s,n)=>String(s||'').slice(0,n);
 return {javaMode:['program','notebook','dsa'].includes(x.javaMode)?x.javaMode:'program',files:Array.isArray(x.files)?x.files.slice(0,20).filter(f=>f&&/^[A-Za-z_$][\w$]*\.java$/.test(f.name||'')).map(f=>({name:f.name,code:string(f.code,300000)})):[],jars:[],mainClass:string(x.mainClass,150),expression:string(x.expression,20000),nodeHelpers:!!x.nodeHelpers,
 testCases:Array.isArray(x.testCases)?x.testCases.slice(0,8).filter(t=>t&&typeof t==='object').map(t=>({name:string(t.name,100),input:string(t.input,200000),expected:string(t.expected,20000),expression:string(t.expression,20000)})):[],history:Array.isArray(x.history)?x.history.slice(-10).filter(h=>h&&typeof h.code==='string').map(h=>({date:string(h.date,80),label:string(h.label,80),code:string(h.code,200000)})):[],mistakes:Array.isArray(x.mistakes)?x.mistakes.slice(0,20).filter(m=>m&&typeof m.issue==='string').map(m=>({date:string(m.date,80),issue:string(m.issue,8000),note:string(m.note,5000),code:string(m.code,10000)})):[],breakpoints:Array.isArray(x.breakpoints)?x.breakpoints.filter(n=>Number.isInteger(n)&&n>0&&n<100000).slice(0,100):[]};
}
function choice(opts,value,label,change){const s=el('select','lab-select');s.setAttribute('aria-label',label);for(const [v,t] of opts){const o=el('option','',t);o.value=v;s.append(o)}s.value=value;s.onchange=()=>change(s.value);return s}
function labeledControl(label,ctrl){const box=el('label','lab-field');box.append(el('span','',label),ctrl);return box}
function labRow(...children){const row=el('div','lab-row');row.append(...children);return row}
function saveCodeSnapshot(c,label='Before run'){
 if(!c.code||c.code.length>200000)return false;
 const versions=c.history||(c.history=[]);if(versions.at(-1)?.code===c.code)return false;
 versions.push({date:new Date().toISOString(),label,code:c.code});if(versions.length>10)versions.splice(0,versions.length-10);mark();return true;
}
const runBaseV3=runCell;
runCell=async function(c,extra={}){if(!running.has(c.id))saveCodeSnapshot(c);return runBaseV3(c,extra)};
const originalCodeCell=codeCell;
codeCell=function(c,cell,head,spacer){
 originalCodeCell(c,cell,head,spacer);
 const editor=cell.querySelector('.code-input'),gutter=cell.querySelector('.gutter'),tools=el('div','lab-codebar');
 // One expandable professional editor keeps large notebooks lightweight (8 GB target).
 tools.append(button('▣ Pro editor',()=>openPro(c),'lab-pro'),button('✓ Test cases'+(c.testCases?.length?' · '+c.testCases.length:''),()=>testDialog(c)),button('▶ Debug / inspect',()=>debugDialog(c)),button('⋯ Code tools',()=>codeTools(c)));
 if(c.lang==='java'){
   const mode=choice([['program','Full program'],['notebook','Notebook / JShell'],['dsa','DSA solution']],c.javaMode||'program','Java execution mode',v=>{if(running.has(c.id))return;c.javaMode=v;c.output=null;mark();renderCells()});
   mode.disabled=running.has(c.id);tools.prepend(mode);
   if(c.javaMode==='notebook')tools.append(button('Reset Java kernel',async()=>{if(running.size)return toast('Stop execution first');try{await api('/api/java/reset',{id:book.id});toast('Java notebook kernel reset')}catch(e){toast(e.message)}}));
   else tools.append(button('Files / JARs'+(c.files?.length?' · '+c.files.length:''),()=>workspaceDialog(c)));
 }
 if(c.lang==='sql')tools.append(button('SQL examples',()=>sqlExamples(c)));
 if(c.lang==='html')tools.append(button('Web playground',()=>openPro(c)));
 const area=cell.querySelector('.code-area');area.before(tools);
 if(c.lang==='java'&&c.javaMode==='dsa'){
   const box=el('div','lab-mode-panel');const expr=field('Java call expression, e.g. new Solution().sum(new int[]{1,2})',c.expression||'');expr.oninput=()=>{c.expression=expr.value;mark()};box.append(labeledControl('Method call for Run (test cases can have their own calls)',expr));area.after(box)
 }
 if(c.lang==='java'&&c.javaMode==='notebook'){
   cell.querySelector('.stdin-area:not(.execution-settings)')?.setAttribute('hidden','');
   const hint=el('p','lab-inline-hint','JShell keeps variables and methods in this notebook until reset. For Scanner / full programs, switch to Full program.');area.after(hint)
 }
 // Diagnostics of the exact import error shown by the user, without requiring an API.
 const diagnostics=el('div','lab-diagnostic');diagnostics.hidden=true;area.after(diagnostics);
 let timer;
 function lint(){
   clearTimeout(timer);timer=setTimeout(async()=>{
     if(!cell.isConnected)return;
     if(!StudyCore.prefs.diagnostics){diagnostics.hidden=true;return}
     const source=editor.value;
     if(c.lang!=='java'&&c.lang!=='python'){diagnostics.hidden=true;return}
     try{const r=await api('/api/diagnostics',{lang:c.lang,code:source});if(!cell.isConnected||source!==editor.value)return;
       const errors=r.items||[];diagnostics.replaceChildren();diagnostics.hidden=!errors.length;
       if(errors.length){const first=errors[0];diagnostics.append(el('span','', '⚠ Line '+(first.line||1)+' · '+first.message),button('Review fixes ('+errors.length+')',()=>diagnosticsDialog(c),'ghost'))}
     }catch{}
   },450);
 }
 editor.addEventListener('input',lint);editor.addEventListener('focus',lint);if(c.lang==='java'&&/\bimport\s+java\.\*\s*;/.test(editor.value))lint();
 if(c.lang==='python'){
    gutter.title='Click a line number to toggle a breakpoint';gutter.classList.add('breakpoint-gutter');
    function paintBreakpoints(){const lines=editor.value.split('\n').length;if(gutter.childElementCount===lines){
     for(const node of gutter.children)node.classList.toggle('breakpoint',(c.breakpoints||[]).includes(Number(node.dataset.line)));
     return
    }gutter.replaceChildren();for(let i=1;i<=lines;i++){const span=el('span',(c.breakpoints||[]).includes(i)?'breakpoint':'',String(i));span.dataset.line=i;gutter.append(span)}}
    gutter.addEventListener('click',e=>{const n=Number(e.target.dataset.line);if(!n)return;c.breakpoints=c.breakpoints||[];if(c.breakpoints.includes(n))c.breakpoints=c.breakpoints.filter(x=>x!==n);else c.breakpoints.push(n);mark();paintBreakpoints()});
    editor.addEventListener('input',paintBreakpoints);paintBreakpoints()
 }
};
const originalOutput=paintOutput;
paintOutput=function(c,out){
 originalOutput(c,out);if(running.has(c.id)||!c.output)return;
 const res=c.output;
 if(res.tests){const list=el('div','lab-test-results');list.append(el('h3','',res.checked?res.passed+'/'+res.checked+' tests passed':'Benchmark results'));for(const t of res.tests){
    const item=el('section','lab-result-card');item.append(labRow(el('strong','',t.name),el('span',t.passed===true?'runtime-ready':t.passed===false?'runtime-missing':'book-meta',t.passed===true?'PASS':t.passed===false?'FAIL':t.status.toUpperCase()),el('span','book-meta',t.elapsedMs+' ms')));
    const grid=el('div','lab-two');for(const [label,value] of [['Expected',t.expected],['Actual',t.actual]]){const b=el('div');b.append(el('span','book-meta',label),el('pre','',value||'(empty)'));grid.append(b)}item.append(grid);list.append(item)
 }out.append(list)}
 if(res.tables?.length){const wrap=el('div','lab-inspector');wrap.append(el('h3','','Query results'));for(const [i,t] of res.tables.entries()){const search=field('Filter displayed rows'),pane=el('div','sql-table-wrap'),table=el('table','lab-table sql-table'),head=el('thead'),tr=el('tr');for(const name of t.columns)tr.append(el('th','',name));head.append(tr);table.append(head);const tbody=el('tbody');table.append(tbody);pane.append(table);const paint=()=>{tbody.replaceChildren();const q=search.value.toLowerCase();for(const row of t.rows.filter(r=>r.some(x=>String(x??'NULL').toLowerCase().includes(q)))){const tr=el('tr');for(const x of row)tr.append(el('td','',x??'NULL'));tbody.append(tr)}};search.oninput=paint;paint();const csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';wrap.append(labRow(search,button('Export shown result CSV',()=>download('query-'+(i+1)+'.csv',[t.columns,...t.rows].map(r=>r.map(csv).join(',')).join('\n'),'text/csv'))),pane);if(t.truncated)wrap.append(el('p','book-meta','Table preview limited to 100 rows / 16 columns.'));}out.append(wrap)}
 if(res.variables?.length){const d=el('details','lab-inspector');d.append(el('summary','','Variables · '+res.variables.length),variableTable(res.variables));out.append(d)}
 if(res.status==='error'){out.append(labRow(button('Explain / quick fix',()=>diagnosticsDialog(c)),button('Save to mistake notebook',()=>saveMistake(c)),button('Ask AI',()=>openAI('Explain this error and suggest a minimal correction.\n'+c.lang+'\n'+c.code+'\n'+res.output))))}
};
function variableTable(vars){const table=el('table','lab-table'),thead=el('thead'),header=el('tr');for(const t of ['Name','Type','Value'])header.append(el('th','',t));thead.append(header);table.append(thead);const tbody=el('tbody');for(const v of vars||[]){const row=el('tr');row.append(el('td','',v.name),el('td','',v.type),el('td','mono',v.value));tbody.append(row)}table.append(tbody);return table}
async function diagnosticsDialog(c){
 const body=popup('Code diagnostics');const source=c.code,owner=book?.id;body.textContent='Checking…';
 try{const r=await api('/api/diagnostics',{lang:c.lang,code:source,output:c.output?.output||''});if($('#dialogTitle').textContent!=='Code diagnostics')return;body.replaceChildren();
  body.append(el('p','book-meta','Local rules explain common errors. Suggestions are reviewed before changing your code.'));
  if(!r.items.length)body.append(el('p','','No known issue detected. This is not a full compiler check.'));
  for(const item of r.items){const x=card(item.line?'Line '+item.line:'Compiler explanation',item.message);
    if(item.after!==undefined||item.insert!==undefined){x.append(el('pre','lab-fix',item.after!==undefined?'− '+item.before+'\n+ '+item.after:'+ '+item.insert.trim()),button('Apply this fix',()=>{
      if(book?.id!==owner||c.code!==source||running.has(c.id))return toast('Code changed; reopen diagnostics.');
      saveCodeSnapshot(c,'Before quick fix');c.code=item.after!==undefined?source.replace(item.before,item.after):source.slice(0,item.position)+item.insert+source.slice(item.position);
      mark();renderCells();$('#advancedDialog').close();toast('Fix applied. Run to verify.')
    },'primary'))}
    if(item.line)x.append(button('Go to line',()=>{$('#advancedDialog').close();goToCodeLine(c,item.line)}));body.append(x)
  }
 }catch(e){body.textContent=e.message}
}
function codeTools(c){
 const body=popup('Code tools');body.append(el('p','book-meta',LANG[c.lang]+' · tools apply to this cell.'));
 const options=[['Code history & comparison',()=>historyDialog(c)],['Complexity estimate',()=>estimateCell(c)],['Explain errors / quick fixes',()=>diagnosticsDialog(c)],['Benchmark input cases',()=>testDialog(c,true)],['Copy source',()=>copyCodeText(c.code,'Code copied')],['Export source file(s)',()=>exportCellSource(c)],['Open exported workspace in VS Code',()=>openVSCode(c)],['Save a mistake',()=>saveMistake(c,true)],['Ask AI about this code',()=>openAI('Explain this code and suggest improvements:\n'+c.code)]];
 const grid=el('div','lab-tool-grid');for(const [label,fn] of options)grid.append(button(label,fn));body.append(grid)
}
async function exportCellSource(c){
 try{const r=await api('/api/source/export',cellPayload(c));for(const [name,source] of Object.entries(r.files))download(name,source,'text/plain');toast('Source export prepared')}catch(e){toast(e.message)}
}
async function openVSCode(c){
 if(!confirm('Export a fresh copy of this code to a local workspace and open it in VS Code? Changes in VS Code will not automatically update the notebook.'))return;
 try{const r=await api('/api/source/vscode',cellPayload(c));toast('Opened export: '+r.path)}catch(e){toast(e.message)}
}
function workspaceDialog(c){
 if(c.lang!=='java')return;
 const body=popup('Java source files & dependencies');
 c.files=c.files||[];c.jars=c.jars||[];
 const owner=book.id;
 function paint(){
  body.replaceChildren();body.append(el('p','book-meta','Main code cell and additional .java files compile together. JAR files are referenced locally; never include untrusted libraries.'));
  const main=field('Optional fully qualified main class',c.mainClass||'');main.oninput=()=>{c.mainClass=main.value;mark()};body.append(labeledControl('Main class override (leave blank to auto-detect)',main));
  for(const [i,f] of c.files.entries()){
    const section=card(f.name),name=field('Java filename',f.name),code=area('Java source',f.code);name.oninput=()=>{f.name=name.value;mark()};code.oninput=()=>{f.code=code.value;mark()};section.append(name,code,button('Remove file',()=>{if(confirm('Remove this extra Java source file?')){c.files.splice(i,1);mark();paint()}},'danger'));body.append(section)
  }
  body.append(button('＋ Add Java file',()=>{if(c.files.length>=20)return toast('Maximum 20 extra files');c.files.push({name:'Helper'+(c.files.length+1)+'.java',code:'class Helper'+(c.files.length+1)+' {\n}\n'});mark();paint()}));
  const dependencies=card('Local JAR dependencies','Select existing JARs such as a JDBC driver. Paths stay in the notebook; imported notebooks require reselecting paths.');
  for(const [i,p] of c.jars.entries()){dependencies.append(labRow(el('code','lab-path',p),button('Remove',()=>{c.jars.splice(i,1);mark();paint()})))}
  const jar=field('Absolute path to .jar');dependencies.append(jar,labRow(button('Add path',()=>{if(jar.value.trim()&&!c.jars.includes(jar.value.trim())){c.jars.push(jar.value.trim());mark();paint()}}),button('Browse JAR…',async()=>{try{const r=await api('/api/runtime/jar',{});if(r.path&&book?.id===owner){if(!c.jars.includes(r.path))c.jars.push(r.path);mark();paint()}}catch(e){toast(e.message)}})));
  const toggle=el('input');toggle.type='checkbox';toggle.checked=!!c.nodeHelpers;toggle.onchange=()=>{c.nodeHelpers=toggle.checked;mark()};const lbl=el('label','lab-check');lbl.append(toggle,document.createTextNode(' Supply basic ListNode and TreeNode classes in DSA mode'));dependencies.append(lbl,el('p','book-meta','With helpers enabled, DSA expressions can use InkLabRunner.list(1,2,3) and InkLabRunner.tree(1,2,3,null,4). Returned nodes are formatted as lists.'));body.append(dependencies)
 }
 paint()
}
function testDialog(c,benchmark=false){
 const body=popup(benchmark?'Benchmark cases':'Local test cases');
 if(c.lang==='java'&&c.javaMode==='notebook'){body.append(el('p','','Test cases execute isolated full programs. Select Full program or DSA solution mode.'));return}
 if(['sql','html','powershell'].includes(c.lang)){body.append(el('p','','Choose a program language for test cases.'));return}
 c.testCases=c.testCases||[];if(!c.testCases.length)c.testCases.push({name:'Case 1',input:'',expected:'',expression:''});
 const dsa=c.lang==='java'&&c.javaMode==='dsa';
 function paint(){
  body.replaceChildren();body.append(el('p','book-meta',benchmark?'Each case runs once in a fresh process. Measured wall time includes compilation/startup; not a Big-O proof.':'Each case runs in a fresh process. Compare actual and expected output after trimming outer whitespace. Test cases are saved in the notebook.'));
  for(const [i,t] of c.testCases.entries()){
   const x=card('Case '+(i+1)),name=field('Case name',t.name||'Case '+(i+1));name.oninput=()=>{t.name=name.value;mark()};
   const input=area('Standard input',t.input||'');input.rows=3;input.oninput=()=>{t.input=input.value;mark()};
   const expected=area('Expected output',t.expected||'');expected.rows=3;expected.oninput=()=>{t.expected=expected.value;mark()};
   x.append(name);if(dsa){const expr=area('Java expression, e.g. new Solution().sum(new int[]{1,2})',t.expression||c.expression||'');expr.rows=2;expr.oninput=()=>{t.expression=expr.value;mark()};x.append(labeledControl('Method call',expr))}else x.append(labeledControl('Input',input));
   if(!benchmark)x.append(labeledControl('Expected output',expected));
   x.append(button('Remove case',()=>{c.testCases.splice(i,1);mark();paint()},'danger'));body.append(x)
  }
  const add=button('＋ Add case',()=>{if(c.testCases.length>=8)return toast('Maximum 8 cases per run');c.testCases.push({name:'Case '+(c.testCases.length+1),input:'',expected:'',expression:''});mark();paint()});
  const run=button(benchmark?'Benchmark all':'Run tests',()=>{
    if(!c.testCases.length)return toast('Add a test case');
    if(dsa&&c.testCases.some(t=>!(t.expression||c.expression||'').trim()))return toast('Every DSA case needs a Java method call');
    mark();$('#advancedDialog').close();runCell(c,{task:'tests',persistent:false,stdin:'',cases:c.testCases.map(t=>({...t,expression:t.expression||c.expression||'',benchmark}))})
  },'primary');run.disabled=running.has(c.id);body.append(labRow(add,run))
 }
 paint()
}
function historyDialog(c){
 const body=popup('Code version history');const owner=book.id;
 function paint(){
  body.replaceChildren();body.append(el('p','book-meta','Keeps up to 10 distinct code snapshots per cell (saved before execution or manually).'));
  body.append(button('Save current snapshot',()=>{if(saveCodeSnapshot(c,'Manual checkpoint'))toast('Snapshot saved');else toast('No new code to snapshot');paint()},'primary'));
  for(const version of [...(c.history||[])].reverse()){
   const section=card(version.label||'Snapshot',new Date(version.date).toLocaleString());
   section.append(labRow(button('Compare with current',()=>compareCode(body,c,version)),button('Restore',()=>{if(book?.id!==owner||running.has(c.id))return;if(!confirm('Restore this version? Current code is checkpointed first.'))return;saveCodeSnapshot(c,'Before restore');c.code=version.code;mark();renderCells();$('#advancedDialog').close()})));
   body.append(section);
  }
 }
 paint()
}
function compareCode(body,c,v){
 const old=v.code.split('\n'),now=c.code.split('\n'),grid=el('div','lab-two compare-grid');for(const [label,lines,other] of [['Saved version',old,now],['Current',now,old]]){const col=el('div');col.append(el('h3','',label));const pre=el('pre','compare-code');lines.slice(0,500).forEach((l,i)=>pre.append(el('span',l===other[i]?'':'changed',String(i+1).padStart(3)+'  '+l+'\n')));col.append(pre);grid.append(col)}body.replaceChildren(button('Back',()=>historyDialog(c)),el('p','book-meta','Line-by-line comparison. Changed or shifted lines are highlighted.'),grid)
}
function saveMistake(c,manual=false){
 const body=popup('Save coding mistake'),issue=area('What went wrong?',manual?'':c.output?.output||''),note=area('What I learned / corrected approach');
 body.append(labeledControl('Error or mistake',issue),labeledControl('Your explanation / correction',note),button('Save mistake',()=>{
  if(!issue.value.trim())return toast('Describe the mistake');c.mistakes=c.mistakes||[];if(c.mistakes.length>=20)return toast('This cell has 20 saved mistakes; remove one first.');
  c.mistakes.push({date:new Date().toISOString(),issue:issue.value.slice(0,8000),note:note.value.slice(0,5000),code:c.code.slice(0,10000)});mark();$('#advancedDialog').close();toast('Mistake saved with the code cell')
 },'primary'))
}
$('#mistakesBtn').onclick=()=>{
 const body=popup('Mistake notebook');if(!book){body.append(el('p','','Open a notebook to view saved mistakes.'));return}
 body.append(el('p','book-meta','Mistakes saved in this notebook, linked to the original code cells.'));
 let count=0;for(const c of book.cells){for(const [i,m] of (c.mistakes||[]).entries()){count++;const item=card(LANG[c.lang]||'Code',new Date(m.date).toLocaleString());const note=area('What I learned',m.note||'');note.oninput=()=>{m.note=note.value;mark()};const details=el('details');details.append(el('summary','','Code snapshot'),el('pre','',m.code||''));item.append(el('pre','',m.issue),note,details,labRow(button('Open cell',()=>{$('#advancedDialog').close();showCell(c.id)}),button('Delete mistake',()=>{if(confirm('Remove saved mistake?')){c.mistakes.splice(i,1);mark();$('#mistakesBtn').click()}},'danger')));body.append(item)}}
 if(!count)body.append(el('p','','Use “Save to mistake notebook” under a failed execution, or Code tools → Save a mistake.'))
};
let revisionMode=false;const revealed=new Set();
function applyRevision(){
 document.body.classList.toggle('revision-mode',revisionMode);
 const b=$('#revisionBtn');b.classList.toggle('selected',revisionMode);b.textContent=revisionMode?'◉ Exit revision mode':'◉ Revision mode';
 if(!book)return;
 for(const c of book.cells){
   const cell=document.getElementById('cell-'+c.id);if(!cell)continue;
   const hidden=revisionMode&&typeof readerHideAnswers!=='undefined'&&readerHideAnswers&&!!c.problemId&&!revealed.has(c.id);
   cell.classList.toggle('solution-hidden',hidden);cell.querySelector('.reveal-solution')?.remove();
   if(hidden){const reveal=button('Reveal saved '+(c.type==='code'?'solution':c.type==='draw'?'drawing':'notes'),()=>{revealed.add(c.id);applyRevision()},'reveal-solution');cell.append(reveal)}
 }
}
const baseRenderV3=renderCells;renderCells=function(){baseRenderV3();applyRevision()};
function sqlExamples(c){
 const body=popup('SQLite playground');body.append(el('p','book-meta','SQL uses a fresh in-memory database unless “Replay earlier cells” is enabled. This is SQLite syntax, not a MySQL server.'));
 const examples={Table:'CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, marks INTEGER);\nINSERT INTO students VALUES (1,\'Asha\',85),(2,\'Ravi\',92);\nSELECT * FROM students;','Aggregation':'WITH scores(name, marks) AS (VALUES (\'Asha\',85),(\'Ravi\',92)) SELECT AVG(marks) AS average FROM scores;','Join':'CREATE TABLE students(id INT, name TEXT);\nCREATE TABLE scores(id INT, marks INT);\nINSERT INTO students VALUES(1,\'Asha\');\nINSERT INTO scores VALUES(1,85);\nSELECT name, marks FROM students JOIN scores USING(id);'};
 for(const [label,src] of Object.entries(examples)){const box=card(label);box.append(el('pre','',src),button('Use example',()=>{if(!c.code||confirm('Replace current SQL?')){saveCodeSnapshot(c,'Before template');c.code=src;mark();renderCells();$('#advancedDialog').close()}}));body.append(box)}
}
let runtimeGeneration=0;
showRuntimeDetails=async function(){
 const gen=++runtimeGeneration,wrap=$('#runtimeList');wrap.textContent='Inspecting local toolchains…';
 try{
  const data=await api('/api/runtime-details',{});if(gen!==runtimeGeneration)return;
  wrap.replaceChildren();const order=['java','python','cpp','c','javascript','sql','html','go','rust','kotlin','powershell','git','vscode'];
  const lead=el('div','lab-runtime-note');lead.append(el('strong','','Select once, use in every notebook'),el('p','book-meta','Auto uses a detected executable. A saved path takes precedence. “Test” compiles/runs a small program with input 41 and checks for output 42.'));wrap.append(lead);
  for(const k of order){
    const v=data.tools[k];if(!v)continue;const key=runtimeKeys[k],section=el('section','runtime-card'),head=labRow(el('strong','',displayTools[k]),el('span',v.ready?'runtime-ready':'runtime-missing',v.ready?'✓ Detected':'Not ready'));
    section.append(head,el('div','runtime-version',v.version),el('div','runtime-path',v.path||'Executable not found'));
    for(const [name,item] of Object.entries(v.components||{}))section.append(el('p','book-meta',name+' · '+item.version+' · '+(item.path||'Not found')));
    if(key){
      const path=field(key==='jdk'?'JDK installation folder':'Absolute executable path',data.settings?.[key]||v.path||'');path.classList.add('runtime-path-input');
      const mode=el('p','book-meta',data.settings?.[key]?'Manual path saved':'Automatic detection');
      const status=el('div','lab-status');const controls=labRow();
      const browse=button('Browse…',async()=>{browse.disabled=true;try{const r=await api('/api/runtime/choose',{key});if(r.path)path.value=r.path}catch(e){status.textContent=e.message}finally{browse.disabled=false}});
      const save=button('Save path',async()=>{save.disabled=true;try{await api('/api/runtime/save',{settings:{[key]:path.value}});toast('Saved '+displayTools[k]+' runtime');showRuntimeDetails()}catch(e){status.textContent=e.message;save.disabled=false}},'primary');
      const reset=button('Auto-detect',async()=>{try{await api('/api/runtime/save',{settings:{[key]:''}});showRuntimeDetails()}catch(e){status.textContent=e.message}});
      controls.append(browse,save,reset);
      if(!['vscode','git'].includes(k)){const test=button('Test compile & run',async()=>{test.disabled=true;status.textContent='Testing…';try{const r=await api('/api/runtime/test',{lang:k});status.textContent=(r.verified?'✓ Verified':'✕ Test failed')+'\n'+(r.output||'');status.classList.toggle('runtime-ready',!!r.verified)}catch(e){status.textContent=e.message}finally{test.disabled=false}});controls.append(test)}
      section.append(mode,path,controls,status);
    }else section.append(el('p','book-meta',k==='sql'?'SQLite is built in. No database installation required.':'HTML is rendered in a sandboxed preview.'));
    if(!v.ready&&runtimeHelp[k]?.[1]){const a=el('a','practice-source','Installation guide ↗');a.href=runtimeHelp[k][1];a.target='_blank';a.rel='noopener noreferrer';section.append(a)}wrap.append(section)
  }
  const pkg=el('section','runtime-card');pkg.append(el('strong','','Optional Python libraries'));for(const [name,ready] of Object.entries(data.packages)){pkg.append(labRow(el('span','',name),el('span',ready?'runtime-ready':'runtime-missing',ready?'Installed':'Not installed')))}
  const cmd='"'+data.pythonExecutable+'" -m pip install numpy pandas matplotlib sympy pymupdf pillow jedi';
  pkg.append(el('pre','runtime-command',cmd),button('Copy optional install command',()=>copyCodeText(cmd,'Command copied')),el('p','book-meta','Install only if needed. Python libraries use the selected interpreter; PDF/LaTeX/OCR server features may additionally require packages in the Python that starts InkLab.'));wrap.append(pkg)
 }catch(e){if(gen===runtimeGeneration)wrap.textContent=e.message}
};
function debugDialog(c){
 if(c.lang!=='python'){
  const body=popup('Variables & dry run');body.append(el('p','book-meta','Live source breakpoints currently support Python. Java notebook mode shows JShell variables after execution. For algorithm demonstrations, use the DSA Lab cell.'));
  if(c.output?.variables?.length)body.append(variableTable(c.output.variables));
  body.append(button('Add DSA visualization',()=>{$('#advancedDialog').close();addCell('visual')}));return
 }
 if(running.size)return toast('Stop existing executions before debugging.');
 const body=popup('Python debugger');const input=area('Pre-filled program input (one value per line)',c.stdin||'');input.rows=3;
 const points=field('Breakpoints: line numbers separated by commas',(c.breakpoints||[]).join(', '));let sessionId=null,pollTimer=null,closing=false,trace=[],index=-1;
 const controls=labRow(),status=el('div','lab-debug-status','Ready'),source=el('pre','debug-source'),values=el('div','debug-values'),output=el('pre','debug-output'),timeline=el('div','lab-row');
 const lines=c.code.split('\n');
 function showFrame(frame){
  source.replaceChildren();for(const [i,l] of lines.slice(0,500).entries()){const line=el('div',frame?.line===i+1?'debug-current':'');line.append(el('span','debug-number',String(i+1)),el('span','',l||' '));source.append(line)}
  if(frame?.line)source.querySelector('.debug-current')?.scrollIntoView({block:'nearest'});
  values.replaceChildren();if(frame){values.append(el('p','book-meta','Line '+frame.line+' · '+frame.function+' · step '+frame.step),variableTable(frame.variables||[]))}else values.textContent='No variables yet.'
 }
 const previous=button('◀ Previous recorded',()=>{if(index>0){index--;showFrame(trace[index]);timelineLabel.textContent=(index+1)+' / '+trace.length}});
 const next=button('Next recorded ▶',()=>{if(index<trace.length-1){index++;showFrame(trace[index]);timelineLabel.textContent=(index+1)+' / '+trace.length}});
 const timelineLabel=el('span','book-meta','0 / 0');timeline.append(previous,timelineLabel,next);
 async function command(action){if(!sessionId)return;try{await api('/api/debug/command',{id:sessionId,action});if(action==='stop')status.textContent='Stopping…';step.disabled=true;cont.disabled=true}catch(e){status.textContent=e.message}}
 const step=button('Step line',()=>command('step'),'primary'),cont=button('Continue to breakpoint',()=>command('continue')),stop=button('■ Stop',()=>command('stop'),'danger');
 step.disabled=cont.disabled=stop.disabled=true;
 async function poll(){
  if(closing||!sessionId)return;
  try{const r=await api('/api/debug/poll',{id:sessionId});if(closing)return;status.textContent=r.status==='paused'?'Paused at line '+r.frame?.line:r.status;
   const changed=(r.trace||[]).at(-1)?.step!==trace.at(-1)?.step;trace=r.trace||[];if(changed||index<0||index>=trace.length){index=trace.length-1;showFrame(r.frame)}timelineLabel.textContent=(index+1)+' / '+trace.length;
   output.textContent=(r.output||'')+(r.error?'\n'+r.error:'');step.disabled=cont.disabled=!r.paused;stop.disabled=r.done;
   if(!r.done)pollTimer=setTimeout(poll,r.paused?500:200);else{sessionId=null;start.disabled=false;runTo.disabled=false;toast('Debugger '+r.status)}
  }catch(e){status.textContent=e.message;sessionId=null;start.disabled=false;runTo.disabled=false}
 }
 async function launch(mode){
  if(sessionId)return;
  const bp=points.value.trim()?points.value.split(/[ ,]+/).map(Number):[];
  if(bp.some(n=>!Number.isInteger(n)||n<1||n>lines.length))return toast('Enter valid line numbers');
  c.breakpoints=bp;mark();start.disabled=runTo.disabled=true;status.textContent='Starting…';
  try{const r=await api('/api/debug/start',{code:c.code,stdin:input.value,breakpoints:bp,mode});sessionId=r.id;stop.disabled=false;
    if(closing){await api('/api/debug/command',{id:sessionId,action:'stop'});return}poll()
  }catch(e){status.textContent=e.message;start.disabled=runTo.disabled=false}
 }
 const start=button('Start stepping',()=>launch('step'),'primary'),runTo=button('Run to breakpoint',()=>launch('continue'));
 controls.append(start,runTo,step,cont,stop);body.append(el('p','book-meta','Python runs in a separate process. Each step pauses before the highlighted line. Supply stdin before starting. Execution stops at 10,000 line events or five minutes. The last 300 recorded frames are replayable.'),labeledControl('Breakpoints',points),labeledControl('Input',input),controls,status,timeline);
 const grid=el('div','lab-two debug-grid');grid.append(source,values);body.append(grid,el('h3','','Output'),output);showFrame(null);
 $('#advancedDialog').addEventListener('close',()=>{closing=true;clearTimeout(pollTimer);if(sessionId)api('/api/debug/command',{id:sessionId,action:'stop'}).catch(()=>{})},{once:true})
}
$('#terminalBtn').onclick=()=>{
 if(!book)return toast('Open a notebook first.');
 const body=popup('PowerShell terminal'),owner=book.id;
 body.append(el('p','book-meta','A local PowerShell command stream in a dedicated notebook folder. Commands use your account permissions. Full-screen terminal applications and native TTY interactions are not supported. Session closes after five minutes.'));
 const output=el('pre','terminal-output','Not connected.'),input=field('Type a PowerShell command'),state=el('p','book-meta',''),form=el('form','lab-row');
 let id=null,closed=false,timer=null,busy=false,active=false;
 async function stop(){if(id)try{await api('/api/exec/stop',{jobId:id})}catch(e){toast(e.message)}}
 async function poll(){if(!id||closed)return;try{const r=await api('/api/exec/poll',{jobId:id});output.textContent=r.output||'';output.scrollTop=output.scrollHeight;state.textContent=r.state;active=!!r.acceptsInput;input.disabled=!active||busy;send.disabled=input.disabled;if(r.state!=='done')timer=setTimeout(poll,250);else{id=null;launch.disabled=false;stopBtn.disabled=true}}catch(e){state.textContent=e.message;id=null;launch.disabled=false}}
 const launch=button('Start PowerShell',async()=>{if(id||busy)return;launch.disabled=true;try{const r=await api('/api/exec/start',{id:owner,lang:'powershell',code:'',stdin:'',task:'terminal',timeout:300});id=r.jobId;stopBtn.disabled=false;if(closed){await stop();return}poll()}catch(e){state.textContent=e.message;launch.disabled=false}},'primary');
 const stopBtn=button('Stop',stop,'danger');stopBtn.disabled=true;
 const send=el('button','primary','Send');send.type='submit';send.disabled=true;input.disabled=true;
 form.onsubmit=async e=>{e.preventDefault();if(!active||busy||!id)return;busy=true;const val=input.value;try{await api('/api/exec/input',{jobId:id,line:val});input.value=''}catch(e){toast(e.message)}finally{busy=false;input.focus()}};
 form.append(input,send);body.append(labRow(launch,stopBtn),state,output,form);
 $('#advancedDialog').addEventListener('close',()=>{closed=true;clearTimeout(timer);stop()},{once:true})
};

// Monaco 0.52.2, vendored locally with original MIT license and third-party notices.
// Loaded only for the active professional editor; the notebook's fast inline editor remains.
let monacoPromise=null,proEditor=null,proModel=null,proOwner=null,proCell=null,proLint=null,proClosing=false,proVersion=0;
function loadMonaco(){
 if(window.monaco?.editor)return Promise.resolve(window.monaco);
 if(monacoPromise)return monacoPromise;
 monacoPromise=new Promise((resolve,reject)=>{
  const tag=el('script');tag.src='/vendor/monaco/vs/loader.js';tag.onload=()=>{
   window.require.config({paths:{vs:'/vendor/monaco/vs'}});
   window.require(['vs/editor/editor.main'],()=>resolve(window.monaco),reject)
  };tag.onerror=()=>reject(Error('Local professional editor could not load'));document.head.append(tag)
 }).then(m=>{
   const map={python:'python',java:'java',cpp:'cpp',c:'c',javascript:'javascript',sql:'sql',html:'html',go:'go',rust:'rust',kotlin:'kotlin',powershell:'powershell'};
   for(const [lang,id] of Object.entries(map)){
     if(!m.languages.getLanguages().some(l=>l.id===id))continue;
     m.languages.registerCompletionItemProvider(id,{triggerCharacters:lang==='python'?['.']:['.',':'],async provideCompletionItems(model,pos,context,cancelToken){
       const value=model.getValue(),offset=model.getOffsetAt(pos);
       const catalog=suggestionsFor(lang,value,offset,true);
       const suggestions=catalog.map(s=>{
         const start=model.getPositionAt(s.start),end=model.getPositionAt(s.end);
         const escapeSnippet=x=>x.replaceAll('$','\\$').replaceAll('}','\\}');
         return {label:s.label,kind:s.kind==='snippet'?m.languages.CompletionItemKind.Snippet:s.kind==='member'?m.languages.CompletionItemKind.Method:m.languages.CompletionItemKind.Text,detail:s.detail,insertText:escapeSnippet(s.insert.slice(0,s.cursor))+'$0'+escapeSnippet(s.insert.slice(s.cursor)),insertTextRules:m.languages.CompletionItemInsertTextRule.InsertAsSnippet,range:new m.Range(start.lineNumber,start.column,end.lineNumber,end.column)}
       });
       if((lang==='java'||lang==='python')&&/[.][A-Za-z_$\w]*$/.test(value.slice(0,offset))){
         try{
          const data=await api('/api/editor/completions',{lang,code:value,position:offset,jars:proCell?.jars||[]});
          if(!cancelToken?.isCancellationRequested){
           const word=model.getWordUntilPosition(pos),range=new m.Range(pos.lineNumber,word.startColumn,pos.lineNumber,word.endColumn);
           const actual=data.items||[],names=new Set(actual.map(x=>x.label));
           return {suggestions:[...actual.map(x=>({label:x.label,kind:x.kind==='method'||x.kind==='function'?m.languages.CompletionItemKind.Method:m.languages.CompletionItemKind.Field,detail:x.detail,insertText:x.label,range})),...suggestions.filter(x=>!names.has(x.label))]}
          }
         }catch{}
       }
       return {suggestions}
     }});
   }
   m.editor.defineTheme('inklab-night',{base:'vs-dark',inherit:true,rules:[],colors:{'editor.background':'#111827','editorLineNumber.foreground':'#6b7891','editorCursor.foreground':'#a89df7','editor.selectionBackground':'#34436b','editor.lineHighlightBackground':'#1d2739'}});
   return m
 });monacoPromise.catch(()=>{monacoPromise=null});return monacoPromise
}
async function openPro(c){
 if(running.has(c.id))return toast('Stop running code before editing in the professional editor.');
 if($('#proDialog').open)return;
 const generation=++proVersion;proCell=c;proOwner=book.id;proClosing=false;
 const host=$('#proEditor'),actions=$('#proActions'),footer=$('#proFooter');host.textContent='Loading local editor…';actions.replaceChildren();footer.replaceChildren();
 const question=$('#proQuestion');question.replaceChildren();const linked=book.cells.find(x=>x.type==='problem'&&x.id===c.problemId);question.hidden=!linked;
 if(linked){question.append(el('h2','',linked.title||'Practice question'),el('p','book-meta',linked.difficulty+' · '+linked.status),el('div','practice-preview',linked.problemText||'Paste the original problem statement into the practice cell for offline revision.'));const link=sourceLink(linked);if(link)question.append(link)}
$('#proTitle').textContent=LANG[c.lang]+' · Professional editor';$('#proStatus').textContent='One active editor · offline';$('#proDialog').showModal();
 try{
  const m=await loadMonaco();if(generation!==proVersion||!$('#proDialog').open)return;host.replaceChildren();
  const lang=c.lang==='c'?'c':c.lang;proModel=m.editor.createModel(c.code||'',lang);
  proEditor=m.editor.create(host,{model:proModel,theme:document.body.classList.contains('dark')?'inklab-night':'vs',fontSize:Number(localStorage.getItem('inklab-pro-size'))||15,automaticLayout:true,minimap:{enabled:false},wordWrap:'off',glyphMargin:true,scrollBeyondLastLine:false,tabSize:4,insertSpaces:true,...(c.lang==='python'?{detectIndentation:false,autoIndent:'full',useTabStops:true,acceptSuggestionOnEnter:'off'}:{}),bracketPairColorization:{enabled:true},renderWhitespace:'selection',padding:{top:12,bottom:12}});
  proEditor.onDidChangeModelContent(()=>{if(book?.id!==proOwner)return;c.code=proModel.getValue();mark();queueLint()});
  function queueLint(){clearTimeout(proLint);proLint=setTimeout(async()=>{const model=proModel;if(!model||!['java','python'].includes(c.lang))return;const source=model.getValue();try{const r=await api('/api/diagnostics',{lang:c.lang,code:source,output:c.output?.status==='error'?c.output.output:''});if(model!==proModel||model.getValue()!==source)return;m.editor.setModelMarkers(model,'inklab',r.items.filter(x=>x.line&&x.line<=model.getLineCount()).map(x=>({startLineNumber:x.line,endLineNumber:x.line,startColumn:1,endColumn:model.getLineMaxColumn(x.line),message:x.message,severity:x.before?m.MarkerSeverity.Error:m.MarkerSeverity.Warning})));$('#proStatus').textContent=(r.items.length?r.items.length+' local suggestion(s)':'No local diagnostics')+' · '+LANG[c.lang]}catch{}},400)}
  queueLint();
  const closeRun=(insert=false)=>{closePro();if(insert)runAndInsert(c);else runCell(c)};
  proEditor.addAction({id:'inklab.run',label:'InkLab: Run code cell',keybindings:[m.KeyMod.CtrlCmd|m.KeyCode.Enter],run:()=>closeRun(false)});
  proEditor.addAction({id:'inklab.runNext',label:'InkLab: Run and insert code cell',keybindings:[m.KeyMod.Shift|m.KeyCode.Enter],run:()=>closeRun(true)});
  proEditor.addAction({id:'inklab.save',label:'InkLab: Save notebook',keybindings:[m.KeyMod.CtrlCmd|m.KeyCode.KeyS],run:()=>persist()});
  if(linked)actions.append(button('Question',()=>{question.hidden=!question.hidden}));
  actions.append(button('▷ Run',()=>closeRun(false),'primary'),button('Run + next',()=>closeRun(true)),button('Save',()=>{persist();toast('Saving notebook')}),button('Quick fixes',()=>{closePro();diagnosticsDialog(c)}));
  const size=choice([['12','12 px'],['14','14 px'],['15','15 px'],['16','16 px'],['18','18 px'],['20','20 px'],['24','24 px']],localStorage.getItem('inklab-pro-size')||'15','Editor font size',v=>{proEditor.updateOptions({fontSize:Number(v)});localStorage.setItem('inklab-pro-size',v)});
  const wrap=button('Wrap lines',()=>{const enabled=proEditor.getOption(m.editor.EditorOption.wordWrap)==='on';proEditor.updateOptions({wordWrap:enabled?'off':'on'})});
  const minimap=el('input');minimap.type='checkbox';minimap.onchange=()=>proEditor.updateOptions({minimap:{enabled:minimap.checked}});const label=el('label','lab-check');label.append(minimap,document.createTextNode(' Minimap'));
  footer.append(labRow(size,wrap,label,el('span','book-meta','Ctrl+Space suggestions · Ctrl+Shift+P commands · Shift+Enter run + next')));
  // Python breakpoints shared with the local debugger.
  if(c.lang==='python'){
    // Same indentation rules in both editors. Use edit operations so Ctrl+Z works
    // and the notebook model, syntax highlighting and breakpoints stay connected.
    proModel.updateOptions({tabSize:4,insertSpaces:true});
    function pythonSelection(){
      const selections=proEditor.getSelections();if(selections.length!==1)return null;
      const s=selections[0],value=proModel.getValue();
      return {value,start:proModel.getOffsetAt(s.getStartPosition()),end:proModel.getOffsetAt(s.getEndPosition())}
    }
    function applyPythonEdit(edit,original){
      if(!edit)return false;
      if(edit.value!==original){
        // Replace only the changed range, not the entire model.
        let a=0,b=original.length,d=edit.value.length;
        while(a<b&&a<d&&original[a]===edit.value[a])a++;
        while(b>a&&d>a&&original[b-1]===edit.value[d-1]){b--;d--}
        const from=proModel.getPositionAt(a),to=proModel.getPositionAt(b);
        proEditor.pushUndoStop();
        proEditor.executeEdits('inklab.python.indent',[{range:new m.Range(from.lineNumber,from.column,to.lineNumber,to.column),text:edit.value.slice(a,d),forceMoveMarkers:true}]);
        proEditor.pushUndoStop()
      }
      // Monaco preserves the model's line endings. Convert the target offsets
      // from the proposed text to line/column to work with LF or CRLF.
      const positionAt=offset=>{const lines=edit.value.slice(0,offset).split('\n');return {lineNumber:lines.length,column:lines.at(-1).replace(/\r$/,'').length+1}};
      const from=positionAt(edit.start),to=positionAt(edit.end);
      proEditor.setSelection(new m.Selection(from.lineNumber,from.column,to.lineNumber,to.column));
      return true
    }
    proEditor.addCommand(m.KeyCode.Enter,()=>{
      const s=pythonSelection();proEditor.trigger('keyboard','hideSuggestWidget',{});
      if(s)applyPythonEdit(pythonNewline(s.value,s.start,s.end),s.value);
      else proEditor.trigger('keyboard','type',{text:'\n'})
    },'editorTextFocus && !editorReadonly && !inSnippetMode');
    proEditor.addCommand(m.KeyCode.Backspace,()=>{
      const s=pythonSelection();
      if(!s||!applyPythonEdit(pythonBackspace(s.value,s.start,s.end),s.value))proEditor.trigger('keyboard','deleteLeft',{})
    },'editorTextFocus && !editorReadonly && !inSnippetMode');
    proEditor.onDidType(text=>{
      if(text!==':')return;const s=pythonSelection();
      if(!s||s.start!==s.end||s.value[s.start-1]!==':')return;
      const original=s.value.slice(0,s.start-1)+s.value.slice(s.start);
      applyPythonEdit(pythonClauseColon(original,s.start-1,s.start-1),s.value)
    });
    let deco=[];const paint=()=>{deco=proEditor.deltaDecorations(deco,(c.breakpoints||[]).filter(n=>n<=proModel.getLineCount()).map(n=>({range:new m.Range(n,1,n,1),options:{isWholeLine:false,glyphMarginClassName:'monaco-breakpoint',glyphMarginHoverMessage:{value:'Breakpoint'}}})))};paint();
    proEditor.onMouseDown(e=>{if(e.target.type===m.editor.MouseTargetType.GUTTER_GLYPH_MARGIN&&e.target.position){const n=e.target.position.lineNumber;c.breakpoints=c.breakpoints||[];c.breakpoints=c.breakpoints.includes(n)?c.breakpoints.filter(x=>x!==n):[...c.breakpoints,n];mark();paint()}});
  }
  proEditor.focus();
 }catch(e){host.textContent='Professional editor unavailable: '+e.message+' — close to use the inline editor.'}
}
function closePro(){
 if(!$('#proDialog').open)return;
 if(proClosing)return;proClosing=true;
 if(proModel&&proCell&&book?.id===proOwner){proCell.code=proModel.getValue();mark()}
 ++proVersion;clearTimeout(proLint);proEditor?.dispose();proModel?.dispose();proEditor=null;proModel=null;proCell=null;proOwner=null;
 $('#proDialog').close();$('#proEditor').replaceChildren();renderCells();proClosing=false
}
$('#closePro').onclick=closePro;$('#proDialog').addEventListener('cancel',e=>{e.preventDefault();closePro()});

// Keyboard command launcher.
let commandPalette;
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='p'&&!document.querySelector('dialog[open]')){e.preventDefault();commandPalette()}},true);
