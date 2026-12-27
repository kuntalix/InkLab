'use strict';

function duplicateStudyData(original){
 const cells=duplicateNotebookCells(original.cells);
 const ids=new Map(original.cells.map((c,i)=>[c.id,cells[i].id]));
 return {cells,tasks:clone(original.tasks||[]),cards:StudyCore.importCards(original.cards,ids,uid)};
}

(()=>{
 const S=StudyCore,p=S.prefs,root=document.body,dialog=$('#advancedDialog');
 const ico=(name,size=17)=>{
  const make=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const svg=make('svg');
  for(const [k,v] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'ink-icon'}))svg.setAttribute(k,v);
  for(const [tag,attrs] of InkIcons[name]||InkIcons.BookOpen){
   const node=make(tag);
   for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
   svg.append(node)
  }
  return svg
 };
 const ui=(tag,cls,...items)=>{const n=el(tag,cls);n.append(...items);return n};
 const row=(...items)=>ui('div','s-row',...items);
 const stack=(...items)=>ui('div','s-stack',...items);
 const muted=text=>el('div','s-muted',text);
 const title=(icon,text)=>ui('h3','s-head',ico(icon),text);
 const small=text=>el('span','s-small',text);
 const fill=()=>el('span','s-flex');
 const close=()=>dialog.close();
 function label(b,icon,text='',hint='',size=17){
  b.classList.add('ink-btn');b.replaceChildren(ico(icon,size));
  if(text)b.append(el('span','ink-label',text));
  else b.classList.add('icon-only');
  const tip=hint||text||b.title;
  b.title=tip;
  if(!text)b.setAttribute('aria-label',tip);
  return b
 }
 function action(icon,text,fn,cls='',hint=''){
  return label(button('',fn,cls),icon,text,hint)
 }
 function id(b,key){b.id=key;return b}
 function input(name,value='',type='text'){
  const x=field(name,value,type);x.autocomplete='off';return x
 }
 function select(items,val,name,fn){
  const x=choice(items.map(v=>Array.isArray(v)?v:[v,v]),String(val),name,fn||(()=>{}));return x
 }
 function check(name,value,fn){
  const x=el('input');x.type='checkbox';x.checked=value;x.setAttribute('aria-label',name);
  x.onchange=()=>fn(x.checked);return x
 }
 function group(text,control){return ui('label','s-field',small(text),control)}
 function message(text){return ui('div','s-message',ico('CircleAlert'),muted(text))}
 function blank(icon,head,desc,...actions){
  return ui('div','s-empty',ico(icon,27),el('strong','',head),muted(desc),...actions)
 }
 function modal(text,cls=''){
  const panel=popup(text),body=el('div','student-page '+cls);
  panel.append(body);dialog.scrollTop=0;return body
 }
 function tabs(names,current,fn){
  const bar=el('div','s-tabs');
  for(const name of names){
   const b=button(name,()=>fn(name));b.setAttribute('aria-pressed',name===current);bar.append(b)
  }
  return bar
 }
 function dirtyStudy(){
  mark();refreshDesk()
 }
 function tasks(){return Array.isArray(book?.tasks)?book.tasks:[]}
 function cards(){return Array.isArray(book?.cards)?book.cards:[]}
 function dueCards(){return cards().filter(x=>!x.due||x.due<=S.date())}
 function closeSide(){
  $('.shell').classList.remove('mobile-open');
  if(innerWidth<1230)showDesk(false)
 }
 function startInBook(fn){
  if(!book){toast('Create a notebook first.');return}
  closeSide();fn()
 }
 const setupNav=()=>{
  $('.brand .logo').replaceChildren(ico('PenTool',23));
  $('.brand small').textContent='Study workspace';
  const palette=id(action('Command','',()=>commandPalette(),'ghost','Commands  ·  Ctrl+Shift+P'),'commandBtn');
  $('.brand').append(fill(),palette);
  $('.search span').replaceChildren(ico('Search',16));
  $('#search').placeholder='Search notes and tools';
  const newBtn=$('#newNotebook');
  label(newBtn,'Plus','New notebook');
  const make=ui('div','s-new');
  newBtn.before(make);make.append(newBtn,id(action('LayoutTemplate','',()=>templates(),'','Notebook templates'),'templatesBtn'));
  const navigation=$('#studyNav');
  const personal=(icoName,txt,fn,key)=>id(action(icoName,txt,()=>{closeSide();fn()},'nav-item'),key);
  navigation.append(personal('CalendarDays','Study planner',()=>planner(),'plannerBtn'),
    personal('Layers','Flashcards',()=>deck(),'cardsBtn'),$('#practiceBtn'),$('#mistakesBtn'));
  for(const [key,icon,txt] of [
   ['practiceBtn','SquareCheckBig','Practice library'],['mistakesBtn','BookMarked','Mistake notebook'],
   ['globalSearch','Search','Search all notes'],['taskBtn','ListChecks','Notebook tasks'],
   ['aiBtn','Sparkles','AI assistant'],['toolsBtn','Waypoints','Integrations'],
   ['shortcutsBtn','Keyboard','Shortcuts'],['importBtn','FileInput','Import'],['runtimeBtn','CodeXml','Runtimes'],
   ['terminalBtn','SquareTerminal','Terminal'],['themeBtn','Moon',''],['sidebarToggle','PanelLeft',''],
   ['saveBtn','Save',''],['saveAsBtn','SaveAll','Save as'],['runAll','Play','Run all'],
   ['exportBtn','Share2','Export'],['folderBtn','FolderOpen','Move'],['historyBtn','History','History'],
   ['duplicateBtn','Copy','Duplicate'],['deleteBtn','Trash2',''],['openFolderBtn','ArrowUpRight','']
  ]){
   const b=$('#'+key);
   label(b,icon,txt,({deleteBtn:'Move notebook to trash',saveBtn:'Save now · Ctrl+S',exportBtn:'Share or export notebook',saveAsBtn:'Save as · Ctrl+Shift+S',themeBtn:'Change theme',openFolderBtn:'Show workspace folder',sidebarToggle:'Toggle sidebar',runtimeBtn:'Runtime manager',terminalBtn:'PowerShell terminal'})[key]||txt);
  }
  const plotBtn=personal('SquareFunction','Function plotter',()=>graph(),'plotBtn');
  navigation.append(plotBtn);searchTools.push(['Function plotter and CSV','plotBtn']);
  for(const b of navigation.children)b.classList.add('nav-item');
  $('#cardsBtn').append(id(el('span','s-badge'),'cardsCount'));
  $('#plannerBtn').append(id(el('span','s-badge'),'tasksCount'));
  const cfg=id(action('Settings','Settings',()=>{closeSide();settings()},'nav-item'),'settingsBtn');
  $('.preferences-bar').append(cfg,$('#themeBtn'),id(action('Focus','',()=>zen(),'ghost','Focus mode · Alt+Z'),'focusBtn'));
  $('#explorerToolsToggle').firstChild.textContent='More tools ';
  $('#workspaceToolsToggle').firstChild.textContent='Developer tools ';
  if(!localStorage.getItem('inklab-explorer-tools'))explorerShowTools(false);
  const actions=$$('#explorerActions button');
  ['FolderPlus','FilePlus2','ChevronsDownUp','ChevronsUpDown'].forEach((n,i)=>label(actions[i],n,'',actions[i].title,15));
  const quick=$$('#explorerQuick button');quick[1].setAttribute('aria-label','Trash / Undo');
  ['FolderOpen','Trash2','RefreshCw','SlidersHorizontal'].forEach((n,i)=>{
   const t=['Open','Trash','',''][i];label(quick[i],n,t,quick[i].title,14)
  });
  $('#notebookList').after($('#explorerQuick'));
  label(navBtn,'ListTree','Cells','Find a cell  ·  Ctrl+Shift+O');
  navBtn.id='cellsBtn';
  $('#saveState').before(id(action('Timer','',()=>toggleDesk(),'','Show study desk'),'clockBtn'));
  $('.top-actions').append(id(action('PanelRight','',()=>toggleDesk(),'','Study desk'),'deskToggle'));
  // Keep desktop keyboard navigation useful on small screens too.
  $('#titleInput').maxLength=180;
  for(const b of $$('.insert-toolbar button')){
   const [name,txt]=({handwritten:['PencilLine','Ink'],typed:['AlignLeft','Text'],code:['CodeXml','Code'],draw:['Shapes','Draw'],image:['Image','Image'],math:['Sigma','Math'],visual:['GitBranch','DSA'],chart:['ChartColumn','Chart'],problem:['SquareCheckBig','Practice'],pdf:['FileText','PDF']})[b.dataset.style||b.dataset.add||'pdf'];
   label(b,name,txt,b.title||b.textContent,16)
  }
  $('.insert-toolbar>span').textContent='Insert';
  shortcutRows.unshift(['Ctrl+,','Settings'],['Alt+Z','Focus mode'],['Ctrl+Shift+P','Search commands, notebooks and cells'],['Ctrl+Shift+O','Cell navigator']);
  const head=$('.subtitle');
  head.prepend(ico('Rows3',14));
  $('#dateText').before(ico('CalendarDays',14));
  const foot=$('#book>footer');
  foot.replaceChildren('Ctrl+S to save  ·  Ctrl+Shift+P for commands  ·  Only run code you trust.');
  const error=id(el('div','s-error'),'writeError');error.hidden=true;error.setAttribute('role','alert');
  $('.topbar').after(error);
  document.addEventListener('inklab:save-error',e=>{
   error.hidden=false;error.replaceChildren(ico('CircleAlert'),el('span','',e.detail),
    action('Download','Download edits',()=>download('InkLab-recovery.json',JSON.stringify(book,null,2),'application/json')),
    action('RefreshCw','Retry',persist))
  });
  document.addEventListener('inklab:saved',()=>{error.hidden=true;refreshOutline()});
  for(const b of [$('#saveAsBtn'),$('#exportBtn')])b.addEventListener('click',()=>{
   $(b.id==='saveAsBtn'?'#exportMenu':'#saveAsMenu').hidden=true
  });
  $('#taskBtn').onclick=()=>startInBook(()=>planner('All',book.id));
  $('#themeBtn').addEventListener('click',themeIcon);
  searchTools.push(['Study planner and exams','plannerBtn'],['Flashcards and review','cardsBtn'],['Notebook templates','templatesBtn'],['Study desk and timer','deskToggle'],['Focus mode','focusBtn'],['Settings','settingsBtn']);
  explorerApplySettings()
 };
 function themeIcon(){
  const dark=root.classList.contains('dark');
  label($('#themeBtn'),dark?'Sun':'Moon','',dark?'Switch to light theme':'Switch to dark theme')
 }
 function zen(){
  const enabled=root.classList.toggle('s-zen');
  $('.shell').classList.remove('mobile-open');
  $('#zenExit').hidden=!enabled;
  if(enabled)toast('Focus mode · Press Esc to exit')
 }
 function applyStyle(){
  root.dataset.accent=p.accent;root.dataset.spacing=p.spacing;root.dataset.width=p.width;
  root.classList.toggle('s-still',!p.motion);
  root.style.setProperty('--s-mono',p.codeSize+'px');
  root.style.setProperty('--s-line',S.lineHeight()+'px');
  root.style.setProperty('--s-reader',p.readerSize/100);
  for(const editor of $$('.code-input')){
   const height=Math.min(480,Math.max(110,editor.value.split('\n').length*S.lineHeight()+30))+'px';
   const area=editor.closest('.code-area');
   for(const node of area.querySelectorAll('.gutter,.highlight-code,.code-input'))node.style.height=height;
  }
  for(const node of $$('.reader-note'))node.style.fontSize=(Number(node.dataset.baseSize)*p.readerSize/100)+'px';
  if(!p.diagnostics)for(const hint of $$('.lab-diagnostic'))hint.hidden=true;
  themeIcon()
 }
 // The desk stays available while the user writes, runs a cell or switches notebooks.
 const desk=$('#studyDesk');
 let timerData=S.read('focus-state',{}),clock=S.clock(timerData.clock),stats=timerData.stats||{};
 const desktop=matchMedia('(min-width: 1230px)');
 let tickHandle=null,day=S.date();
 function stashClock(){if(!S.save('focus-state',{clock,stats}))toast('Timer progress could not be saved in this browser.')}
 function newClock(mode){
  if((clock.end||clock.left<clock.total)&&!confirm('Reset the current timer? Partial sessions do not count toward your goal.'))return;
  clock=S.reset(mode);stashClock();tick()
 }
 function toggleClock(){
  if(clock.end&&!S.remaining(clock)){tick();return}
  clock=S.toggle(clock);stashClock();tick()
 }
 function tick(){
  const result=S.complete(clock,stats);
  if(result){
   const studying=clock.mode==='focus';
   clock=result.clock;stats=result.stats;stashClock();
   toast(studying?'Focus session complete. Take a break.':'Break complete. Ready to study.');
   if($('#plannerStats'))renderStats($('#plannerStats'))
  }
  if(day!==S.date()){day=S.date();refreshDesk()}
  const time=S.formatTime(S.remaining(clock)),active=!!clock.end;
  const current=$('#timerValue');
  if(current.textContent!==time)current.textContent=time;
  const start=$('#timerStart'),txt=active?'Pause':clock.left<clock.total?'Resume':'Start';
  if(start.title!==txt)label(start,active?'Pause':'Play',txt);
  const ring=$('#timerRing');
  ring.style.setProperty('--progress',100*S.remaining(clock)/clock.total+'%');
  $('#timerFocus').setAttribute('aria-pressed',clock.mode==='focus');
  $('#timerRest').setAttribute('aria-pressed',clock.mode==='rest');
  const score=Number(stats[S.date()])||0;
  const goalLabel=score+' / '+p.goal+' min';
  if($('#timerScore').textContent!==goalLabel)$('#timerScore').textContent=goalLabel;
  $('#timerGoal').max=p.goal;$('#timerGoal').value=Math.min(score,p.goal);
  $('#clockBtn').hidden=!active&&clock.left===clock.total;
  $('#clockBtn').title=(clock.mode==='focus'?'Focus':'Break')+' · '+time;
  if($('#clockText').textContent!==time)$('#clockText').textContent=time;
  if(active&&!tickHandle)tickHandle=setInterval(tick,500);
  if(!active&&tickHandle){clearInterval(tickHandle);tickHandle=null}
  const pageTitle=(active?time+' · ':'')+(book?.title?book.title+' · ':'')+'InkLab';if(document.title!==pageTitle)document.title=pageTitle
 }
 function showDesk(open){
  desk.hidden=!open;$('#deskToggle').setAttribute('aria-pressed',open);
  if(open){closePracticeDock();$('.shell').classList.remove('mobile-open');refreshDesk();tick()}
 }
 function toggleDesk(){
  if(root.classList.contains('s-zen'))zen();
  const open=desk.hidden||$('main').classList.contains('practice-open');
  if(desktop.matches){p.automaticDesk=open;S.save('prefs-4',p)}
  showDesk(open)
 }
 function initDesk(){
  const mode=ui('div','s-tabs timer-modes',
   id(button('Focus',()=>{if(clock.mode!=='focus')newClock('focus')}),'timerFocus'),
   id(button('Break',()=>{if(clock.mode!=='rest')newClock('rest')}),'timerRest'));
  const ring=id(ui('div','timer-ring',id(el('strong'),'timerValue')),'timerRing');
  const tools=row(id(action('Play','Start',toggleClock,'primary'),'timerStart'),action('RotateCcw','',()=>newClock(clock.mode),'','Reset timer'));
  const timer=id(ui('div','focus-widget',row(title('Timer','Focus timer'),fill(),action('SlidersHorizontal','',()=>settings('Study'),'ghost','Timer settings')),mode,ring,tools,
    row(small('Daily goal'),fill(),id(small(''),'timerScore')),id(el('progress'),'timerGoal')),'focusWidget');
  timer.querySelector('progress').setAttribute('aria-label','Focus minutes today');
  desk.append(row(el('h2','','Study desk'),fill(),action('X','',toggleDesk,'ghost','Close study desk')),timer,
   id(el('div','desk-block'),'deskTasks'),id(el('div','desk-block'),'deskCards'),id(el('div','desk-block'),'deskOutline'));
  $('#clockBtn').append(id(el('span'),'clockText'));
  $('.topbar').prepend(id(action('Minimize2','Exit focus',zen,'','Exit focus mode'),'zenExit'));$('#zenExit').hidden=true;
  showDesk(desktop.matches&&p.automaticDesk);
  desktop.addEventListener('change',()=>showDesk(desktop.matches&&p.automaticDesk));
  window.addEventListener('storage',e=>{if(e.key==='inklab-focus-state'){
   const saved=S.read('focus-state',{});clock=S.clock(saved.clock);stats=saved.stats||{};tick()
  }});
  document.addEventListener('visibilitychange',()=>{tick();if(document.hidden&&dirty)persist()});
  tick()
 }
 function badge(node,n){
  node.hidden=!n;node.textContent=n||'';node.title='Due in this notebook'
 }
 function refreshOutline(){
  if(desk.hidden)return;
  const target=$('#deskOutline');
  const links=book?.cells.filter(c=>c.starred||c.type==='text'&&firstNoteLine(c))||[];
  target.replaceChildren(row(title('ListTree','Outline'),fill(),action('Search','',()=>startInBook(notebookNavigator),'ghost','Find any cell')));
  for(const c of links.slice(0,12)){
   const b=action(c.starred?'Bookmark':'AlignLeft',cellSearchLabel(c,0),()=>{closeSide();followCellLink({book:book.id,cell:c.id})},'outline-link');
   target.append(b)
  }
  if(!links.length)target.append(muted('Text headings and bookmarks appear here.'));
  if(links.length>12)target.append(button('All cells',notebookNavigator,'s-link'))
 }
 function refreshDesk(){
  const today=S.date(),all=tasks(),todo=all.filter(t=>!t.done).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||Number(!!b.priority)-Number(!!a.priority));
  const count=dueCards().length;
  badge($('#cardsCount'),count);badge($('#tasksCount'),todo.filter(t=>t.due&&t.due<=today).length);
  if(desk.hidden)return;
  const taskView=$('#deskTasks'),review=$('#deskCards');
  taskView.replaceChildren(row(title('ListChecks','Notebook tasks'),fill(),action('Plus','',()=>startInBook(()=>editTask(null,close)),'ghost','Add task')));
  for(const t of todo.slice(0,3)){
   const cb=check('Complete '+t.text,false,done=>{t.done=done;dirtyStudy()});
   taskView.append(ui('div','s-row desk-task',cb,button(t.text,()=>editTask(t,close),'desk-task-link'),t.due?el('span','s-small'+(t.due<today?' overdue':''),S.dateLabel(t.due)):''))
  }
  if(!todo.length)taskView.append(muted(all.length?'All tasks complete.':'Add a task or an exam date.'));
  taskView.append(button(all.length?(all.length-todo.length)+' of '+all.length+' done  ·  View planner':'Open planner',()=>planner(),'s-link'));
  review.replaceChildren(row(title('Layers','Flashcards'),fill(),action('Plus','',()=>startInBook(()=>editCard()),'ghost','New flashcard')));
  review.append(muted(cards().length?count+' due today · '+cards().length+' cards':'Make a card from any cell.'),
   button(count?'Review now':'Manage cards',()=>count?reviewCards(false):deck(),'s-link'));
  refreshOutline()
 }
 function renderStats(box){
  const now=S.date(),bars=el('div','s-week');
  let sum=0;
  for(let n=-6;n<=0;n++){
   const day=S.shift(now,n),num=Number(stats[day])||0;sum+=num;
   const b=ui('div','s-day',ui('div','s-day-track',el('i')),small(new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})));
   b.title=S.dateLabel(day)+' · '+num+' min';b.setAttribute('aria-label',b.title);
   b.querySelector('i').style.height=Math.min(100,100*num/p.goal)+'%';bars.append(b)
  }
  box.replaceChildren(stack(small('LAST 7 DAYS'),el('strong','',sum+' min'),muted((stats[now]||0)+' of '+p.goal+' min today')),bars)
 }
 // Reads use a compact index. All changes still go through the notebook editor,
 // including when a student completes work in a different subject.
 async function overview(body){
  body.append(muted('Loading notebooks…'));
  try{
   await persist();
   if(dirty)throw Error('Save your changes before opening the workspace overview.');
   const data=await api('/api/study-overview',{});
   if(!body.isConnected||!dialog.open)return;
   body.replaceChildren();
   if(data.skipped.length)body.append(message('Could not open '+data.skipped.join(', ')));
   return data.notebooks
  }catch(e){body.replaceChildren(message(e.message))}
 }
 async function activate(owner,body,action){
  if(!body.isConnected||!dialog.open)return;
  if(owner!==book?.id){
   if(running.size||runAllActive){body.prepend(message('Finish running code before switching notebooks.'));return}
   await openBook(owner)
  }
  if(!body.isConnected||!dialog.open)return;
  if(owner!==book?.id){body.prepend(message('Notebook unavailable. Refresh the explorer and try again.'));return}
  action()
 }
 function editTask(task=null,back=()=>planner(),preset='Study'){
  if(!book)return toast('Create a notebook first.');
  const owner=book,body=modal(task?'Edit task':'New task');
  const name=input('Task title',task?.text||''),date=input('Due date',task?.due??S.date(),'date');
  name.maxLength=500;name.required=true;
  const type=select(S.kinds,S.kind(task?.kind||preset),'Task type');
  const flag=check('High priority',!!task?.priority,()=>{});
  const done=check('Completed',!!task?.done,()=>{});
  const save=action('Check',task?'Save changes':'Add task',null,'primary');save.type='submit';
  const nav=row(button('Cancel',()=>back()),save);
  const form=ui('form','s-stack',group('Task',name),ui('div','s-cols',group('Type',type),group('Due date',date)),
   row(ui('label','s-row',flag,'High priority'),ui('label','s-row',done,'Completed')),nav);
  if(task)nav.prepend(action('Trash2','Delete',()=>{
   if(book!==owner||!confirm('Delete this task?'))return;
   book.tasks=tasks().filter(x=>x!==task);dirtyStudy();back()
  },'danger'),fill());
  form.onsubmit=e=>{
   e.preventDefault();if(book!==owner)return;
   if(!name.value.trim()){name.focus();return}
   if(!task&&tasks().length>=120){body.prepend(message('This notebook already has 120 tasks.'));return}
   const values={text:name.value.trim(),kind:type.value,priority:flag.checked,due:S.validDate(date.value),done:done.checked};
   if(task)Object.assign(task,values);else book.tasks=[...tasks(),{id:uid(),...values}];
   dirtyStudy();back()
  };
  body.append(muted(book.title),form);name.focus()
 }
 async function planner(filter='All',scope=''){
  closeSide();
  const body=modal('Study planner'),rows=await overview(body);
  if(!rows)return;
  if(!rows.length){body.append(blank('CalendarDays','Create a notebook first','Tasks are saved with the notebook they belong to.',action('Plus','New notebook',()=>{close();$('#newNotebook').click()},'primary')));return}
  const state={filter,scope},again=()=>planner(state.filter,state.scope);
  const summary=id(el('section','s-stats'),'plannerStats');renderStats(summary);
  const list=el('div','s-list'),q=input('Filter tasks or subjects');
  const subjects=select([['','All notebooks'],...rows.map(n=>[n.id,[n.folder,n.title].filter(Boolean).join(' / ')])],scope,'Notebook filter',v=>{state.scope=v;paint()});
  const newItem=(kind='Study')=>activate(state.scope||book?.id||rows[0].id,body,()=>editTask(null,again,kind));
  const tabbox=el('div');
  function paint(){
   list.replaceChildren();
   tabbox.replaceChildren(tabs(['All','Today','Upcoming','Exams','Done'],state.filter,v=>{state.filter=v;paint()}));
   const items=S.tasks(rows.filter(n=>!state.scope||n.id===state.scope),state.filter,q.value);
   if(!items.length)list.append(blank('ListChecks',q.value?'No matching tasks':'Nothing here yet',state.filter==='Today'?'Today includes overdue items and practice reviews.':'Add an assignment, exam or study session to a notebook.'));
   for(const t of items){
    const practice=t.kind==='Practice',due=t.due?S.dateLabel(t.due):'No date';
    const run=fn=>activate(t.owner,body,()=>{
     const task=tasks().find(x=>x.id===t.id);
     if(!practice&&!task){again();return}
     fn(task)
    });
    const go=()=>run(()=>{close();if(practice)followCellLink({book:t.owner,cell:t.id});else scrollTo({top:0})});
    const tick=practice?ico('BookOpen'):check('Complete '+t.text,t.done,v=>run(task=>{task.done=v;dirtyStudy();again()}));
    const edit=()=>run(task=>editTask(task,again));
    const name=button(t.text,practice?go:edit,'s-text-btn');
    const line=ui('div','s-record',tick,stack(name,muted(t.notebook+' · '+t.kind)),
     t.priority?ui('span','s-flag',ico('Flag',15)):'',
     el('span','s-date'+(!t.done&&t.due&&t.due<S.date()?' overdue':''),due),
     action('ArrowUpRight','',go,'ghost','Open '+t.notebook));
    if(t.done)line.classList.add('done');
    list.append(line)
   }
  }
  q.oninput=paint;
  const quick=input('Add a task, e.g. Solve two array problems');quick.maxLength=500;
  const add=button('Add',null,'primary');add.type='submit';
  const form=ui('form','s-row s-quick',quick,add);
  form.onsubmit=e=>{
   e.preventDefault();if(!quick.value.trim()){quick.focus();return}
   activate(state.scope||book?.id||rows[0].id,body,()=>{
    if(tasks().length>=120){body.prepend(message('The selected notebook already has 120 tasks.'));return}
    book.tasks=[...tasks(),{id:uid(),kind:'Study',due:S.date(),text:quick.value.trim(),done:false}];dirtyStudy();planner('Today',state.scope)
   })
  };
  const target=rows.find(n=>n.id===(state.scope||book?.id))||rows[0];
  const info=muted('Quick add for today · '+target.title);
  subjects.addEventListener('change',()=>{info.textContent='Quick add for today · '+(rows.find(n=>n.id===(state.scope||book?.id))||rows[0]).title});
  body.append(summary,row(title('CalendarDays','Assignments & exams'),fill(),action('GraduationCap','Add exam',()=>newItem('Exam')),action('Plus','New task',()=>newItem(),'primary')),
   ui('div','s-cols',q,subjects),tabbox,list,info,form);
  paint()
 }
 function editCard(card=null,source=null){
  if(!book)return toast('Open a notebook first.');
  if(!card&&cards().length>=500)return toast('This notebook already has 500 cards.');
  const owner=book;
  const answer=source?String(source.text||source.code||source.problemText||source.latex||source.recognized||source.pdfText||source.caption||'').trim():'';
  const front=area('Question',card?.front||source?.titleOverride||source?.title||'');
  const back=area('Answer',card?.back||answer.slice(0,10000));
  front.maxLength=1000;back.maxLength=10000;front.required=back.required=true;
  const body=modal(card?'Edit flashcard':'New flashcard','card-editor');
  const submit=action('Check',card?'Save changes':'Create card',null,'primary');submit.type='submit';
  const nav=row(button('Cancel',()=>deck()),submit);
  const form=ui('form','s-stack',group('Question',front),group('Answer',back),nav);
  const ref=source?.id||card?.source;
  if(ref&&book.cells.some(c=>c.id===ref))body.append(muted('Linked to '+book.title+' · Cell '+(book.cells.findIndex(c=>c.id===ref)+1)));
  else body.append(muted('Saved in '+book.title));
  if(answer.length>10000)body.append(message('Only the first 10,000 characters were copied. Shorten the answer before saving.'));
  if(card)nav.prepend(action('Trash2','Delete',()=>{
   if(book===owner&&confirm('Remove this card and its review schedule?')){
    book.cards=cards().filter(c=>c!==card);dirtyStudy();deck()
   }
  },'danger'),fill());
  form.onsubmit=e=>{
   e.preventDefault();if(owner!==book)return;
   if(!front.value.trim()||!back.value.trim()){(!front.value.trim()?front:back).focus();return}
   const pair={front:front.value.trim(),back:back.value.trim()};
   if(card)Object.assign(card,pair);
   else book.cards=[...cards(),{...pair,id:uid(),source:ref||'',due:S.date(),interval:0}];
   dirtyStudy();deck()
  };
  body.append(form);front.focus()
 }
 function deck(){
  closeSide();
  const body=modal('Flashcards');
  if(!book){body.append(blank('Layers','Create a notebook first','Every notebook has its own deck.',action('Plus','New notebook',()=>{close();$('#newNotebook').click()},'primary')));return}
  const owner=book,all=cards(),due=dueCards().length;
  const review=action('Play','Review due ('+due+')',()=>reviewCards(false),'primary');review.disabled=!due;
  body.append(row(title('Layers',book.title),fill(),action('Plus','New card',()=>editCard()),review));
  const list=el('div','s-list'),q=input('Search questions and answers');
  function paint(){
   list.replaceChildren();
   const match=q.value.trim().toLowerCase();
   for(const c of all.filter(x=>(x.front+' '+x.back).toLowerCase().includes(match)).sort((a,b)=>(a.due||'').localeCompare(b.due||''))){
    const item=ui('div','s-record',ico('Layers'),stack(button(c.front,()=>editCard(c),'s-text-btn'),muted(c.lastReview?'Last reviewed '+S.dateLabel(c.lastReview):'New card')),
     el('span','s-date',c.due>S.date()?S.dateLabel(c.due):'Due now'));
    if(c.source&&owner.cells.some(x=>x.id===c.source))item.append(action('ArrowUpRight','',()=>{close();followCellLink({book:owner.id,cell:c.source})},'ghost','Open source cell'));
    item.append(action('Pencil','',()=>editCard(c),'ghost','Edit card'));list.append(item)
   }
   if(!list.children.length)list.append(blank('Layers',all.length?'No matching cards':'Build your first deck',all.length?'Try another keyword.':'Use the layers icon on a cell to copy its contents into a linked flashcard.'))
  }
  q.oninput=paint;
  if(all.length)body.append(row(q,button('Practice all',()=>reviewCards(true))));
  body.append(list);paint();
  if(books.length>1){
   const other=el('div','s-stack');body.append(title('LibraryBig','Other notebooks'),other);
   overview(other).then(rows=>{
    if(!rows||!other.isConnected)return;
    let count=0;
    for(const n of rows.filter(n=>n.id!==owner.id&&n.due.length)){
     const num=n.due.filter(d=>d<=S.date()).length;count++;
     other.append(ui('div','s-record',ico('NotebookText'),stack(button(n.title,()=>activate(n.id,body,deck),'s-text-btn'),muted(n.due.length+' cards')),
      el('span','s-date',num+' due'),action('ArrowRight','',()=>activate(n.id,body,deck),'ghost','Open deck')))
    }
    if(!count)other.append(muted('No other decks yet.'))
   })
  }
 }
 function reviewCards(practice){
  const owner=book,list=practice?cards().slice():dueCards().sort((a,b)=>(a.due||'').localeCompare(b.due||''));
  if(!owner||!list.length)return deck();
  const body=modal(practice?'Practice all cards':'Review due cards','s-review');
  let i=0,revealed=false,prior=null,again=0;
  const goBack=()=>{
   if(!prior||owner!==book)return;
   Object.assign(list[--i],prior.state);again=prior.again;prior=null;revealed=true;dirtyStudy();paint()
  };
  function paint(){
   if(owner!==book||!dialog.open)return;
   const current=list[i];
   const head=row(small(owner.title),fill(),button('Back to deck',deck,'s-link'));
   if(prior)head.append(action('Undo2','Undo rating',goBack,'s-link'));
   const progress=el('progress','s-progress');progress.max=list.length;progress.value=i;progress.setAttribute('aria-label','Review progress');
   body.replaceChildren(head,progress);
   if(!current){
    body.append(blank('CircleCheck','Review complete',list.length+' reviewed'+(practice?' · Schedule unchanged':again?' · '+again+' still due today':' · Next reviews scheduled'),
     !practice&&again?button('Review again',()=>reviewCards(false),'primary'):button('Done',close,'primary')));return
   }
   const face=ui('div','s-card-face',small('QUESTION   '+(i+1)+' / '+list.length),el('h3','',current.front));
   if(revealed)face.append(small('ANSWER'),el('div','s-answer',current.back));
   body.append(face);
   if(!revealed){
    const reveal=action('Eye','Show answer',()=>{revealed=true;paint()},'primary');body.append(reveal);reveal.focus()
   }else if(practice){
    const next=action('ArrowRight','Next',()=>{i++;revealed=false;paint()},'primary');body.append(next);next.focus()
   }else{
    const rate=el('div','s-ratings');
    for(const key of ['again','hard','good','easy']){
     const next=S.grade(current,key),b=button('',()=>{
      if(owner!==book||list[i]!==current||!revealed)return;
      prior={state:{due:current.due,interval:current.interval,lastReview:current.lastReview},again};
      if(key==='again')again++;
      Object.assign(current,S.grade(current,key));i++;revealed=false;dirtyStudy();paint()
     });
     b.append(el('strong','',key[0].toUpperCase()+key.slice(1)),small(next.interval?next.interval+' day'+(next.interval===1?'':'s'):'Today'));rate.append(b)
    }
    body.append(rate,muted('Choose how easily you remembered. Again keeps the card due for another round today.'))
   }
  }
  paint()
 }
 // Templates create ordinary editable InkLab cells. Nothing runs on creation.
 function makeTemplate(key){
  const cells=[],todo=[],flash=[];
  const note=text=>cells.push({id:uid(),type:'text',text,style:'typed',font:'Segoe UI',fontSize:p.noteSize});
  const code=(lang,code,extra={})=>cells.push({id:uid(),type:'code',lang,code,stdin:'',timeout:p.timeout,persistent:p.kernel,output:null,...extra});
  const draw=()=>cells.push({id:uid(),type:'draw',height:320,paper:p.paper,shapes:[]});
  const card=(front,back,source=0)=>flash.push({id:uid(),front,back,source:cells[source].id,interval:0,due:S.date()});
  switch(key){
   case 'lecture':
    note('## Main idea\nWhat question did this lecture answer? Explain it in your own words.\n\n## Key terms\n- Term — meaning\n- Term — example');
    draw();note('## Recall without looking\nWrite three points from memory. Then add a question about anything that still feels unclear.');
    todo.push('Summarise the lecture from memory','Make two flashcards from today’s notes');break;
   case 'python':
    note('## Count words with a dictionary\nPredict the result for **red blue red green**. Then run the example and compare your prediction.');
    code('python','def count_words(text):\n    counts = {}\n    for word in text.lower().split():\n        counts[word] = counts.get(word, 0) + 1\n    return counts\n\nprint(count_words("red blue red green"))');
    note('## Your turn\nTry a sentence with mixed capitals. Then count punctuation and decide whether to remove it.');
    code('python','text = "Data data, science DATA"\n# Normalise the text and count the words here.');
    card('What does counts.get(word, 0) return for a missing key?','It returns 0 without adding the key to the dictionary.',1);
    card('Why convert the string to lowercase first?','It lets Data and data contribute to the same count.',1);
    todo.push('Test empty input and mixed capitals','Extend the function to remove punctuation');break;
   case 'dsa':{
    const problemId=uid();
    cells.push({id:problemId,type:'problem',title:'Binary search',url:'',slug:'',problemText:'Given a sorted array of distinct integers and a target, return its index or −1 if absent. Try [2, 5, 8, 12, 16] with target 12.',difficulty:'Easy',status:'To do',reviewDate:S.shift(S.date(),1)});
    cells.push({id:uid(),problemId,type:'visual',config:{mode:'binary',values:'2, 5, 8, 12, 16',target:12,edges:''}});
    code('java','class Solution {\n    int search(int[] a, int target) {\n        int lo = 0, hi = a.length - 1;\n        while (lo <= hi) {\n            int mid = lo + (hi - lo) / 2;\n            if (a[mid] == target) return mid;\n            if (a[mid] < target) lo = mid + 1;\n            else hi = mid - 1;\n        }\n        return -1;\n    }\n}',{problemId,javaMode:'dsa',expression:'new Solution().search(new int[]{2,5,8,12,16},12)',testCases:[['Middle','2,5,8,12,16','8','2'],['Missing','1,4,9','3','-1'],['Empty','','1','-1']].map(([name,a,t,expected])=>({name,input:'',expression:'new Solution().search(new int[]{'+a+'},'+t+')',expected}))});
    card('Why must the array be sorted?','Comparing the target with the middle value must rule out every element in one half.',1);
    todo.push('Trace each step of the search','Run the three tests and add a boundary case');break
   }
   case 'math':
    note('## Sum of the first n positive integers\nPair the first number with the last. What sum does each pair have? What happens when n is odd?');
    cells.push({type:'math',id:uid(),latex:'\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}',image:''});
    draw();code('python','for n in range(1, 11):\n    actual = sum(range(1, n + 1))\n    formula = n * (n + 1) // 2\n    print(n, actual, actual == formula)');
    note('## Proof\nWrite the sum forward and backward, add the two rows and divide by two. Explain why checking ten values alone cannot prove the formula.');
    card('What is 1 + 2 + … + n?','n(n + 1) / 2. Writing the sequence in both directions makes n pairs, each summing to n + 1.',1);
    todo.push('Write the pairing proof','Check n = 100 by hand');break;
   case 'sql':
    note('## Group scores by subject\nFind the mean score and number of tests for each subject. Try filtering the result with HAVING.');
    code('sql',"CREATE TABLE marks(subject TEXT, score INTEGER);\nINSERT INTO marks VALUES ('Math',82), ('Math',92), ('CS',90), ('CS',94);\n\nSELECT subject, COUNT(*) AS tests, AVG(score) AS mean\nFROM marks\nGROUP BY subject\nORDER BY mean DESC;");
    note('## What changed?\nWhich rows are grouped? Which column determines the order? Add a subject with one score and rerun the query.');
    card('How do WHERE and HAVING differ?','WHERE filters input rows before grouping. HAVING filters groups after aggregation.',1);
    todo.push('Keep only subjects with an average above 90');break;
   case 'data':
    note('## Explore a small dataset\nBefore running the code, decide whether the mean or the median better represents the typical journey.');
    code('python','from statistics import mean, median\n\nminutes = [15, 18, 21, 20, 65]\nprint("Mean", mean(minutes))\nprint("Median", median(minutes))');
    cells.push({id:uid(),type:'chart',config:{kind:'bar',data:'Mon,15\nTue,18\nWed,21\nThu,20\nFri,65'}});
    note('## Interpretation\nChange Friday’s journey to 25 minutes in both the chart and the code. Which measure changed more?');
    card('Why can the median be useful when data contain an outlier?','Its value depends on the middle position of the sorted sample. One very large value can move the mean much more.',1);
    todo.push('Compare the two summaries','Explain the effect of the outlier');break;
   default:throw Error('Unknown notebook template')
  }
  return {cells,cards:flash,tasks:todo.map(text=>({id:uid(),text,done:false,kind:'Study',due:S.date()}))}
 }
 const designs=[
  ['lecture','NotebookPen','Lecture notes','Key terms, diagrams and recall questions'],
  ['python','Braces','Python dictionaries','A runnable example and a coding challenge'],
  ['dsa','GitBranch','Java DSA','Binary search with a visual trace and tests'],
  ['math','Sigma','Math workbook','A formula, a proof and a Python check'],
  ['sql','Database','SQL practice','Group and filter a small SQLite dataset'],
  ['data','ChartColumn','Data analysis','Compare mean and median with a bar chart']
 ];
 function designGrid(here){
  const grid=el('div','s-templates');
  for(const [key,icon,text,detail] of designs){
   const b=button('',async()=>{
    if(running.size||runAllActive){toast('Stop running code before creating a notebook.');return}
    const data=makeTemplate(key);
    if(here&&book&&!book.cells.length){
     if(tasks().length+data.tasks.length>120||cards().length+data.cards.length>500)return toast('Start this template in a new notebook.');
     if(readerMode)setReaderMode(false);
     if(!book.title||book.title==='Untitled notebook')book.title=text;
     book.cells=data.cells;book.tasks=[...tasks(),...data.tasks];book.cards=[...cards(),...data.cards];
     mark();renderBook();await persist()
    }else{
     close();$('#search').value='';
     await newBook({...data,title:text,folder:explorerSelected});
    }
    window.scrollTo(0,0)
   },'s-design',text);
   b.append(ui('span','s-design-icon',ico(icon,21)),stack(el('strong','',text),muted(detail)),ico('ChevronRight',15));grid.append(b)
  }
  return grid
 }
 function templates(){
  closeSide();
  const body=modal('Notebook templates');
  body.append(muted('Create a new notebook in '+(explorerSelected||'the workspace root')+'. Each example is editable and code runs only when you choose Run.'),designGrid(false),
   action('Plus','Blank notebook',()=>{close();$('#newNotebook').click()}))
 }
 function refreshStarter(){
  const box=$('#starter');
  box.hidden=!book||!!book.cells.length;
  if(box.hidden){box.replaceChildren();return}
  const start=action('PencilLine','Write a note',()=>addCell('text','typed'),'primary');
  box.replaceChildren(el('h2','','Start this notebook'),row(start,action('CodeXml','Add code',()=>addCell('code')),action('Shapes','Draw',()=>addCell('draw'))),
    muted('Or start with a template'),designGrid(true))
 }
 function settings(page='Appearance'){
  const body=modal('Settings','settings-page'),panel=el('div','s-options');
  const persistPrefs=()=>{
   applyStyle();
   if(!S.save('prefs-4',p))toast('Preferences will last for this tab only.')
  };
  const option=(name,desc,control)=>panel.append(ui('div','s-setting',stack(el('strong','',name),muted(desc)),control));
  const sw=(name,desc,key,fn)=>option(name,desc,check(name,p[key],v=>{p[key]=v;persistPrefs();fn?.()}));
  const pick=(name,desc,key,values)=>option(name,desc,select(values,p[key],name,v=>{p[key]=typeof p[key]==='number'?Number(v):v;persistPrefs()}));
  const amount=(name,desc,key)=>{
   const [min,max]=S.ranges[key],control=input(name,p[key],'number');
   control.min=min;control.max=max;control.step=1;control.required=true;
   control.onchange=()=>{
    if(!control.checkValidity()){control.value=p[key];return}
    p[key]=Number(control.value);persistPrefs();
    if(key===clock.mode&&!clock.end&&clock.left===clock.total){clock=S.reset(clock.mode);stashClock()}
    tick()
   };option(name,desc,control)
  };
  body.append(tabs(['Appearance','Notebook','Coding','Study','Storage'],page,v=>settings(v)),panel);
  if(page==='Appearance'){
   option('Theme','Saved with the current notebook.',select([['light','Light'],['dark','Dark']],currentNotebookTheme(),'Theme',v=>{applyNotebookTheme(v);saveAppearance();themeIcon()}));
   const colors=el('div','s-swatches');
   for(const [name,color] of [['blue','#355bd4'],['teal','#007e74'],['iris','#7850c8'],['rose','#b63363']]){
    const b=button('',()=>{p.accent=name;persistPrefs();settings(page)},'',name);b.setAttribute('aria-label',name+' accent');b.style.background=color;
    b.setAttribute('aria-pressed',p.accent===name);if(p.accent===name)b.append(ico('Check',16));colors.append(b)
   }
   option('Accent colour','Used for primary actions and selection.',colors);
   pick('Page width','Set the maximum width of your notebook.','width',[['narrow','Reading'],['balanced','Balanced'],['wide','Full width']]);
   pick('Spacing','Compact fits more cells on a small screen.','spacing',[['comfortable','Comfortable'],['compact','Compact']]);
   sw('Interface motion','Disable transitions and smooth scrolling.','motion');
   sw('Study desk','Show the desk on wide screens.','automaticDesk',()=>showDesk(desktop.matches&&p.automaticDesk));
   option('Sidebar tools','Choose which study tools appear.',button('Customise',explorerSettings))
  }else if(page==='Notebook'){
   option('Open saved notebooks in','New notebooks always open for editing.',select([['revision','Revision'],['editor','Editor']],preferReader()?'revision':'editor','Open saved notebooks in',v=>localStorage.setItem('inklab-open-view',v)));
   amount('Reading scale','80–150% for text in revision view.','readerSize');
   amount('New note size','12–32 px for new typed notes.','noteSize');
   pick('Drawing paper','Default for new drawing cells.','paper',[['grid','Grid'],['dots','Dotted'],['ruled','Ruled'],['blank','Blank']]);
   sw('Show code outputs','Initial revision view when opening a notebook.','outputs');
   sw('Hide practice answers','Reveal linked answers individually in revision view.','hideAnswers');
   pick('Autosave delay','Time after the last edit. Ctrl+S saves immediately.','autosave',[[450,'0.45 seconds'],[900,'0.9 seconds'],[2000,'2 seconds'],[4000,'4 seconds']])
  }else if(page==='Coding'){
   option('Preferred language','Used for new code cells. Changing a cell language also updates this preference.',select(Object.entries(LANG),localStorage.getItem('inklab-language')||'python','Preferred language',v=>localStorage.setItem('inklab-language',v)));
   amount('Inline code size','12–20 px for the editor and reader.','codeSize');
   option('Pro editor size','Applied the next time you open Monaco.',select([12,14,15,16,18,20,24],localStorage.getItem('inklab-pro-size')||'15','Pro editor size',v=>localStorage.setItem('inklab-pro-size',v)));
   pick('Execution timeout','Default for new code cells.','timeout',[15,30,60,120,300].map(v=>[v,v+' seconds']));
   sw('Persistent Python','Keep variables between new Python cells.','kernel');
   sw('Typing suggestions','Ctrl+Space remains available in the inline editor.','suggestions');
   sw('Live diagnostics','Check Python and Java as you type.','diagnostics');
   sw('Stop on the first error','Pause Run all when a cell fails.','stopOnError');
   option('Runtime manager','Locate and test installed compilers and interpreters.',button('Open',()=>{close();$('#runtimeBtn').click()}))
  }else if(page==='Study'){
   amount('Focus length','1–180 minutes. Active sessions keep their duration.','focus');
   amount('Break length','1–60 minutes. Breaks start manually.','rest');
   amount('Daily goal','5–900 minutes of completed focus sessions.','goal');
   panel.append(muted('The timer uses a clock deadline and survives refresh. Completed focus sessions count toward the day they finish. Keep this browser open to see the end message. No background tracking.'),
    button('Open study desk',()=>{close();if(root.classList.contains('s-zen'))zen();showDesk(true)}))
  }else{
   const meta=books.find(n=>n.id===book?.id);
   panel.append(title('FolderOpen','Local workspace'),muted(explorerRoot||'Default notebooks folder'));
   if(meta)panel.append(muted('Open file · '+meta.path));
   if(book){
    const bytes=new Blob([JSON.stringify(book,null,2)]).size;
    const meter=el('progress','s-progress');meter.max=64*1024*1024;meter.value=bytes;
    panel.append(muted('Current notebook · '+(bytes/1048576).toFixed(2)+' of 64 MiB'),meter,
      row(action('Download','Editable backup',()=>download('InkLab-backup.json',JSON.stringify(book,null,2),'application/json')),action('History','Version history',()=>{close();$('#historyBtn').click()})))
   }
   panel.append(row(action('FolderOpen','Show folder',()=>$('#openFolderBtn').click()),action('Trash2','Trash',explorerTrashDialog)),
    muted('Copy the entire notebooks folder, including .inklab, to back up all notebooks and history. Back up external files separately. Browser settings and timer statistics stay on this device.'),
    message('Code runs under your own account. Only run code you trust.'))
  }
  body.append(row(button('Reset preferences',()=>{
   if(!confirm('Reset interface, study and editor preferences? Your notes, cards, tasks and focus history stay unchanged.'))return;
   Object.assign(p,S.defaults);for(const k of ['inklab-language','inklab-pro-size','inklab-open-view'])localStorage.removeItem(k);
   if(!clock.end&&clock.left===clock.total){clock=S.reset(clock.mode);stashClock()}
   persistPrefs();showDesk(desktop.matches&&p.automaticDesk);tick();settings(page)
  },'s-link'),fill(),button('Done',close,'primary')))
 }
 function graph(cell=null){
  const body=modal('Function plotter'),data=InkPlot.clean(cell?.plot)||{a:'x^2 - 3',b:'sin(x)',zoom:0};
  const owner=book,canvas=el('canvas','plot-canvas');
  canvas.width=1200;canvas.height=660;canvas.setAttribute('aria-label','Graph of the two functions');
  const a=input('First function',data.a),b=input('Second function (optional)',data.b);
  a.maxLength=b.maxLength=180;
  const error=el('div','overdue'),readout=el('output','plot-readout'),range=el('input');
  error.setAttribute('role','alert');
  range.type='range';range.min=0;range.max=1200;range.value=600;range.setAttribute('aria-label','Trace across x axis');
  const scale=el('span','s-muted');
  const box=ui('div','plot-frame',canvas,el('i','plot-marker'));
  let plotted;
  function trace(){
   if(!plotted)return;
   const x=(Number(range.value)-plotted.cx)/plotted.unit;
   readout.textContent='x = '+InkPlot.fmt(x)+'     '+plotted.functions.map((f,i)=>(i?'g':'f')+'(x) = '+InkPlot.fmt(InkPlot.sample(f,x))).join('     ');
   box.lastElementChild.style.left=(Number(range.value)/12)+'%'
  }
  function paint(){
   data.a=a.value.trim();data.b=b.value.trim();
   try{
    plotted=InkPlot.draw(canvas,data);error.textContent='';box.hidden=false;
    range.disabled=false;scale.textContent='1 square = '+InkPlot.fmt(plotted.step);trace()
   }catch(e){error.textContent=e.message;plotted=null;range.disabled=true;box.hidden=true;readout.textContent='';scale.textContent=''}
   insert.disabled=!plotted||!owner;csv.disabled=!plotted
  }
  const zoom=v=>{data.zoom=Math.max(-6,Math.min(6,v));paint()};
  const csv=action('Download','CSV',()=>{
   if(!plotted)return;
   const rows=[plotted.functions.length===2?'x,f(x),g(x)':'x,f(x)'];
   for(let i=0;i<=1200;i+=6){
    const x=(i-plotted.cx)/plotted.unit;
    rows.push([x,...plotted.functions.map(f=>InkPlot.sample(f,x))].join(','))
   }
   download('InkLab-graph.csv',rows.join('\n'),'text/csv')
  });
  const insert=action('Plus',cell?'Update graph':'Insert graph',()=>{
   if(!plotted||!owner||book!==owner||running.size){error.textContent='Open a notebook and finish any running cells first.';return}
   const saved={src:canvas.toDataURL('image/png'),caption:'f(x) = '+data.a+(data.b?'   ·   g(x) = '+data.b:'')+'   ·   1 square = '+InkPlot.fmt(plotted.step),plot:{...data}};
   try{screenshotFits(saved.src)}catch(e){error.textContent=e.message;return}
   let target=cell;
   if(cell){if(!book.cells.includes(cell))return;Object.assign(cell,saved,{appearance:{}})}
   else{target={id:uid(),type:'image',...saved};book.cells.push(target)}
   close();mark();renderCells();updateMeta();showCell(target.id)
  },'primary');
  a.oninput=b.oninput=paint;range.oninput=trace;
  canvas.onpointermove=canvas.onpointerdown=e=>{
   const rect=canvas.getBoundingClientRect();
   range.value=Math.round((e.clientX-rect.left)/rect.width*canvas.width);trace()
  };
  body.append(ui('div','s-cols',group('f(x) · Blue',a),group('g(x) · Red',b)),muted('Use x, pi, e, +, −, *, /, ^, brackets, sin, cos, tan, ln, log, sqrt or abs. Angles are in radians.'),
   error,box,range,readout,row(button('−',()=>zoom(data.zoom-1),'','Zoom out'),button('+',()=>zoom(data.zoom+1),'','Zoom in'),button('Reset zoom',()=>zoom(0)),scale,fill(),csv,insert),
   muted('Move across the graph to read values. The curve is sampled, so very sharp changes or gaps may be missed.'+(book?'':' Open a notebook to insert the graph.')));
  paint()
 }
 function decorate(c,cell,reading){
  const head=cell.querySelector('.cell-head');if(!head)return;
  cell.dataset.kind=c.type;
  const kind=head.querySelector('.reader-kind,.cell-kind');
  const glyph=({text:'AlignLeft',code:'CodeXml',problem:'SquareCheckBig',image:'Image',visual:'GitBranch',math:'Sigma',draw:'Shapes',chart:'ChartColumn'})[c.type]||'FileText';
  kind?.prepend(ico(glyph,15));
  const note=cell.querySelector('.reader-note');
  if(note){note.dataset.baseSize=noteSize(c);note.style.fontSize=(noteSize(c)*p.readerSize/100)+'px'}
  for(const b of head.querySelectorAll('button')){
   const name=({'Move up':'ArrowUp','Move down':'ArrowDown','Duplicate cell':'Copy','Delete cell':'Trash2','Copy direct link to this cell':'ArrowUpRight','Cell links, name and bookmark':'Link2','Copy':'Copy'})[b.title];
   if(name)label(b,name,'',b.getAttribute('aria-label')||b.title,15);
   if(b.dataset.run)label(b,'Play','Run','Run cell  ·  Ctrl+Enter',14)
  }
  if(c.type==='image'&&InkPlot.clean(c.plot))head.querySelector('.spacer')?.after(action('SquareFunction','Edit graph',()=>graph(c),'ghost edit-plot'));
  const linked=action('Layers','',()=>editCard(null,c),'ghost to-card','Create flashcard from cell');
  const bookmark=action('Bookmark','',()=>{c.starred=!c.starred;mark();setStar();refreshOutline()},'ghost s-bookmark','Bookmark cell');
  const setStar=()=>{
   bookmark.setAttribute('aria-pressed',!!c.starred);bookmark.title=c.starred?'Remove bookmark':'Bookmark cell';
   head.querySelector('.cell-star')?.remove()
  };setStar();
  head.querySelector('.cell-copy-link')?.before(linked,bookmark);
  if(c.type==='code'&&!reading){
   const tools=cell.querySelector('.lab-codebar'),quick=cell.querySelector('.code-quick-tools');
   if(tools&&quick){
    for(const b of quick.querySelectorAll('button'))label(b,b.title.startsWith('Find')?'Search':'Download','',b.title,15);
    tools.append(...quick.children);quick.remove()
   }
   const codeOptions=[];
   for(const ch of [...head.children]){
    if(ch.tagName==='LABEL'||['Complexity','Example','Reset kernel'].includes(ch.title))codeOptions.push(ch)
   }
   const settings=cell.querySelector('.execution-settings');
   if(settings&&codeOptions.length){
    const group=row(...codeOptions);group.classList.add('s-code-options');
    settings.querySelector('summary').after(group)
   }
  }
 }
 const priorDecoration=decorateNotebookCell;
 decorateNotebookCell=function(c,cell,reading=false){
  priorDecoration(c,cell,reading);decorate(c,cell,reading)
 };
 // Preserve editors and their undo histories when inserting into a long notebook.
 window.insertEditorNode=function insertEditorNode(c){
  const wrap=$('#cells'),i=book.cells.indexOf(c);
  if(readerMode||wrap.querySelector('.reader-cell,.reader-editing')||i<0)return false;
  const expected=book.cells.length-1;
  if(wrap.childElementCount!==Math.max(0,expected*2-1))return false;
  const prev=book.cells[i-1],next=book.cells[i+1];
  const before=prev&&document.getElementById('cell-'+prev.id);
  const after=next&&document.getElementById('cell-'+next.id);
  if((prev&&!before)||(next&&!after))return false;
  const node=buildEditorCell(c,i);
  if(before&&after){
   const gap=wrap.children[i*2-1];if(!gap?.classList.contains('cell-gap'))return false;
   gap.remove()
  }
  if(before)wrap.insertBefore(insertionGap(prev,c),after||null);
  wrap.insertBefore(node,after||null);
  if(after)wrap.insertBefore(insertionGap(c,next),after);
  if(before&&!after)before.querySelector('.move-down').disabled=false;
  for(let j=i+1;j<book.cells.length;j++){
   const other=book.cells[j],view=wrap.children[j*2],label=view.querySelector('.cell-kind');
   if(label)label.lastChild.textContent=String(j+1).padStart(2,'0')+'  /  '+(other.type==='draw'?'DRAWING':other.type.toUpperCase());
   if(j===1)view.querySelector('.move-up').disabled=false
  }
  refreshPracticeDock();refreshStarter();refreshDesk();return true
 };
 const beforeRender=renderCells;
 renderCells=function(){
  beforeRender();refreshStarter();refreshDesk()
 };
 const beforeBook=renderBook;
 renderBook=function(){
  beforeBook();themeIcon();tick();
  if(!book)refreshDesk();
  $('#crumbTitle').textContent=book?.title||'Notebooks';
  for(const n of [navBtn,$('#duplicateBtn'),$('#historyBtn')])n.disabled=!book
 };
 const beforeOpen=openBook;
 openBook=async function(key){
  await beforeOpen(key);
  if(book?.id===key){$('.shell').classList.remove('mobile-open');if(!desktop.matches)showDesk(false)}
 };
 for(const key of ['closeAdvanced','closeAI','closeRuntime'])$('#'+key).setAttribute('aria-label','Close dialog');
 const beforeMeta=updateMeta;
 updateMeta=function(){beforeMeta();if(book){$('#cellCount').textContent=book.cells.length+' cell'+(book.cells.length===1?'':'s');if(!clock.end)document.title=book.title+' · InkLab'}};
 const runButton=$('#runAll');
 let stopBatch=false;
 const cancelBatch=id(action('X','Stop after cell',()=>{stopBatch=true;cancelBatch.disabled=true},'danger','Finish the current cell and cancel the remaining queue'),'cancelBatch');
 cancelBatch.hidden=true;runButton.after(cancelBatch);
 runButton.onclick=async()=>{
  if(!book||runAllActive||running.size)return toast('Finish running code first.');
  const owner=book,list=book.cells.filter(c=>c.type==='code'&&!(revisionMode&&readerHideAnswers&&c.problemId&&!revealed.has(c.id)));
  if(!list.length)return toast('No visible code to run.');
  runAllActive=true;stopBatch=false;cancelBatch.hidden=false;cancelBatch.disabled=false;runButton.disabled=true;
  let completed=0,failed=0;
  try{
   for(const c of list){
    if(book!==owner||stopBatch)break;
    if(!owner.cells.includes(c))continue;
    label(runButton,'Play',(completed+1)+' / '+list.length,'Running code');
    await runCell(c);completed++;
    if(c.output?.status!=='ok'){
     failed++;
     if(p.stopOnError||c.output?.status==='stopped'){showCell(c.id);break}
    }
   }
  }finally{
   runAllActive=false;cancelBatch.hidden=true;runButton.disabled=!book;label(runButton,'Play','Run all','Run all code cells');
   toast('Ran '+completed+' of '+list.length+' cells'+(failed?' · '+failed+' unsuccessful':''))
  }
 };
 commandPalette=function(){
  const panel=modal('Commands'),q=input('Search tools, notebooks and cells'),list=el('div','s-list');
  const commands=[
   ...searchTools.map(([name,key])=>[name,'Command',()=>$('#'+key)?.click()]),
   ...books.map(n=>[n.title,'NotebookText',()=>openBook(n.id)]),
   ...(book?.cells||[]).map((c,i)=>[String(i+1)+'. '+cellSearchLabel(c,i),'Rows3',()=>followCellLink({book:book.id,cell:c.id})]),
   ...$$('.insert-toolbar [data-add]').map(b=>['Insert '+b.textContent,'Plus',()=>b.click()])
  ];
  function paint(){
   list.replaceChildren();
   const needle=q.value.trim().toLowerCase();
   for(const [text,icon,fn] of commands.filter(([name])=>name.toLowerCase().includes(needle)).slice(0,80)){
    list.append(action(icon,text,()=>{close();fn()},'palette-item'))
   }
   if(!list.childElementCount)list.append(muted('No matches. Try a shorter search.'))
  }
  panel.append(q,list);q.oninput=paint;
  panel.onkeydown=e=>{
   if(e.key==='Enter'&&e.target===q){e.preventDefault();list.querySelector('button')?.click()}
   if(['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();const nodes=[q,...list.querySelectorAll('button')];
    const i=nodes.indexOf(document.activeElement);
    nodes[(i+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length].focus()
   }
  };
  paint();q.focus()
 };
 setupNav();initDesk();applyStyle();
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.isComposing||e.defaultPrevented)return;
  if(e.key==='Escape'){
   if(!$('#exportMenu').hidden||!$('#saveAsMenu').hidden){$('#exportMenu').hidden=$('#saveAsMenu').hidden=true;return}
   if(root.classList.contains('s-zen'))zen();
   else if(pinnedProblem)closePracticeDock();
   else closeSide()
  }
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='z'){e.preventDefault();zen()}
  if((e.ctrlKey||e.metaKey)&&e.key===','){e.preventDefault();settings()}
 });
 document.addEventListener('click',e=>{
  if(e.target.closest('dialog'))return;
  if(!desktop.matches&&!e.composedPath().includes(desk)&&!e.target.closest('#studyDesk,#deskToggle,#clockBtn,#zenExit,#commandBtn,.palette-item')&&!desk.hidden)showDesk(false);
  if(!e.target.closest('#sidebar,#sidebarToggle')||e.target.closest('#sidebar .nav-item,#sidebar .side-action,#sidebar .quick-tools button'))$('.shell').classList.remove('mobile-open')
 });
 $('#sidebarToggle').addEventListener('click',()=>{if(!desktop.matches)showDesk(false)});
 window.addEventListener('focus',()=>{tick();refreshDesk()});
})();
