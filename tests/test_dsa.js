const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync('static/dsa.js','utf8'),context);
function run(config){return JSON.parse(JSON.stringify(vm.runInContext('algorithmFrames('+JSON.stringify(config)+')',context)))}
for(const mode of ['bubble','selection','insertion']){const f=run({mode,values:'7,2,-3,2,4'});assert.deepEqual(f.at(-1).values,[-3,2,2,4,7]);}
assert.match(run({mode:'binary',values:'7,3,1,4',target:4}).at(-1).msg,/Found/);
assert.match(run({mode:'linear',values:'1,4,5',target:9}).at(-1).msg,/Not found/);
assert.deepEqual(run({mode:'reverse',values:'1,2,3'}).at(-1).values,[3,2,1]);
assert.equal(run({mode:'bfs',edges:'A-B,A-C,B-D',start:'A'}).at(-1).msg,'Traversal: A → B → C → D');
assert.equal(run({mode:'dfs',edges:'A-B,A-C,B-D',start:'A'}).at(-1).msg,'Traversal: A → B → D → C');
const tree=run({mode:'tree',values:'5,2,8'}).at(-1);assert.equal(tree.nodes[0].left,'1');assert.equal(tree.nodes[0].right,'2');
console.log('DSA algorithm assertions passed');
