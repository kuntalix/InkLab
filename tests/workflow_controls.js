// Test fixture for student workflows; local node shim for DOM controls.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),cp=require('child_process');
const parsed=JSON.parse(cp.execFileSync(process.env.INKLAB_TEST_PYTHON||'python',['-c',`
from lxml import html
import json
def out(n):
 return [n.tag,dict(n.attrib),n.text or '',[out(c) for c in n if isinstance(c.tag,str)]]
print(json.dumps(out(html.parse('static/index.html').getroot())))
`]));
class E {
 constructor(name){
  this.tagName=name.toUpperCase();this.dataset={};this.style={setProperty(k,v){this[k]=v},getPropertyValue(k){return this[k]}};
  this.attr={};this.kids=[];this.events={};this.value='';this.className='';this.id='';this.nodeType=1;
  this.selectionStart=this.selectionEnd=this.scrollTop=this.scrollLeft=0;
  if(name==='template')this.content=new E('fragment');
  this.classList={contains:x=>this.className.split(' ').includes(x),toggle:(x,v=!this.classList.contains(x))=>{
   this.className=[...new Set(this.className.split(' ').filter(c=>c&&c!==x).concat(v?[x]:[]))].join(' ');return v
  },add:(...xs)=>xs.forEach(x=>this.classList.toggle(x,true)),remove:(...xs)=>xs.forEach(x=>this.classList.toggle(x,false))};
 }
 get isConnected(){return this===doc||this.parentElement?.isConnected||false}
 get children(){return this.kids.filter(k=>k.nodeType===1)}
 get options(){return this.children}
 get childNodes(){return this.kids}
 get childElementCount(){return this.children.length}
 getBoundingClientRect(){return {top:0,bottom:15}}
 get lastChild(){return this.kids.at(-1)}
 get firstChild(){return this.kids[0]}
 get lastElementChild(){return this.children.at(-1)}
 get firstElementChild(){return this.children[0]}
 get textContent(){return this.nodeType===3?this.data:this.kids.map(k=>k.textContent).join('')}
 set textContent(value){if(this.nodeType===3)this.data=value;else this.replaceChildren(...(value?[String(value)]:[]))}
 get innerText(){return this.textContent}
 get innerHTML(){return this._html||this.textContent}
 set innerHTML(s){this._html=s;this.replaceChildren()}
 getAttribute(k){return this.attr[k]??null}
 setAttribute(k,v){
  this.attr[k]=String(v);
  if(k==='class')this.className=v;
  else if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;
  else if(k==='hidden')this.hidden=true;
  else if(!k.includes('-'))this[k]=String(v)
 }
 removeAttribute(k){delete this.attr[k];delete this[k]}
 insertBefore(child,before){
  child=child instanceof E?child:text(String(child));child.remove();child.parentElement=this;
  const i=this.kids.indexOf(before);this.kids.splice(i<0?this.kids.length:i,0,child)
 }
 remove(){const p=this.parentElement;if(p)p.kids=p.kids.filter(k=>k!==this);this.parentElement=null}
 after(...nodes){const p=this.parentElement,n=p.kids[p.kids.indexOf(this)+1];for(const node of nodes)p.insertBefore(node,n)}
 before(...nodes){for(const node of nodes)this.parentElement.insertBefore(node,this)}
 append(...nodes){for(const node of nodes)this.insertBefore(node,null)}
 prepend(...nodes){for(const node of nodes.reverse())this.insertBefore(node,this.firstChild)}
 replaceChildren(...nodes){for(const c of this.kids)c.parentElement=null;this.kids=[];this.append(...nodes)}
 replaceWith(n){this.before(n);this.remove()}
 addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
 removeEventListener(){}
 dispatchEvent(e){for(const f of this.events[e.type]||[])f(e)}
 click(){if(!this.disabled){let r=this.onclick?.({target:this,preventDefault(){}});this.dispatchEvent({target:this,type:'click'});return r}}
 focus(){doc.activeElement=this}
 scrollIntoView(){}
 select(){}
 showModal(){this.open=true}close(){this.open=false}
 checkValidity(){return true}
 closest(s){for(let n=this;n;n=n.parentElement)if(n.matches(s))return n;return null}
 toDataURL(){return "data:image/png;base64,YQ=="}
 getContext(){return new Proxy({measureText:()=>({width:50})},{get:(t,k)=>t[k]||(()=>{})})}
 matches(sel){
  return sel.split(',').some(group=>{
   const bits=group.replaceAll('>',' ').trim().split(/\s+(?![^\[]*\])/);
   let n=this;
   const match=(s,v)=>s.match(/:not\([^)]+\)|\[[^\]]+\]|[#.]?[\w*-]+/g)?.every(o=>{
    if(o.startsWith(':not'))return !match(o.slice(5,-1),v);
    if(o[0]==='#')return v.id===o.slice(1);
    if(o[0]==='.')return v.classList.contains(o.slice(1));
    if(o[0]==='['){
     const [k,y]=o.slice(1,-1).replaceAll('"','').split('=');
     const x=k.startsWith('data-')?v.dataset[k.slice(5)]:v.attr[k]??v[k];
     return y?String(x)===y:x!==undefined&&x!==false
    }
    return o==='*'||o.toUpperCase()===v.tagName
   });
   if(!match(bits.pop(),n))return false;
   while(bits.length){const k=bits.pop();n=n.parentElement;while(n&&!match(k,n))n=n.parentElement;if(!n)return false}return true
  })
 }
 querySelectorAll(sel){
  const all=[];
  function visit(node){for(const n of node.children){if(n.matches(sel))all.push(n);visit(n)}}visit(this);return all
 }
 querySelector(s){return this.querySelectorAll(s)[0]||null}
}
function text(data){const n=new E('txt');n.nodeType=3;n.data=data;return n}
function make([tag,attr,txt,kids]){const el=new E(tag);for(const [k,v] of Object.entries(attr))el.setAttribute(k,v);if(txt)el.append(txt);el.append(...kids.map(make));return el}
const doc=make(parsed),get=sel=>doc.querySelector(sel);
doc.body=get('body');doc.createElement=tag=>new E(tag);doc.createElementNS=(_,t)=>new E(t);
doc.createTextNode=text;doc.getElementById=id=>get('#'+id);
const store={},storage={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const base='http://127.0.0.1:18779';
const c=vm.createContext({crypto:require('crypto'),console,URL,document:doc,localStorage:storage,navigator:{},Blob,TextEncoder,Date,matchMedia:()=>({matches:true,addEventListener(){}}),innerWidth:1440,scrollTo(){},setTimeout,clearTimeout,setInterval,clearInterval,confirm:()=>true,location:{hash:'',origin:base},addEventListener(){},fetch:(path,opts)=>fetch(new URL(path,base),opts),CustomEvent:class{constructor(type,data){this.type=type;Object.assign(this,data)}}});
c.window=c;
const run=s=>vm.runInContext(s,c);
const pause=(ms=30)=>new Promise(r=>setTimeout(r,ms));
const expect=async f=>{for(let j=0;j<120;j++){if(f())return;await pause()}throw Error('Timeout '+f+' / '+get('#toast').textContent+' / '+get('#dialogBody').textContent.slice(0,150))};
const click=(sel)=>{assert(get(sel),'missing '+sel);return get(sel).click()};
const byName=(s,name)=>{const target=doc.querySelectorAll(s).find(x=>x.textContent===name||x.title===name);assert.ok(target,'missing '+name);return target.click()};
const doSubmit=()=>get('#dialogBody form').onsubmit({preventDefault(){}});
(async()=>{
 get('meta[name=inklab-token]').content=(await(await fetch(base)).text()).match(/inklab-token" content="([^"]+)/)[1];
 for(const el of doc.querySelectorAll('script[src]')){
  const f='static'+el.src;vm.runInContext(fs.readFileSync(f,'utf8'),c,{filename:f})
 }
 for(const fn of doc.events.DOMContentLoaded)await fn();
 console.log('Loaded',get('#titleInput').value,get('#saveState').textContent,get('#toast').textContent);
 assert(get('.reader-cell'));assert(get('#timerValue').textContent==='25:00');
 click('#timerStart');assert(get('#timerStart').textContent==='Pause');click('#timerStart');
 click('#settingsBtn');
 for(const t of ['Study','Coding','Notebook','Storage','Appearance'])byName('#dialogBody button',t);
 byName('#dialogBody button','Study');
 const ctrl=get('input[aria-label="Focus length"]');ctrl.value='40';ctrl.onchange();assert.equal(run('StudyCore.prefs.focus'),40);
 click('#closeAdvanced');
 await click('#newNotebook');await expect(()=>get('#titleInput').value==='Untitled notebook');
 console.log('New notebook',get('#starter').textContent.slice(0,58));
 await byName('#starter button','Python dictionaries');
 await expect(()=>run('book.cards.length===2&&!dirty'));
 assert.equal(run('book.tasks.length'),2);assert.equal(run('book.cells.length'),4);
 assert(get('.code-input'));assert(get('.rich-note'));assert(get('.to-card'));
 click('#cardsBtn');byName('#dialogBody button','Review due (2)');
 byName('#dialogBody button','Show answer');get('.s-ratings').children[2].click();
 assert.equal(run('book.cards[0].interval'),2);byName('#dialogBody button','Undo rating');
 assert.equal(run('book.cards[0].interval'),0);get('.s-ratings').children[1].click();
 byName('#dialogBody button','Show answer');get('.s-ratings').children[3].click();
 assert(get('#dialogBody').textContent.includes('Review complete'));
 click('#closeAdvanced');await run('persist()');
 click('.to-card');const front=get('textarea[aria-label="Question"]');front.value='A new card';doSubmit();
 assert.equal(run('book.cards.length'),3);await run('persist()');click('#closeAdvanced');
 click('#plannerBtn');await expect(()=>get('#plannerStats'));byName('#dialogBody button','Add exam');
 assert.equal(get('#dialogTitle').textContent,'New task');
 get('input[aria-label="Task title"]').value='Python exam';doSubmit();
 await expect(()=>get('#plannerStats'));byName('#dialogBody button','Exams');
 assert(get('#dialogBody').textContent.includes('Python exam'));
 const check=get('#dialogBody .s-record input');check.checked=true;check.onchange();await expect(()=>get('#plannerStats'));
 assert(run('book.tasks.at(-1).done'));click('#closeAdvanced');
 click('#readerToggle');click('#themeBtn');await run('persist()');
 const nid=run('book.id');
 await run('openBook(books.find(x=>x.id!==book.id).id)');await run('openBook("'+nid+'")');
 assert.equal(run('book.cards.length'),3);assert(run('book.tasks.at(-1).done'));assert.equal(run('book.theme'),'dark');
 console.log('Templates, planner, timer, settings, flashcards, grading, undo, save & reopen passed');
 await click('#runAll');assert.equal(run('book.cells[1].output.status'),'ok');await run('persist()');
 console.log('Python run all passed');
 click('#commandBtn');assert(get('.palette-item'));click('#closeAdvanced');
 const dup=run('duplicateStudyData(book)');assert.equal(dup.cells[1].id,dup.cards[0].source);
 const imp=run('validImport(book)');assert.equal(imp.cells[1].id,imp.cards[0].source);assert.equal(imp.tasks[2].kind,'Exam');
 console.log('Launcher, duplicate and import passed');
 for(const name of ['SQL practice','Data analysis','Java DSA','Math workbook','Lecture notes']){
  click('#templatesBtn');await byName('#dialogBody button',name);await expect(()=>run('book.title')===name&&!run('dirty'));
  assert.equal(doc.querySelectorAll('#cells .cell').length,run('book.cells.length'));
  if(name==='SQL practice'){await click('#runAll');assert.equal(run("book.cells[1].output.status"),'ok')}
  click('#readerToggle');assert.equal(doc.querySelectorAll('#cells .reader-cell').length,run('book.cells.length'));
  console.log('Editor and reader controls OK for',name)
 }
 await click('#newNotebook');await expect(()=>get('#titleInput').value==='Untitled notebook');
 run("addCell('code')");const ed=get('.code-input');
 run("addCell('text','typed')");assert.equal(ed,get('.code-input'));
 run("addCell('code',undefined,undefined,{afterId:book.cells[0].id})");
 assert.equal(ed,get('.code-input'));assert.equal(doc.querySelectorAll('.cell-gap').length,2);
 assert.equal(doc.querySelectorAll('.cell-kind')[2].textContent,'03  /  TEXT');
 assert.equal(doc.querySelectorAll('.move-down')[0].disabled,false);
 console.log('In-place insertion and editor preservation passed');
 click('#plotBtn');assert.equal(get('#dialogTitle').textContent,'Function plotter');byName('#dialogBody button','Insert graph');
 await run('persist()');assert.equal(run('book.cells.at(-1).plot.a'),'x^2 - 3');
 click('.edit-plot');let x=get('input[aria-label="First function"]');x.value='x+1';x.oninput();
 byName('#dialogBody button','Update graph');await run('persist()');assert.equal(run('book.cells.at(-1).plot.a'),'x+1');
 console.log('Graph creation and update passed');
 run("book.title='Rapid save 1';mark();persist()"); await pause(2);
 run("book.title='Rapid save 2';mark();persist()");await run('persist()');
 assert.equal((await run("api('/api/notebooks/'+book.id)")).title,'Rapid save 2');assert(!run('dirty'));
 await run("api('/api/save',{...book,title:'Other tab'})");run("book.title='Old tab';mark()");await run("persist()");
 assert.equal((await run("api('/api/notebooks/'+book.id)")).title,'Other tab');assert(run('dirty'));assert(!get('#writeError').hidden);
 console.log('Coalesced autosave and two-tab conflict recovery passed');
 process.exit(0)
})().catch(e=>{console.log(get('#toast').textContent);console.error(e);process.exit(1)})
