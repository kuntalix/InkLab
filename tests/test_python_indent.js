const fs=require('fs'),vm=require('vm'),assert=require('assert');
const s=fs.readFileSync('static/studio.js','utf8');
const context=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function lineSpan'),s.indexOf('function keyboardEditor')),context);
const run=(name,...args)=>JSON.parse(JSON.stringify(vm.runInContext(name+'('+args.map(x=>JSON.stringify(x)).join(',')+')',context)));
const enter=(text,position=text.length,end=position)=>run('pythonNewline',text,position,end);
const textCases=[
 ['if x:', 'if x:\n    '],
 ['if x: # test', 'if x: # test\n    '],
 ['def f():\n    if x:', 'def f():\n    if x:\n        '],
 ['def f():\n    x=1', 'def f():\n    x=1\n    '],
 ['# comment:', '# comment:\n'],
 ['s = "abc:"', 's = "abc:"\n'],
 ['if x: pass', 'if x: pass\n'],
 ['def f(\n    x,\n    y\n): # test','def f(\n    x,\n    y\n): # test\n    '],
 ['value = (\n    1 + 2\n    )','value = (\n    1 + 2\n    )\n'],
 ['    nums = [1,','    nums = [1,\n            '],
 ['def f():\n    nums = [','def f():\n    nums = [\n        '],
 ['match x:\n    case 1:','match x:\n    case 1:\n        '],
 ['s = """abc:\n    text:','s = """abc:\n    text:\n    '],
 ['    # comment:', '    # comment:\n    '],
 ['    ', '    \n    '],
 ['', '\n']
];
for(const [a,b] of textCases)assert.strictEqual(enter(a).value,b,a);
assert.deepStrictEqual(enter('items = []',9),{value:'items = [\n    \n]',start:14,end:14});
assert.deepStrictEqual(run('pythonTab','  ',2,2,false),{value:'    ',start:4,end:4});
assert.deepStrictEqual(run('pythonTab','        ',8,8,true),{value:'    ',start:4,end:4});
assert.deepStrictEqual(run('pythonTab','    print(x)',12,12,true),{value:'print(x)',start:8,end:8});
assert.deepStrictEqual(run('pythonBackspace','        ',8,8),{value:'    ',start:4,end:4});
assert.deepStrictEqual(run('pythonBackspace','      ',6,6),{value:'    ',start:4,end:4});
assert.strictEqual(run('pythonBackspace','    x',5,5),null);
const clause=(s)=>run('pythonClauseColon',s,s.length,s.length);
assert.strictEqual(clause('if condition:\n    print(1)\n    else').value,'if condition:\n    print(1)\nelse:');
assert.strictEqual(clause('try:\n    call()\n    except ValueError').value,'try:\n    call()\nexcept ValueError:');
assert.strictEqual(clause('if a:\n    if b:\n        pass\n    else'),null);
assert.strictEqual(clause('match value:\n    case 1:\n        print(1)\n        case 2').value,'match value:\n    case 1:\n        print(1)\n    case 2:');
assert.strictEqual(clause('if a:\n    pass\nprint(1)\n    else'),null);
console.log('Python indentation: nested blocks, comments, strings, multiline expressions, tab stops, backspace, clause alignment passed');
