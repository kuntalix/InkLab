'use strict';
// A local, language-aware completion catalog; no external service or IDE extension host.
const languageWords={
 python:'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print input int float str bool list dict set tuple range len enumerate zip map filter sorted sum min max abs round open type isinstance super self property reversed any all chr ord help dir',
 java:'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new null package private protected public return short static super switch synchronized this throw throws transient try void volatile while true false String Integer Long Double Boolean Character Object System Math Arrays Collections ArrayList LinkedList HashMap HashSet TreeMap TreeSet PriorityQueue Queue Deque ArrayDeque Scanner StringBuilder Optional List Map Set Comparable Comparator',
 cpp:'alignas auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend if inline int long namespace new nullptr operator private protected public return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while std vector string map unordered_map set unordered_set queue stack deque priority_queue pair tuple cout cin endl sort reverse lower_bound upper_bound binary_search push_back emplace_back size begin end',
 c:'auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while printf scanf puts fgets getchar malloc calloc realloc free strlen strcpy strncpy strcmp memcpy memset NULL FILE fopen fclose',
 javascript:'async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return super switch this throw true try typeof undefined var void while yield console Math JSON Array Object String Number Boolean Map Set Promise Date RegExp parseInt parseFloat fetch require process Buffer',
 sql:'SELECT FROM WHERE JOIN INNER LEFT RIGHT CROSS ON GROUP BY HAVING ORDER ASC DESC LIMIT OFFSET DISTINCT INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE DROP ALTER ADD COLUMN PRIMARY KEY FOREIGN REFERENCES NOT NULL DEFAULT UNIQUE CHECK INDEX VIEW AS UNION ALL CASE WHEN THEN ELSE END AND OR IN EXISTS BETWEEN LIKE IS COUNT SUM AVG MIN MAX COALESCE ROUND LENGTH UPPER LOWER WITH',
 html:'html head title body meta link style script header footer main section article aside nav div span p h1 h2 h3 a img button input textarea form label table tr th td ul ol li canvas video audio pre code strong em class id href src alt type name value placeholder display flex grid margin padding color background border width height'
};
const wordSets=Object.fromEntries(Object.entries(languageWords).map(([k,v])=>[k,new Set(v.split(' '))]));
const snippetCatalog={
 python:[
  ['pr','print(◊)','Print a value'],['inp','input("◊")','Read interactive input'],['inputint','int(input(◊))','Read an integer'],['fori','for i in range(◊):\n    pass','Range loop'],['for','for item in ◊:\n    pass','For loop'],['def','def function(◊):\n    pass','Function'],['ifmain','if __name__ == "__main__":\n    ◊pass','Main guard'],['try','try:\n    ◊pass\nexcept Exception as e:\n    print(e)','Exception handling'],['class','class Example:\n    def __init__(self):\n        ◊pass','Class'],['listcomp','[x for x in ◊]','List comprehension'],['numpy','import numpy as np\n◊','NumPy import'],['pandas','import pandas as pd\n◊','Pandas import']],
 java:[
  ['main','public class Main {\n    public static void main(String[] args) {\n        ◊\n    }\n}','Java main class'],['psvm','public static void main(String[] args) {\n    ◊\n}','Main method'],['sout','System.out.println(◊);','Print a line'],['soutf','System.out.printf("◊");','Formatted output'],['scanner','Scanner sc = new Scanner(System.in);\n◊','Scanner (import java.util.Scanner)'],['importutil','import java.util.*;\n◊','Common collections'],['fori','for (int i = 0; i < ◊; i++) {\n    \n}','Indexed loop'],['foreach','for (int value : ◊) {\n    \n}','Enhanced for loop'],['arraylist','ArrayList<Integer> list = new ArrayList<>();\n◊','ArrayList'],['hashmap','HashMap<Integer, Integer> map = new HashMap<>();\n◊','Hash map'],['try','try {\n    ◊\n} catch (Exception e) {\n    e.printStackTrace();\n}','Try/catch'],['sort','Arrays.sort(◊);','Sort an array']],
 cpp:[
  ['main','#include <iostream>\nusing namespace std;\n\nint main() {\n    ◊\n    return 0;\n}','C++ program'],['bits','#include <bits/stdc++.h>\nusing namespace std;\n◊','GNU competitive programming header'],['cout','cout << ◊ << endl;','Print a line'],['cin','cin >> ◊;','Read input'],['fori','for (int i = 0; i < ◊; ++i) {\n    \n}','Indexed loop'],['foreach','for (const auto& x : ◊) {\n    \n}','Range loop'],['vec','vector<int> v;\n◊','Integer vector'],['sort','sort(v.begin(), v.end());◊','Sort a vector named v'],['fastio','ios::sync_with_stdio(false);\ncin.tie(nullptr);\n◊','Fast input/output']],
 c:[
  ['main','#include <stdio.h>\n\nint main(void) {\n    ◊\n    return 0;\n}','C program'],['printf','printf("◊\\n");','Formatted output'],['scanf','scanf("%d", &◊);','Read integer'],['fori','for (int i = 0; i < ◊; i++) {\n    \n}','Indexed loop'],['malloc','int *a = malloc(◊ * sizeof *a);','Allocate array'],['struct','struct Node {\n    int data;\n    struct Node *next;\n};\n◊','Linked-list node']],
 javascript:[
  ['log','console.log(◊);','Print a value'],['clg','console.log(◊);','Print a value'],['fn','function name(◊) {\n    \n}','Function'],['arrow','const fn = (◊) => {\n    \n};','Arrow function'],['fori','for (let i = 0; i < ◊; i++) {\n    \n}','Indexed loop'],['forof','for (const item of ◊) {\n    \n}','For-of loop'],['readline','const readline = require("node:readline");\nconst rl = readline.createInterface({ input: process.stdin, output: process.stdout });\nrl.question("Enter value: ", answer => {\n    console.log(answer);\n    ◊rl.close();\n    process.stdin.destroy();\n});','Interactive Node.js input'],['try','try {\n    ◊\n} catch (error) {\n    console.error(error);\n}','Try/catch']],
 sql:[
  ['select','SELECT ◊\nFROM table_name;','Select rows'],['create','CREATE TABLE table_name (\n    id INTEGER PRIMARY KEY,\n    ◊\n);','Create a SQLite table'],['insert','INSERT INTO table_name (◊) VALUES ();','Insert rows'],['join','SELECT ◊\nFROM a\nJOIN b ON a.id = b.id;','Inner join'],['group','SELECT column_name, COUNT(*)\nFROM ◊\nGROUP BY column_name;','Grouped count'],['cte','WITH temp AS (\n    ◊\n)\nSELECT * FROM temp;','Common table expression']],
 html:[
  ['html','<!DOCTYPE html>\n<html lang="en">\n<head>\n    <meta charset="UTF-8">\n    <title>Page</title>\n</head>\n<body>\n    ◊\n</body>\n</html>','HTML document'],['div','<div>◊</div>','Division'],['button','<button>◊</button>','Button'],['script','<script>\n    ◊\n</script>','JavaScript block'],['style','<style>\n    ◊\n</style>','CSS block'],['form','<form>\n    ◊\n</form>','Form'],['img','<img src="◊" alt="">','Image']]
};
const memberCatalog={
 python:{'str':'lower upper strip split join replace startswith endswith find count format isdigit isalpha','list':'append extend insert pop remove clear index count sort reverse copy','dict':'get items keys values update pop setdefault clear','set':'add discard remove union intersection difference update','np':'array arange zeros ones linspace mean sum reshape','pd':'DataFrame Series read_csv concat merge'},
 java:{'System':'out in err currentTimeMillis nanoTime arraycopy','System.out':'println print printf','Arrays':'sort binarySearch toString fill copyOf equals asList','Math':'abs max min sqrt pow floor ceil round random','Collections':'sort reverse shuffle binarySearch max min','Scanner':'next nextLine nextInt nextLong nextDouble hasNext hasNextInt close','String':'length charAt substring equals equalsIgnoreCase split trim toLowerCase toUpperCase contains indexOf replace startsWith endsWith','StringBuilder':'append insert delete reverse toString length charAt','ArrayList':'add get set remove size isEmpty contains clear sort','List':'add get set remove size isEmpty contains clear sort','HashMap':'put get getOrDefault containsKey containsValue keySet values entrySet remove size','Map':'put get getOrDefault containsKey keySet values entrySet remove size','HashSet':'add contains remove size isEmpty clear','Set':'add contains remove size isEmpty clear','Queue':'offer poll peek isEmpty size','Deque':'addFirst addLast removeFirst removeLast peekFirst peekLast push pop','PriorityQueue':'offer poll peek size isEmpty'},
 cpp:{'std':'vector string map unordered_map set unordered_set queue stack deque priority_queue cout cin endl sort reverse lower_bound upper_bound binary_search pair make_pair','vector':'push_back pop_back emplace_back size empty begin end front back clear insert erase resize reserve at','string':'size length empty substr find append push_back c_str compare','map':'insert erase find count size begin end clear','unordered_map':'insert erase find count size clear','queue':'push pop front back size empty','stack':'push pop top size empty'},
 javascript:{'console':'log warn error table info debug','Math':'abs max min sqrt pow floor ceil round random','JSON':'parse stringify','Array':'isArray from of','Object':'keys values entries assign fromEntries','process':'stdin stdout stderr argv env exit','array':'push pop shift unshift map filter reduce find findIndex includes slice splice sort reverse forEach length','string':'length split trim includes indexOf replace toLowerCase toUpperCase substring slice','Map':'set get has delete keys values entries size clear','Set':'add has delete size clear'}
};
function inferMembers(lang,receiver,code){
 const cat=memberCatalog[lang]||{};if(cat[receiver])return cat[receiver];
 const escaped=receiver.replace(/[^\w$]/g,'');
 if(!escaped)return '';
 if(lang==='java'||lang==='cpp'){
  const pattern=new RegExp('\\b([A-Za-z_]\\w*)(?:\\s*<[^;=()]*>)?\\s+('+escaped+')\\b');
  const m=code.match(pattern);if(m&&cat[m[1]])return cat[m[1]];
 }
 if(lang==='python'||lang==='javascript'){
  const m=code.match(new RegExp('\\b'+escaped+'\\s*=\\s*([\\[{"\'])'));
  if(m)return cat[m[1]==='['?(lang==='python'?'list':'array'):m[1]==='{'?(lang==='python'?'dict':'object'):(lang==='python'?'str':'string')]||'';
 }
 return '';
}
function suggestionsFor(lang,source,pos,manual=false){
 const before=source.slice(0,pos),m=before.match(/[A-Za-z_$][\w$]*$/),prefix=m?.[0]||'',start=pos-prefix.length;
 const receiver=before.slice(0,start).match(/([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)(?:\.|::)$/);
 if(!manual&&!receiver&&prefix.length<2)return [];
 const out=[],seen=new Set(),lower=prefix.toLowerCase();
 function offer(label,insert,detail,kind){
  if(!label.toLowerCase().startsWith(lower)||seen.has(label)||(!manual&&kind!=='snippet'&&label===prefix))return;
  seen.add(label);const marker=insert.indexOf('◊');out.push({label,insert:insert.replace('◊',''),detail,kind,start:lang==='html'&&kind==='snippet'&&source[start-1]==='<'?start-1:start,end:pos,cursor:marker<0?insert.length:marker});
 }
 if(receiver){const options=inferMembers(lang,receiver[1],source);for(const part of options.split(' ').filter(Boolean))offer(part,part,'Common member of '+receiver[1],'member');return out.slice(0,12)}
 for(const [label,body,detail] of snippetCatalog[lang]||[])offer(label,body,detail,'snippet');
 for(const word of wordSets[lang]||[])offer(word,word,LANG[lang]+' keyword / library name','keyword');
 for(const id of new Set(source.match(/[A-Za-z_$][\w$]*/g)||[]))offer(id,id,'Name in this cell','symbol');
 return out.slice(0,12);
}
function highlightCode(source,lang){
 const patterns={
  python:/(#[^\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g,
  sql:/(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g,
  html:/(<!--[\s\S]*?-->|<\/?[A-Za-z][\w-]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_$][\w$-]*\b)/g,
  default:/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g
 };
 let html='',last=0;const words=wordSets[lang]||new Set();
 for(const m of source.matchAll(patterns[lang]||patterns.default)){
  html+=esc(source.slice(last,m.index));const v=m[0];
  const cls=(v.startsWith('//')||v.startsWith('/*')||v.startsWith('--')||v.startsWith('<!--')||lang==='python'&&v.startsWith('#'))?'comment':/^['"]/.test(v)?'str':/^\d/.test(v)?'num':v.startsWith('<')||v.startsWith('#')||words.has(lang==='sql'?v.toUpperCase():v)?'kw':'';
  html+=cls?'<span class="'+cls+'">'+esc(v)+'</span>':esc(v);last=m.index+v.length
 }
 return html+esc(source.slice(last))+'\n'
}
function enhanceEditor(editor,host,c){
 const wrap=el('div','editor-wrap'),pre=el('pre','highlight-code'),suggest=el('div','completion code-completion');
 suggest.hidden=true;suggest.setAttribute('role','listbox');suggest.setAttribute('aria-label','Code suggestions');editor.before(wrap);wrap.append(pre,editor,suggest);editor.classList.add('highlighted');
 let list=[],selected=0,suppress=false,explicitChoice=false;
 function refresh(){pre.innerHTML=highlightCode(editor.value,c.lang);pre.style.height=editor.style.height;pre.scrollTop=editor.scrollTop;pre.scrollLeft=editor.scrollLeft}
 function hide(){suggest.hidden=true;list=[]}
 function paint(){
  suggest.replaceChildren();list.forEach((entry,i)=>{const b=button('',()=>accept(i),'completion-item'+(i===selected?' selected':''));b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===selected));b.append(el('span','completion-kind',entry.kind==='snippet'?'▦':entry.kind==='member'?'ƒ':'T'),el('strong','',entry.label),el('small','',entry.detail));b.onmousedown=e=>e.preventDefault();suggest.append(b)});
  suggest.append(el('div','completion-hint',c.lang==='python'&&!explicitChoice?'↑ ↓ choose · Tab insert · Enter newline · Esc close':'↑ ↓ choose · Tab / Enter insert · Esc close'))
 }
 function show(manual=false){
  if((!manual&&typeof StudyCore!=='undefined'&&!StudyCore.prefs.suggestions)||editor.selectionStart!==editor.selectionEnd){hide();return}
  list=suggestionsFor(c.lang,editor.value,editor.selectionStart,manual);selected=0;explicitChoice=manual;suggest.hidden=!list.length;if(!list.length)return;paint();
  const prefix=editor.value.slice(0,editor.selectionStart),line=prefix.split('\n').at(-1),row=prefix.split('\n').length;
  suggest.style.top=Math.max(0,Math.min(editor.clientHeight-12,14+row*(typeof StudyCore==='undefined'?21:StudyCore.lineHeight())-editor.scrollTop))+'px';suggest.style.left=Math.max(0,Math.min(editor.clientWidth-260,4+line.length*(typeof StudyCore==='undefined'?7.8:StudyCore.prefs.codeSize*.6)-editor.scrollLeft))+'px';
 }
 function accept(i){
  const v=list[i];if(!v)return;
  const indentation=(editor.value.slice(0,v.start).split('\n').at(-1).match(/^\s*/)||[''])[0];
  const insert=v.insert.replace(/\n/g,'\n'+indentation);
  const cursor=v.cursor+((v.insert.slice(0,v.cursor).match(/\n/g)||[]).length*indentation.length);
  editor.setRangeText(insert,v.start,v.end,'end');editor.setSelectionRange(v.start+cursor,v.start+cursor);suppress=true;editor.dispatchEvent(new Event('input',{bubbles:true}));suppress=false;hide();editor.focus()
 }
 editor.addEventListener('input',()=>{refresh();if(!suppress)show();else hide()});
 editor.addEventListener('scroll',()=>{pre.scrollTop=editor.scrollTop;pre.scrollLeft=editor.scrollLeft;hide()});
 editor.addEventListener('click',hide);editor.addEventListener('blur',hide);
 editor.inklabCompletionKey=e=>{
  if((e.ctrlKey||e.metaKey)&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();show(true);return true}
  if(suggest.hidden)return false;
  if(e.isComposing)return false;
  if(e.key==='Escape'){hide();e.preventDefault();e.stopImmediatePropagation();return true}
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey){hide();return false}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){explicitChoice=true;selected=(selected+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;paint();suggest.children[selected]?.scrollIntoView({block:'nearest'});e.preventDefault();e.stopImmediatePropagation();return true}
  if(e.key==='Enter'&&c.lang==='python'&&!explicitChoice){hide();return false}
  if(e.key==='Tab'||e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();accept(selected);return true}
  return false
 };
 refresh()
}
// Execution console. Polling updates only the text/status; it never recreates the input
// field while the user is typing.
const liveSessions=new Map();
async function copyCodeText(text,message){try{await navigator.clipboard.writeText(text);toast(message)}catch{toast('Clipboard unavailable. Select and copy the text manually.')}}
function errorLine(text){const matches=[...String(text).matchAll(/File "(?:<cell>|[^"\n]*main\.py)", line (\d+)|\b[\w.-]+\.(?:java|cpp|c|js):(\d+)(?::\d+)?/g)];const last=matches.at(-1);return last?Number(last[1]||last[2]):0}
function goToCodeLine(c,n){if(c.lang==='java'&&c.files?.some(f=>String(c.output?.output||'').includes(f.name+':'+n+':'))){toast('Error is in an additional Java file.');if(typeof workspaceDialog==='function')workspaceDialog(c);return}const editor=document.getElementById('cell-'+c.id)?.querySelector('.code-input');if(!editor)return;const lines=editor.value.split('\n');if(n<1||n>lines.length){toast('Error refers to a different source line.');return}const start=lines.slice(0,n-1).reduce((a,l)=>a+l.length+1,0);editor.focus();editor.setSelectionRange(start,start+lines[n-1].length);editor.scrollTop=Math.max(0,(n-3)*(typeof StudyCore==='undefined'?21:StudyCore.lineHeight()));editor.dispatchEvent(new Event('scroll'))}
function renderLiveOutput(c,out){
 const panel=el('div','live-console'),head=el('div','output-label'),label=el('span','live-status','Starting…'),clock=el('span','book-meta live-clock',''),stop=button('■ Stop',async()=>{const s=liveSessions.get(c.id);if(!s?.jobId||s.stopping)return;s.stopping=true;updateLiveOutput(c);try{await api('/api/exec/stop',{jobId:s.jobId})}catch(e){s.stopping=false;toast(e.message);updateLiveOutput(c)}},'danger live-stop');
 head.append(label,clock,stop);const pre=el('pre','live-text');pre.setAttribute('aria-label','Live program output');const form=el('form','live-input-form'),inp=el('input','live-input');inp.placeholder='Type input and press Enter';inp.setAttribute('aria-label','Program input');inp.autocomplete='off';inp.spellcheck=false;
 const send=el('button','run live-send','Send input');send.type='submit';const eof=button('Send EOF',()=>sendValue(true),'live-eof','Close input stream');
 async function sendValue(end){const s=liveSessions.get(c.id);if(!s?.jobId||s.busy||!s.state.acceptsInput)return;s.busy=true;const value=inp.value;updateLiveOutput(c);try{await api('/api/exec/input',{jobId:s.jobId,line:value,eof:end});if(!end&&inp.value===value)inp.value='';toast(end?'Input closed':'Input sent')}catch(e){toast(e.message)}finally{s.busy=false;updateLiveOutput(c);if(!end&&!inp.disabled)inp.focus()}}
 form.onsubmit=e=>{e.preventDefault();sendValue(false)};form.append(inp,send,eof);
 const hint=el('p','book-meta live-hint');panel.append(head,pre,form,hint);out.append(panel);updateLiveOutput(c)
}
function updateLiveOutput(c){
 const s=liveSessions.get(c.id),out=document.getElementById('out-'+c.id);if(!s||!out)return;const panel=out.querySelector('.live-console');if(!panel)return;
 const d=s.state,pre=panel.querySelector('.live-text'),wasBottom=pre.scrollHeight-pre.scrollTop-pre.clientHeight<30;
 if(pre.textContent!==d.output){pre.textContent=d.output||'';if(wasBottom)pre.scrollTop=pre.scrollHeight}
 panel.querySelector('.live-status').textContent=s.stopping?'Stopping…':d.waiting?'Waiting for input…':d.state==='compiling'?'Compiling…':d.state==='starting'?'Starting…':d.state==='queued'?'Waiting for Python kernel…':d.state==='done'?'Finishing…':'Running…';
 panel.querySelector('.live-clock').textContent=Number.isFinite(d.elapsedMs)?(d.elapsedMs/1000).toFixed(1)+' s':'';
 panel.querySelector('.live-stop').disabled=!s.jobId||!!s.stopping||d.state==='done';
 const available=!!d.acceptsInput&&!s.stopping&&!s.busy;for(const selector of ['.live-input','.live-send','.live-eof'])panel.querySelector(selector).disabled=!available;
 const form=panel.querySelector('.live-input-form');form.hidden=['sql','html'].includes(c.lang)||!!c.stdin||s.task==='tests'||(c.lang==='java'&&c.javaMode==='notebook');
 if(d.waiting&&!s.lastWaiting){toast('Python is waiting for input in the running cell.');const active=document.activeElement;if(active===document.body||active?.dataset?.run===c.id)panel.querySelector('.live-input').focus()}
 s.lastWaiting=!!d.waiting;
 panel.querySelector('.live-hint').textContent=s.task==='tests'?'Running isolated test cases. Input comes from each saved case.':c.lang==='java'&&c.javaMode==='notebook'?'Java notebook mode uses JShell; switch to Full program for interactive input.':d.waiting?'Your Python program is requesting a value. Type it above and press Enter.':c.stdin?'Using your pre-filled input as a complete batch.':d.state==='compiling'?'Compiler output appears here. Input unlocks when the program starts.':['sql','html'].includes(c.lang)?'This runtime does not use standard input.':'Send one line at a time. Use Send EOF for programs that read until end-of-file.';
}
// Runtime doctor: this only inspects local executables and optional packages.
const runtimeHelp={
 python:['Python is already installed and running InkLab. For more packages use the same interpreter.','https://www.python.org/downloads/'],
 java:['Install a JDK (not only a JRE). Add its bin folder to PATH, then restart the InkLab terminal. Both java and javac must work.','https://adoptium.net/'],
 cpp:['Install a C++ compiler such as GCC or Clang. On Windows, MSYS2 is one option; add the compiler bin folder to PATH.','https://www.msys2.org/'],
 c:['Install GCC or Clang, and make sure gcc or clang is on PATH.','https://www.msys2.org/'],
 javascript:['Install Node.js and make sure node is available on PATH. Node supports readline for interactive input.','https://nodejs.org/'],
 sql:['Built-in SQLite, no extra setup required.',''],html:['HTML, CSS and browser JavaScript run in a sandboxed preview, not as a Node.js terminal.','']
};
async function showRuntimeDetails(){
 const wrap=$('#runtimeList');wrap.textContent='Checking local runtime versions…';
 try{const data=await api('/api/runtime-details',{});wrap.replaceChildren();for(const [k,v] of Object.entries(data.tools)){
  const section=el('section','runtime-card'),row=el('div','runtime-card-head');row.append(el('strong','',LANG[k]),el('span',v.ready?'runtime-ready':'runtime-missing',v.ready?'✓ Ready':'Not ready'));section.append(row,el('div','runtime-version',v.version),el('div','runtime-path',v.path||'Executable not found'));
  for(const [name,item] of Object.entries(v.components||{}))section.append(el('p','book-meta',name+' · '+item.version+' · '+(item.path||'Not found')));
  section.append(el('p','book-meta',runtimeHelp[k][0]));
  if(!v.ready&&runtimeHelp[k][1]){const a=el('a','practice-source','Installation guide ↗');a.href=runtimeHelp[k][1];a.target='_blank';a.rel='noopener noreferrer';section.append(a)}wrap.append(section)
 }
 const pkg=el('section','runtime-card');pkg.append(el('strong','','Optional Python libraries'));for(const [name,ready] of Object.entries(data.packages)){const row=el('div','runtime-card-head');row.append(el('span','',name==='fitz'?'PyMuPDF':name==='PIL'?'Pillow':name),el('span',ready?'runtime-ready':'runtime-missing',ready?'Installed':'Not installed'));pkg.append(row)}
 const cmd='"'+data.pythonExecutable+'" -m pip install numpy pandas matplotlib sympy pymupdf pillow';pkg.append(el('pre','runtime-command',cmd),button('Copy install command',()=>copyCodeText(cmd,'Command copied')),el('p','book-meta','Run the command yourself in Command Prompt if you need these libraries. No automatic downloads.'));wrap.append(pkg)
 }catch(e){wrap.textContent=e.message}
}
