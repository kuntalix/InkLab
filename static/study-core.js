'use strict';
// Pure scheduling, preference validation and timing logic, shared with Node tests.
const StudyCore=(()=>{
 const defaults=Object.freeze({
  accent:'blue',width:'balanced',spacing:'comfortable',motion:true,
  noteSize:16,paper:'grid',codeSize:14,timeout:60,kernel:true,suggestions:true,
  diagnostics:true,autosave:900,focus:25,rest:5,goal:60,outputs:true,hideAnswers:false,
  readerSize:100,stopOnError:true,automaticDesk:true
 });
 const ranges={focus:[1,180],rest:[1,60],goal:[5,900],noteSize:[12,32],codeSize:[12,20],readerSize:[80,150]};
 const lists={accent:['blue','teal','iris','rose'],width:['narrow','balanced','wide'],spacing:['compact','comfortable'],
  paper:['grid','dots','ruled','blank'],autosave:[450,900,2000,4000],timeout:[15,30,60,120,300]};
 function read(key,otherwise){
  try{return JSON.parse(localStorage.getItem('inklab-'+key))??otherwise}catch{return otherwise}
 }
 function save(key,data){try{localStorage.setItem('inklab-'+key,JSON.stringify(data));return true}catch{return false}}
 function preferences(raw){
  const result={...defaults};
  for(const [key,def] of Object.entries(defaults)){
   const v=raw?.[key];
   if(typeof def==='boolean'&&typeof v==='boolean')result[key]=v;
   if(lists[key]?.includes(v))result[key]=v;
   if(ranges[key]&&Number.isInteger(v)&&v>=ranges[key][0]&&v<=ranges[key][1])result[key]=v;
  }
  return result
 }
 const prefs=preferences(read('prefs-4',{}));
 const kinds=['Study','Homework','Exam','Project','Revision'];
 const kind=v=>kinds.includes(v)?v:'Study';
 function date(d=new Date()){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 }
 function validDate(value){
  return typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&date(new Date(value+'T12:00:00'))===value?value:''
 }
 function shift(day,n){
  const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return date(d)
 }
 function dateLabel(day,now=date()){
  if(!validDate(day))return 'No date';
  if(day===now)return 'Today';
  if(day===shift(now,1))return 'Tomorrow';
  if(day===shift(now,-1))return 'Yesterday';
  return new Date(day+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:day.slice(0,4)===now.slice(0,4)?undefined:'numeric'})
 }
 function tasks(rows,filter,query='',today=date()){
  const list=[];
  for(const n of rows){
   for(const t of [...n.tasks,...n.problems]){
    if(filter==='Done'?!t.done:t.done)continue;
    if(filter==='Today'&&(!t.due||t.due>today))continue;
    if(filter==='Upcoming'&&(!t.due||t.due<=today))continue;
    if(filter==='Exams'&&t.kind!=='Exam')continue;
    if(query&&!([t.text,n.title,n.folder,t.kind].join(' ').toLowerCase().includes(query.trim().toLowerCase())))continue;
    list.push({...t,owner:n.id,notebook:n.title})
   }
  }
  return list.sort((a,b)=>(a.due||'9999-12-31').localeCompare(b.due||'9999-12-31')||Number(!!b.priority)-Number(!!a.priority)||a.text.localeCompare(b.text))
 }
 function grade(card,rating,today=date()){
  const old=Number.isInteger(card.interval)?Math.max(0,Math.min(365,card.interval)):0;
  const days={again:0,hard:Math.max(1,Math.round(old*1.2)),good:old?Math.max(3,Math.round(old*2.3)):2,easy:old?Math.max(5,Math.round(old*3.2)):5};
  if(!Object.hasOwn(days,rating))throw Error('Unknown rating');
  const interval=Math.min(365,days[rating]);
  return {interval,due:shift(today,interval),lastReview:today}
 }
 function importCards(items,idMap,uid){
  if(!Array.isArray(items))return [];
  return items.filter(c=>c&&typeof c.front==='string'&&c.front.trim()&&typeof c.back==='string'&&c.back.trim()).slice(0,500).map(c=>({
   id:uid(),front:c.front.slice(0,1000),back:c.back.slice(0,10000),source:idMap.get(c.source)||'',
   due:validDate(c.due)||date(),interval:Number.isInteger(c.interval)?Math.max(0,Math.min(365,c.interval)):0,lastReview:validDate(c.lastReview)
  }))
 }
 function reset(mode='focus'){
  if(mode!=='rest')mode='focus';
  const total=prefs[mode]*60000;
  return {mode,total,left:total,end:0}
 }
 function clock(data){
  if(!['focus','rest'].includes(data?.mode)||!Number.isInteger(data.total)||data.total<60000||data.total>10800000||
     !Number.isSafeInteger(data.left)||data.left<0||data.left>data.total||!Number.isSafeInteger(data.end)||data.end<0)return reset();
  return {...data}
 }
 function remaining(c,now=Date.now()){return c.end?Math.min(c.total,Math.max(0,c.end-now)):c.left}
 function toggle(c,now=Date.now()){
  return c.end?{...c,left:remaining(c,now),end:0}:{...c,end:now+c.left}
 }
 function complete(c,log,now=Date.now()){
  if(!c.end||remaining(c,now))return null;
  const day=date(new Date(c.end)),stats={...log};
  if(c.mode==='focus')stats[day]=(Number(stats[day])||0)+Math.round(c.total/60000);
  for(const d of Object.keys(stats))if(!validDate(d)||d<shift(date(new Date(now)),-30))delete stats[d];
  return {clock:reset(c.mode==='rest'?'focus':'rest'),stats}
 }
 function formatTime(ms){
  const sec=Math.ceil(ms/1000);
  return [Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')
 }
 return {prefs,preferences,defaults,ranges,kinds,kind,read,save,grade,importCards,reset,clock,remaining,toggle,complete,formatTime,date,shift,validDate,dateLabel,tasks,lineHeight:()=>Math.round(prefs.codeSize*1.55)}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudyCore;
