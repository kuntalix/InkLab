'use strict';
// A small numerical expression grammar. Only the listed functions and numbers
// can be evaluated. No scripting, property access or dynamic code generation.
const InkPlot=(()=>{
 const fn={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,
  exp:Math.exp,ln:Math.log,log:Math.log10,sqrt:Math.sqrt,abs:Math.abs,floor:Math.floor,ceil:Math.ceil};
 function parse(source){
  const s=String(source).trim().toLowerCase().replaceAll('π','pi').replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/');
  if(s.length>180)throw Error('Use a shorter formula (up to 180 characters).');
  const tokens=s.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[^\s]/g)||[];
  let i=0;
  const at=()=>tokens[i];
  function parenthesis(){
   if(tokens[i++]!=='(')throw Error('Use brackets after a function, for example sin(x).');
   const result=expression();if(tokens[i++]!==')')throw Error('Missing closing bracket.');
   return result
  }
  function primary(){
   if(at()==='(')return parenthesis();
   const tok=tokens[i++];
   if(tok==='x')return x=>x;
   if(tok==='pi')return ()=>Math.PI;
   if(tok==='e')return ()=>Math.E;
   if(Object.hasOwn(fn,tok)){const value=parenthesis();return x=>fn[tok](value(x))}
   if(tok&&Number.isFinite(Number(tok)))return ()=>Number(tok);
   throw Error(tok?'Unknown term “'+tok+'”. Use x as the variable.':'Complete the formula first.')
  }
  function unary(){
   if(at()==='-'){i++;const rhs=unary();return x=>-rhs(x)}
   if(at()==='+'){i++;return unary()}
   const base=primary();
   if(at()!=='^')return base;
   i++;const exponent=unary();return x=>base(x)**exponent(x)
  }
  function product(){
   let value=unary();
   while(at()==='*'||at()==='/'||at()==='('||/^[a-z]+$/.test(at()||'')){
    const left=value,op=at();if(op==='*'||op==='/')i++;
    const right=unary();value=op==='/'?x=>left(x)/right(x):x=>left(x)*right(x)
   }
   return value
  }
  function expression(){
   let value=product();
   while(at()==='+'||at()==='-'){
    const left=value,op=tokens[i++],right=product();
    value=op==='+'?x=>left(x)+right(x):x=>left(x)-right(x)
   }
   return value
  }
  const result=expression();
  if(i!==tokens.length)throw Error('Unexpected term “'+at()+'”.');
  return result
 }
 function clean(data){
  if(!data||typeof data.a!=='string')return undefined;
  return {a:data.a.slice(0,180),b:String(data.b||'').slice(0,180),zoom:Number.isInteger(data.zoom)?Math.min(6,Math.max(-6,data.zoom)):0}
 }
 function sample(f,x){const y=f(x);return Number.isFinite(y)&&Math.abs(y)<1e14?y:null}
 const fmt=n=>n===null?'undefined':String(Number(n.toPrecision(6)));
 function draw(canvas,config){
  const {a,b,zoom}=config;
  const functions=[parse(a)];if(b.trim())functions.push(parse(b));
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const unit=w/20*2**zoom,step=2**(-zoom),cx=w/2,cy=h/2;
  const line=(x,y,x1,y1)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);ctx.stroke()};
  ctx.fillStyle='#f9fbff';ctx.fillRect(0,0,w,h);ctx.lineWidth=1.2;ctx.strokeStyle='#dde5f2';
  ctx.font='19px Arial';ctx.fillStyle='#51617b';ctx.textAlign='center';
  for(let i=-10;i<=10;i++){
   line(cx+i*unit*step,0,cx+i*unit*step,h);if(i%2===0&&Math.abs(i)<10)ctx.fillText(fmt(i*step),cx+i*unit*step,cy+24)
  }
  for(let i=-5;i<=5;i++){
   line(0,cy+i*unit*step,w,cy+i*unit*step);
   if(i!==0&&Math.abs(i)%2===0)ctx.fillText(fmt(-i*step),cx-28,cy+i*unit*step+6)
  }
  ctx.strokeStyle='#6b7b91';ctx.lineWidth=2;line(cx,0,cx,h);line(0,cy,w,cy);
  ctx.fillText('x',w-18,cy-10);ctx.fillText('y',cx+15,20);
  for(const [index,f] of functions.entries()){
   ctx.lineWidth=4;ctx.strokeStyle=index?'#c24164':'#2852d0';ctx.beginPath();
   let prev=null;
   for(let pos=0;pos<=w;pos++){
    const y=sample(f,(pos-cx)/unit),py=y===null?NaN:cy-y*unit;
    if(!Number.isFinite(py)||Math.abs(py)>h*3){prev=null;continue}
    if(prev===null||Math.abs(py-prev)>h*.7)ctx.moveTo(pos,py);else ctx.lineTo(pos,py);
    prev=py
   }
   ctx.stroke()
  }
  return {unit,functions,cx,cy,step}
 }
 return {parse,clean,draw,sample,fmt}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=InkPlot;
