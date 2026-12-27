'use strict';
// Real filesystem explorer, with linked notebooks and recoverable trash.
let explorerFolders=[], explorerTrash=[], explorerRoot='', explorerSelected='', explorerLoaded=false, explorerLoading=false, explorerBusy=false;
let explorerCollapsed=new Set();
try{const state=JSON.parse(localStorage.getItem('inklab-explorer-collapsed')||'[]');if(Array.isArray(state))explorerCollapsed=new Set(state.filter(x=>typeof x==='string'))}catch(_){}
function explorerPath(value){return typeof value==='string'?value.replaceAll('\\','/').split('/').map(x=>x.trim()).filter(Boolean).join('/'):''}
function explorerParent(path){return path.split('/').slice(0,-1).join('/')}
function explorerLeaf(path){return path.split('/').at(-1)}
function explorerAncestors(path){const parts=path.split('/').filter(Boolean);return parts.map((_,i)=>parts.slice(0,i+1).join('/'))}
function explorerSaveState(){try{localStorage.setItem('inklab-explorer-collapsed',JSON.stringify([...explorerCollapsed]))}catch(_){}}
function explorerExpand(path){for(const p of explorerAncestors(path))explorerCollapsed.delete(p);explorerSaveState()}
function explorerAllPaths(){return [...new Set([...explorerFolders,...books.flatMap(b=>explorerAncestors(explorerPath(b.folder)))])].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}))}
async function explorerLoad(){
 if(explorerLoading||explorerLoaded)return;
 explorerLoading=true;
 try{const r=await api('/api/explorer',{action:'list'});explorerFolders=r.folders||[];explorerTrash=r.trash||explorerTrash;explorerRoot=r.root||explorerRoot;explorerLoaded=true;if(!$('#search').value.trim())renderNotebookTree()}
 catch(e){toast('Folder index unavailable: '+e.message)}
 finally{explorerLoading=false}
}
function explorerIcon(kind){const span=el('span','explorer-icon '+kind);span.setAttribute('aria-hidden','true');return span}
function explorerTool(symbol,label,fn){const b=button(symbol,fn,'explorer-tool',label);b.setAttribute('aria-label',label);return b}
function explorerMenuButton(label,fn){const b=explorerTool('⋯',label,fn);b.classList.add('explorer-more');return b}
function explorerNodeKey(btn){return btn.dataset.folder!==undefined?'d:'+btn.dataset.folder:'n:'+btn.dataset.notebook}
function explorerFocus(key){const btn=$$('#notebookList .explorer-node').find(b=>explorerNodeKey(b)===key);btn?.focus({preventScroll:true})}
function renderNotebookTree(){
 const nav=$('#notebookList'),previous=document.activeElement;
 const focused=previous?.classList.contains('explorer-node')?explorerNodeKey(previous):null;
 const scroll=nav.scrollTop;
 $('#bookCount').textContent=books.length;
 nav.replaceChildren();nav.setAttribute('aria-label','Notebook folders and files');
 const root={path:'',dirs:new Map(),files:[]};
 function ensure(path){let node=root,p='';for(const part of path.split('/').filter(Boolean)){p+=(p?'/':'')+part;if(!node.dirs.has(part))node.dirs.set(part,{path:p,dirs:new Map(),files:[]});node=node.dirs.get(part)}return node}
 for(const p of explorerFolders)ensure(explorerPath(p));
 for(const b of books)if(!b.external)ensure(explorerPath(b.folder)).files.push(b);
 const tree=el('div','explorer-tree');
 const compare=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
 function renderChildren(node,level,container){
  for(const [name,dir] of [...node.dirs].sort((a,b)=>compare(a[0],b[0]))){
   const open=!explorerCollapsed.has(dir.path),group=el('div','explorer-group'),row=el('div','explorer-row explorer-folder-row');
   row.style.setProperty('--depth',level);if(explorerSelected===dir.path)row.classList.add('folder-selected');
   const toggle=button('',()=>{explorerSelected=dir.path;explorerLocation();if(open)explorerCollapsed.add(dir.path);else explorerCollapsed.delete(dir.path);explorerSaveState();renderNotebookTree();explorerFocus('d:'+dir.path)},'explorer-node explorer-folder',dir.path);
   toggle.dataset.folder=dir.path;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label','Folder '+dir.path);
   toggle.append(explorerIcon(open?'chevron expanded':'chevron'),explorerIcon(open?'folder open':'folder'),el('span','explorer-name',name));
   const menu=()=>explorerFolderMenu(dir.path);
   row.append(toggle,explorerMenuButton('Actions for folder '+dir.path,menu));explorerDropTarget(row,dir.path);row.oncontextmenu=e=>{e.preventDefault();menu()};
   group.append(row);
   if(open){const children=el('div','explorer-children');children.style.setProperty('--guide',level);
    renderChildren(dir,level+1,children);
    if(!dir.dirs.size&&!dir.files.length){const empty=el('div','explorer-empty','Empty folder');empty.style.setProperty('--depth',level+1);children.append(empty)}
    group.append(children);
   }
   container.append(group);
  }
  for(const item of [...node.files].sort((a,b)=>compare(a.title,b.title)||compare(a.id,b.id))){
   const selected=book?.id===item.id,row=el('div','explorer-row explorer-file-row'+(selected?' selected':''));
   row.style.setProperty('--depth',level);
   const link=button('',async()=>{if(!item.external)explorerSelected=explorerPath(item.folder);await openBook(item.id);explorerLocation()},'explorer-node explorer-file',item.path||item.title);
   link.dataset.notebook=item.id;if(!item.external){link.draggable=true;link.ondragstart=e=>{e.dataTransfer.setData('application/x-inklab-notebook',item.id);e.dataTransfer.effectAllowed='move'}}link.setAttribute('aria-label','Notebook '+(item.title||'Untitled notebook'));if(selected)link.setAttribute('aria-current','page');
   link.append(explorerIcon('chevron-spacer'),explorerIcon('document'),el('span','explorer-name',item.title||item.filename||'Untitled notebook'));
   const menu=()=>explorerNotebookMenu(item.id);
   row.append(link,explorerMenuButton('Actions for notebook '+item.title,menu));row.oncontextmenu=e=>{e.preventDefault();menu()};container.append(row);
  }
 }
 renderChildren(root,0,tree);
 const ext=books.filter(b=>b.external);if(ext.length){const group=el('div','explorer-external');group.append(el('div','folder-label','OPENED FROM OTHER LOCATIONS'));renderChildren({path:'',dirs:new Map(),files:ext},0,group);tree.append(group)}
 if(!root.dirs.size&&!root.files.length&&!ext.length)tree.append(el('p','explorer-empty-root','No notebooks yet. Create a folder or notebook.'));
 nav.append(tree);nav.scrollTop=scroll;if(focused)explorerFocus(focused);
 explorerLocation();if(!explorerLoaded)explorerLoad();
}
async function explorerMutation(data){
 if(explorerBusy)throw Error('Another folder operation is in progress.');
 if(running.size)throw Error('Finish or stop running cells first.');
 explorerBusy=true;$('#closeAdvanced').disabled=true;
 try{
  await persist();if(dirty)throw Error('Please save your current notebook first.');
  const r=await api('/api/explorer',data);explorerFolders=r.folders||[];explorerTrash=r.trash||explorerTrash;explorerRoot=r.root||explorerRoot;explorerLoaded=true;
  if(book&&(r.deleted?.ids?.includes(book.id)||(data.action==='forget'&&data.id===book.id))){book=null;dirty=false;revision++;renderBook();localStorage.removeItem('inklab-last')}
  if(book){
   if(r.notebook?.id===book.id){book.folder=r.notebook.folder;book.title=r.notebook.title;book.updated=r.notebook.updated;$('#titleInput').value=book.title;updateMeta()}
   else if(data.action==='rename'){const p=explorerPath(book.folder);if(p===data.path||p.startsWith(data.path+'/')){book.folder=data.target+p.slice(data.path.length)}}
  }
  if(data.action==='rename'){const old=[...explorerCollapsed];for(const p of old)if(p===data.path||p.startsWith(data.path+'/')){explorerCollapsed.delete(p);explorerCollapsed.add(data.target+p.slice(data.path.length))}}
  if(data.action==='remove'){explorerCollapsed.delete(data.path);if(explorerSelected===data.path||explorerSelected.startsWith(data.path+'/'))explorerSelected=explorerParent(data.path)}
  if(data.action==='create'){explorerSelected=data.path;explorerExpand(data.path)}
  if(data.action==='move_notebook'){explorerSelected=data.target;explorerExpand(data.target)}
  if(data.action==='rename'){if(explorerSelected===data.path||explorerSelected.startsWith(data.path+'/'))explorerSelected=data.target+explorerSelected.slice(data.path.length);explorerExpand(data.target)}
  explorerSaveState();await refreshList();if(!book&&books.length)await openBook(books[0].id);return r;
 }catch(e){
  // In case a disk write was interrupted, refresh the actual persisted state.
  try{const r=await api('/api/explorer',{action:'list'});explorerFolders=r.folders||[];await refreshList();if(book&&!dirty){
    const target=book;
    const saved=await api('/api/notebooks/'+book.id);
    if(book===target&&!dirty&&book.updated!==saved.updated){book=saved;revision++;renderBook()}
   }}catch(_){}
  throw e;
 }finally{explorerBusy=false;$('#closeAdvanced').disabled=false}
}
function explorerForm(title,description,placeholder,value,label,submit){
 const body=popup(title);body.append(el('p','adv-caption',description));
 const form=el('form','explorer-form'),input=field(placeholder,value),error=el('div','explorer-error'),save=button(label,null,'primary');
 input.required=true;input.maxLength=180;save.type='submit';form.append(input,error,save);
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{await submit(input.value.trim());$('#advancedDialog').close()}catch(err){error.textContent=err.message}finally{save.disabled=false}};
 body.append(form);input.focus();input.select();
}
function explorerValidName(name){if(!name||name.length>80||/[\\/<>:"|?*\x00-\x1f]/.test(name)||name==='.'||name==='..')throw Error('Enter a single folder name (up to 80 characters; no slashes or special path characters).');return name}
function explorerCreate(parent=''){
 explorerForm(parent?'New subfolder':'New folder',parent?'Inside '+parent:'Create a folder at the workspace root.','Folder name','','Create folder',async name=>{
  const path=(parent?parent+'/':'')+explorerValidName(name);
  if(explorerAllPaths().includes(path))throw Error('A folder with that name already exists.');
  await explorerMutation({action:'create',path});toast('Folder created');
 })
}
function explorerRenameFolder(path){
 explorerForm('Rename folder','All notebooks and subfolders keep their contents.','Folder name',explorerLeaf(path),'Rename folder',async name=>{
  const parent=explorerParent(path),target=(parent?parent+'/':'')+explorerValidName(name);
  if(target!==path)await explorerMutation({action:'rename',path,target});toast('Folder renamed');
 })
}
function explorerRenameNotebook(id){
 const item=books.find(b=>b.id===id);if(!item)return;
 explorerForm('Rename notebook',item.external?'Change the notebook title; the original external filename stays unchanged.':'Change the notebook title and its saved filename.','Notebook title',book?.id===id?book.title:item.title,'Rename notebook',async title=>{
  if(!title)throw Error('Enter a notebook title.');await explorerMutation({action:'rename_notebook',id,title});toast('Notebook renamed');
 })
}
function explorerMoveNotebook(id){
 const item=books.find(b=>b.id===id)|| (book?.id===id?book:null);if(!item)return;
 const body=popup('Move notebook');body.append(el('p','adv-caption',item.title+' · Select a destination folder.'));
 const form=el('form','explorer-form'),select=el('select','adv-field');select.setAttribute('aria-label','Destination folder');
 const option=(path,label)=>{const o=el('option','',label);o.value=path;select.append(o)};
 option('','Workspace root');for(const path of explorerAllPaths())option(path,path);
 select.value=explorerPath(item.folder);const error=el('div','explorer-error'),save=button('Move notebook',null,'primary');save.type='submit';
 form.append(select,error,save);body.append(form,button('Create a new folder first',()=>explorerCreate()));
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{await explorerMutation({action:'move_notebook',id,target:select.value});$('#advancedDialog').close();toast('Notebook moved')}catch(err){error.textContent=err.message}finally{save.disabled=false}};
 select.focus();
}
async function explorerNewBook(path){
 $('#advancedDialog').close();$('#search').value='';explorerSelected=path;explorerExpand(path);await newBook({folder:path});explorerLocation();
}
async function explorerDelete(data,label){
 if(!confirm('Move '+label+' to InkLab Trash? You can restore it later.'))return;
 try{await explorerMutation(data);$('#advancedDialog').close();toast('Moved to Trash — use Trash to undo')}catch(e){toast(e.message)}
}
async function explorerReveal(data){try{await api('/api/explorer',{action:'reveal',...data});toast('Opened file location')}catch(e){toast(e.message)}}
function explorerFolderMenu(path){
 explorerSelected=path;explorerLocation();
 const body=popup(explorerLeaf(path));body.append(el('p','adv-caption explorer-path',path),el('div','explorer-menu'));
 const menu=body.lastElementChild;
 menu.append(button('＋ New notebook here',()=>explorerNewBook(path),'primary'),button('＋ New subfolder',()=>explorerCreate(path)),button('Rename folder',()=>explorerRenameFolder(path)),button('Show in File Explorer',()=>explorerReveal({path})),button('Delete folder (recoverable)',()=>explorerDelete({action:'remove',path},'this folder and its notebooks'),'danger'));
}
function explorerNotebookMenu(id){
 const item=books.find(b=>b.id===id);if(!item)return;
 const body=popup(item.title);body.append(el('p','adv-caption explorer-path',item.path||'Workspace root'));
 const menu=el('div','explorer-menu');menu.append(button('Open notebook',async()=>{$('#advancedDialog').close();await openBook(id)},'primary'),button(item.external?'Rename title':'Rename notebook',()=>explorerRenameNotebook(id)));
 if(!item.external)menu.append(button('Move to folder',()=>explorerMoveNotebook(id)));
 menu.append(button('Show in File Explorer',()=>explorerReveal({id})));if(item.external)menu.append(button('Close external notebook (keep file)',async()=>{try{await explorerMutation({action:'forget',id});$('#advancedDialog').close();toast('External file kept on disk')}catch(e){toast(e.message)}}));menu.append(button('Delete notebook (recoverable)',()=>explorerDelete({action:'delete_notebook',id},item.filename||item.title),'danger'));body.append(menu);
}
async function explorerPicker(action){
 if(explorerBusy||running.size){toast('Finish the current operation first.');return}
 const owner=book?.id;await persist();if(dirty)return;
 explorerBusy=true;const body=popup(action==='save_as'?'Save As':'Open notebook');body.append(el('p','adv-caption','Select an editable JSON file in the native file dialog. If needed, check behind your browser.'));
 const close=$('#closeAdvanced');close.disabled=true;
 try{
  const r=await api('/api/explorer',{action,id:owner});
  if(!r.cancelled&&r.notebook){await refreshList();$('#search').value='';const b=books.find(x=>x.id===r.notebook.id);explorerSelected=b?.folder||'';explorerExpand(explorerSelected);await openBook(r.notebook.id);renderList();toast(action==='save_as'?'Saved new editable copy':'Opened original file')}
  $('#advancedDialog').close();
 }catch(e){body.replaceChildren(el('p','explorer-error',e.message),el('p','adv-caption','You can use Import notebook to create an independent copy instead.'))}
 finally{close.disabled=false;explorerBusy=false}
}
function explorerTrashDialog(){
 const body=popup('Notebook Trash');
 const intro=el('p','adv-caption','Restore a notebook or folder, or permanently delete its trashed copy. Permanent deletion cannot be undone.');
 const bar=el('div','trash-command'),count=el('span','adv-caption'),list=el('div','trash-list');body.append(intro,bar,list);
 async function operation(action,item){
  if(explorerBusy)return;
  if(action==='purge'&&!confirm('Permanently delete "'+item.name+'"? The copy in InkLab Trash will be removed from disk. This cannot be undone.'))return;
  try{await explorerMutation({action,token:item.token,...(action==='purge'?{confirmed:true}:{})});toast(action==='purge'?'Permanently deleted '+item.name:'Restored '+item.name);await refresh()}catch(e){toast(e.message);await refresh()}
 }
 async function refresh(){try{
  const r=await api('/api/explorer',{action:'list'});explorerTrash=r.trash||[];list.replaceChildren();bar.replaceChildren(count);count.textContent=explorerTrash.length+' '+(explorerTrash.length===1?'item':'items');
  if(!explorerTrash.length){list.append(el('div','trash-empty','Trash is empty.'));return}
  const last=explorerTrash.at(-1);bar.append(button('Undo last deletion',()=>operation('restore',last),'','Restore most recently deleted item'));
  for(const item of [...explorerTrash].reverse()){
   const row=el('div','trash-item'),info=el('div','trash-item-info'),label=el('div','trash-item-label');
   label.append(el('span','trash-item-icon',item.kind==='folder'?'▱':'▤'),el('strong','',item.name));const path=el('div','trash-item-path',item.original);path.title=item.original;info.append(label,path);
   const actions=el('div','trash-item-actions');actions.append(button('Restore',()=>operation('restore',item),'','Restore '+item.name),button('Delete',()=>operation('purge',item),'danger trash-delete','Permanently delete '+item.name));row.append(info,actions);list.append(row);
  }
 }catch(e){list.textContent=e.message}}
 refresh();
}
const priorExplorerOpenBook=openBook;
openBook=async function(id){await priorExplorerOpenBook(id);if(book?.id===id){const b=books.find(x=>x.id===id);if(b&&!b.external){explorerSelected=explorerPath(b.folder)}explorerLocation();if(!$('#search').value.trim())renderNotebookTree()}};
async function explorerRefresh(){try{explorerLoaded=false;await explorerLoad();await refreshList();toast('File tree refreshed')}catch(e){toast(e.message)}}
const explorerActions=$('#explorerActions');
explorerActions.append(explorerTool('＋','New folder',()=>explorerCreate(explorerSelected)),explorerTool('▤','New notebook in selected folder',()=>explorerNewBook(explorerSelected)),explorerTool('⊟','Collapse all folders',()=>{explorerCollapsed=new Set(explorerAllPaths());explorerSaveState();$('#search').value='';renderList()}),explorerTool('⊞','Expand all folders',()=>{explorerCollapsed.clear();explorerSaveState();$('#search').value='';renderList()}));
const explorerQuick=$('#explorerQuick');
explorerQuick.append(button('Open…',()=>explorerPicker('open_external')),button('Trash / Undo',explorerTrashDialog),button('↻',explorerRefresh,'','Refresh files'),button('⚙',explorerSettings,'','Sidebar settings'));
function explorerDropTarget(target,path){target.ondragover=e=>{if([...e.dataTransfer.types].includes('application/x-inklab-notebook')){e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('explorer-drop')}};target.ondragleave=()=>target.classList.remove('explorer-drop');target.ondrop=async e=>{target.classList.remove('explorer-drop');const id=e.dataTransfer.getData('application/x-inklab-notebook'),item=books.find(b=>b.id===id&&!b.external);if(!item)return;e.preventDefault();e.stopPropagation();if(explorerPath(item.folder)===path)return;try{await explorerMutation({action:'move_notebook',id,target:path});toast('Notebook moved')}catch(err){toast(err.message)}}}
function explorerLocation(){
 const p=$('#explorerLocation');if(p){p.textContent=explorerSelected?explorerSelected:'Workspace root';p.title=explorerSelected||explorerRoot;explorerDropTarget(p,explorerSelected);p.onclick=()=>{explorerSelected='';$('#search').value='';renderNotebookTree()}}
 const b=$('#newNotebook');if(b)b.title='Create notebook in '+(explorerSelected||'workspace root');
 const item=books.find(b=>b.id===book?.id),path=$('#fileLocation');
 if(path){path.textContent=item?(item.external?'External file':(item.folder||'My notebooks'))+'  /  '+item.filename:'';path.title=item?.path||'';path.hidden=!item;path.onclick=()=>item&&explorerReveal({id:item.id})}
}
$('#newNotebook').onclick=()=>explorerNewBook(explorerSelected);$('#emptyNew').onclick=()=>explorerNewBook(explorerSelected);
$('#deleteBtn').onclick=()=>book&&explorerDelete({action:'delete_notebook',id:book.id},book.title);
$('#folderBtn').onclick=()=>{const b=books.find(x=>x.id===book?.id);if(b?.external)toast('External notebook — use Save As to choose a new location.');else if(book)explorerMoveNotebook(book.id)};
$('#saveAsJson').onclick=()=>{$('#saveAsMenu').hidden=true;explorerPicker('save_as')};
$('#openFolderBtn').onclick=()=>{api('/api/explorer',{action:'reveal_root'}).catch(e=>toast(e.message))};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!document.querySelector('dialog[open]')&&e.key.toLowerCase()==='o'){e.preventDefault();explorerPicker('open_external')}},true);
function explorerSettings(){
 const body=popup('Sidebar settings');body.append(el('p','adv-caption','Choose which tools are visible. Hidden tools can be restored here at any time.'));
 const list=el('div','explorer-settings-list');body.append(list);
 for(const b of $$('#studyNav button,#explorerTools button,#workspaceTools button')){const l=el('label','explorer-setting'),check=el('input');check.type='checkbox';check.checked=!explorerHidden.has(b.id);check.onchange=()=>{if(check.checked)explorerHidden.delete(b.id);else explorerHidden.add(b.id);explorerApplySettings()};l.append(check,el('span','',b.title||b.textContent.trim()));list.append(l)}
 body.append(button('Restore all tools',()=>{explorerHidden.clear();explorerApplySettings();explorerSettings()},'primary'));
}
let explorerHidden=new Set();try{explorerHidden=new Set(JSON.parse(localStorage.getItem('inklab-hidden-tools')||'[]'))}catch(_){}
function explorerApplySettings(){for(const b of $$('#studyNav button,#explorerTools button,#workspaceTools button'))b.hidden=explorerHidden.has(b.id);localStorage.setItem('inklab-hidden-tools',JSON.stringify([...explorerHidden]))}
explorerApplySettings();
$('#notebookList').addEventListener('keydown',e=>{
 const target=e.target;if(!target.classList.contains('explorer-node'))return;
 const nodes=$$('#notebookList .explorer-node'),i=nodes.indexOf(target),folder=target.dataset.folder,notebook=target.dataset.notebook;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();nodes[i+(e.key==='ArrowDown'?1:-1)]?.focus()}
 else if(e.key==='ArrowRight'&&folder!==undefined){e.preventDefault();if(explorerCollapsed.has(folder))target.click();else if(nodes[i+1]){const next=nodes[i+1];if(next.closest('.explorer-group')===target.closest('.explorer-group')||next.dataset.folder?.startsWith(folder+'/'))next.focus()}}
 else if(e.key==='ArrowLeft'){e.preventDefault();if(folder!==undefined&&!explorerCollapsed.has(folder))target.click();else{const parent=folder!==undefined?explorerParent(folder):explorerPath(books.find(b=>b.id===notebook)?.folder);if(parent)explorerFocus('d:'+parent)}}
 else if(e.key==='Delete'){e.preventDefault();folder!==undefined?explorerDelete({action:'remove',path:folder},'this folder and its notebooks'):explorerDelete({action:'delete_notebook',id:notebook},'this notebook')}
 else if(e.key==='F2'){e.preventDefault();folder!==undefined?explorerRenameFolder(folder):explorerRenameNotebook(notebook)}
 else if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();folder!==undefined?explorerFolderMenu(folder):explorerNotebookMenu(notebook)}
});

const explorerToolsToggle=$('#explorerToolsToggle');
function explorerShowTools(open){$('#explorerTools').hidden=!open;explorerToolsToggle.setAttribute('aria-expanded',String(open));explorerToolsToggle.lastElementChild.textContent=open?'⌄':'›';try{localStorage.setItem('inklab-explorer-tools',open?'open':'closed')}catch(_){}}
explorerShowTools(localStorage.getItem('inklab-explorer-tools')!=='closed');
explorerToolsToggle.onclick=()=>explorerShowTools(explorerToolsToggle.getAttribute('aria-expanded')!=='true');

const workspaceToolsToggle=$('#workspaceToolsToggle');
function explorerShowWorkspace(open){$('#workspaceTools').hidden=!open;workspaceToolsToggle.setAttribute('aria-expanded',String(open));workspaceToolsToggle.lastElementChild.textContent=open?'⌄':'›';try{localStorage.setItem('inklab-workspace-tools',open?'open':'closed')}catch(_){}}
explorerShowWorkspace(localStorage.getItem('inklab-workspace-tools')!=='closed');
workspaceToolsToggle.onclick=()=>explorerShowWorkspace(workspaceToolsToggle.getAttribute('aria-expanded')!=='true');
$('#advancedDialog').addEventListener('cancel',e=>{if(explorerBusy)e.preventDefault()});
