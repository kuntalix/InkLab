'use strict';
// Exercise the real cell creation/rendering and the real code textarea key handler
// in a minimal DOM harness so the test does not require a browser installation.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const input=fs.readFileSync('static/app.js','utf8');
class E{
 constructor(tag,cls='',text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];this.style={};this.dataset={};this.attrs={};this.value=''}
 append(...items){this.children.push(...items)}
 insertBefore(child,before){const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child)}
 replaceChildren(...items){this.children=items}
 setAttribute(k,v){this.attrs[k]=v}
 focus(){this.focused=true}
 scrollIntoView(){this.scrolled=true}
 querySelector(selector){const match=n=>selector.split(',').some(x=>x.startsWith('.')?n.className?.split(' ').includes(x.slice(1)):n.tag===x);for(const n of this.children){if(!n||typeof n!=='object')continue;if(match(n))return n;const d=n.querySelector?.(selector);if(d)return d}return null}
}
const wrap=new E('div'),runs=[],errors=[];let id=0;
function getId(n,target){if(n.id===target)return n;for(const c of n.children){if(c instanceof E){const hit=getId(c,target);if(hit)return hit}}}
const context=vm.createContext({console,uid:()=>String(++id),document:{getElementById:id=>getId(wrap,id),createTextNode:s=>s},$:s=>{assert.equal(s,'#cells');return wrap},LANG:{python:'Python',java:'Java',cpp:'C++',javascript:'JavaScript',sql:'SQL'},localStorage:{getItem:()=> 'python',setItem:()=>{}},el:(...a)=>new E(...a),button:(t,fn,cls)=>Object.assign(new E('button',cls,t),{onclick:fn}),clone:x=>JSON.parse(JSON.stringify(x)),mark:()=>{},updateMeta:()=>{},enhanceEditor:()=>{},paintOutput:()=>{},estimateCell:()=>{},practiceCellLabel:()=>{},problemCell:()=>{},textCell:(c,node)=>node.append(new E('div','rich-note')),drawCell:()=>{},imageCell:()=>{},mathCell:()=>{},visualCell:()=>{},chartCell:()=>{},runAllActive:false,running:new Set(),samples:{},runCell:c=>{runs.push(c.id);context.running.add(c.id)},book:{cells:[]}});
vm.runInContext(input.slice(input.indexOf('function addCell('),input.indexOf('// Small safe Markdown')),context);
vm.runInContext(input.slice(input.indexOf('function codeCell('),input.indexOf('function paintOutput(')),context);
const first={id:'first',type:'code',lang:'java',code:'example',context:false,persistent:false,problemId:'q'};
const q={id:'q',type:'problem',title:'Practice'};
const last={id:'last',type:'text',text:'preserve me',problemId:'q'};
context.book.cells=[q,first,last];context.renderCells();
function cells(){return context.book.cells}
function key(editor,key,options={}){let prevented=false;editor.onkeydown({key,ctrlKey:false,metaKey:false,shiftKey:false,altKey:false,isComposing:false,repeat:false,preventDefault(){prevented=true},...options});return prevented}
const oldEditor=wrap.children[2].querySelector('.code-input');
assert(key(oldEditor,'Enter',{shiftKey:true}));
assert.deepStrictEqual(runs,['first']);assert.equal(cells().length,4);const added=cells()[2];assert.equal(added.type,'code');assert.equal(added.lang,'java');assert.equal(added.code,'');assert.equal(added.problemId,'q');assert.equal(added.context,false);assert.equal(added.persistent,false);assert.equal(cells()[3],last);
assert(getId(wrap,'cell-'+added.id).querySelector('.code-input').focused);
assert.equal(wrap.children.filter(n=>n.className==='cell-gap').length,3);
assert(key(oldEditor,'Enter',{shiftKey:true,repeat:true}));assert.equal(cells().length,4);assert.equal(runs.length,1);
const nextEditor=getId(wrap,'cell-'+added.id).querySelector('.code-input');
assert(key(nextEditor,'Enter',{ctrlKey:true}));assert.equal(cells().length,4);assert.equal(runs.length,2);
assert(!key(nextEditor,'Enter',{shiftKey:true,isComposing:true}));assert.equal(cells().length,4);
const gap=wrap.children[3];assert.equal(gap.className,'cell-gap');assert.equal(gap.children[0].children.length,3);gap.children[0].children[1].onclick();
assert.equal(cells()[2].type,'text');assert.equal(cells()[2].problemId,'q');assert.equal(cells()[3],added);
context.addBetween(cells()[2],added,'draw');assert.equal(cells()[3].type,'draw');assert.equal(cells()[4],added);assert.equal(last.text,'preserve me');
context.addBetween(first,last,'code');assert.equal(cells().length,6,'stale gap should not insert');
context.running.clear();context.runAndInsert(last);assert.equal(cells().length,6,'text should never run/insert');
console.log('Code Shift+Enter, Ctrl+Enter, language/options, practice linking, repeat guard, and exact-position gap insertion passed');
