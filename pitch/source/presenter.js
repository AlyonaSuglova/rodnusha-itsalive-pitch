// Панель показа. Подключается до player.js, пока разметка ещё нетронута
(function(){
if(location.search.includes('proof')||new URLSearchParams(location.search).has('show'))return;
const root=document.documentElement;
const theme=document.body.classList.contains('dark')?'dark':'light';
const file=theme==='dark'?'dark.html':'light.html';
let sections=[...document.querySelectorAll('main>section')];
// Подпись порядка файла: после сохранения нового порядка правки и порядок начинаются заново
const shot=s=>s.dataset.thumb||s.dataset.n;
const sig=sections.map(shot).join('.');
const store='rodEdits:'+sig+':'+theme, orderKey='rodOrder:'+sig;

// 1. Помечаем текст, который можно править
const pick='.txt,.lock,.story h2,.story p,.byline>span,.byline>b,.worksTitle>strong,.worksTitle>span,.boardTitle,.boardCopy,.epWatch>b';
let id=0;
for(const el of document.querySelectorAll('main '+pick.split(',').join(',main ')))
  if(!el.hasAttribute('data-late')&&!el.parentElement.closest('[data-ed]'))el.dataset.ed=String(id++);
// Добавлено позже: номера идут после старых, чтобы сохранённые правки не съехали
const pick2='.feedTitle,.feedText,.partners .more,.giantNum,[data-late]';
for(const el of document.querySelectorAll('main '+pick2.split(',').join(',main ')))
  if(!el.dataset.ed&&!el.parentElement.closest('[data-ed]'))el.dataset.ed=String(id++);
for(const el of document.querySelectorAll('main .nets'))if(!el.dataset.ed)el.dataset.ed=String(id++);
// Картинки, которые можно двигать и масштабировать в режиме правки
const imPick='main section img:not([data-i=waterLogo]):not([data-i=inv]):not(.partners img):not(.pThumb img)';
const editableImages=[...document.querySelectorAll(imPick)];
editableImages.push(...document.querySelectorAll('main section img:not(:is('+imPick+'))'));
editableImages.forEach((el,i)=>el.dataset.im=String(i));
const items=deckVisibility.identify(sections);
const itemIds=new Map([...items].map(([id,el])=>[el,id]));
const pristine='<!doctype html>\n'+root.outerHTML;

// Порядок слайдов: переставляем секции, перенумеровываем NN/всего
function arrange(list,order){
  const by=new Map(list.map(x=>[shot(x),x]));
  const next=order.map(k=>by.get(k)).filter(Boolean);
  if(next.length!==list.length)return list;
  const host=list[0].parentElement,anchor=list[list.length-1].nextSibling;
  next.forEach(x=>host.insertBefore(x,anchor));
  const total=String(next.length).padStart(2,'0');
  next.forEach((x,i)=>{
    const n=String(i+1).padStart(2,'0');x.dataset.thumb=shot(x);x.dataset.n=n;
    for(const el of x.querySelectorAll('.txt'))if(/^\s*\d\d\/\d\d\s*$/.test(el.textContent))el.textContent=n+'/'+total;
  });
  return next;
}
let order=null;try{order=JSON.parse(localStorage.getItem(orderKey)||'null')}catch(e){}
if(order)sections=arrange(sections,order);
const allSections=sections;
const removalKey='rodRemoved:'+sig;
let removalHistory=[];
try{const saved=JSON.parse(localStorage.getItem(removalKey)||'[]');if(Array.isArray(saved))removalHistory=saved.filter(id=>items.has(id))}catch(e){}
const removed=new Set([...items].filter(([,el])=>el.hasAttribute('data-removed')).map(([id])=>id));
for(const id of removalHistory)removed.add(id);
if(allSections.every(s=>removed.has(shot(s))))removed.delete(shot(allSections[0]));
deckVisibility.apply(items,removed);
sections=allSections.filter(s=>!removed.has(shot(s)));
deckVisibility.number(sections);
let selected=null;
const pictureKey='rodPictures:'+sig+':'+theme;
const pictures=new Map();
let pictureDb;
function openPictures(){
 if(!pictureDb)pictureDb=new Promise((resolve,reject)=>{
  const request=indexedDB.open('rodnusha-editor',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('pictures');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return pictureDb;
}
function pictureSource(el,src){
 el.setAttribute('data-rod-image','');el.removeAttribute('srcset');el.src=src;
}
const pictureLoad=openPictures().then(db=>new Promise((resolve,reject)=>{
 const request=db.transaction('pictures').objectStore('pictures').get(pictureKey);
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
})).then(values=>{
 for(const [id,src] of Object.entries(values||{})){
  const el=editableImages[id];
  if(el&&(!el.hasAttribute('data-rod-image')||el.getAttribute('src')!==src)){pictures.set(id,src);pictureSource(el,src)}
 }
}).catch(()=>{});
let savePictures=Promise.resolve();
async function replacePicture(file,target){
 if(!file?.type.startsWith('image/')||!target)return;
 try{
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const src=canvas.toDataURL('image/webp',.94);
  await pictureLoad;
  const id=target.dataset.im;
  pictures.set(id,src);pictureSource(target,src);markEdited();
  const values=Object.fromEntries(pictures);
  savePictures=savePictures.catch(()=>{}).then(async()=>{
   const db=await openPictures();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('pictures','readwrite');
    tx.objectStore('pictures').put(values,pictureKey);
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
   });
  });
  await savePictures;
  say('Картинка заменена и сохранена в браузере');
 }catch(e){say('Не удалось сохранить картинку в браузере. Правку можно сохранить в HTML.')}
}
const themeKey='rodSlideThemes:'+sig;
let slideThemes={};
try{slideThemes=JSON.parse(localStorage.getItem(themeKey)||'{}')||{}}catch(e){}
for(const s of sections){
 const value=slideThemes[shot(s)];
 if(value==='light'||value==='dark')s.dataset.theme=value;
}

// 2. Сохранённые правки
let edits={};try{edits=JSON.parse(localStorage.getItem(store)||'{}')}catch(e){}
// Заголовок 05 со «стилизацией» через пробелы теперь свёрстан блоками: старую правку убираем
for(const [k,v] of Object.entries(edits)){const el=document.querySelector('[data-ed="'+k+'"]');if(el&&!el.hasAttribute('data-late')&&/стилизация\s*2\.5D/.test(v)&&/образ Роднуши/.test(v)){delete edits[k];try{localStorage.setItem(store,JSON.stringify(edits))}catch(e){}}}
for(const [k,v] of Object.entries(edits)){const el=document.querySelector('[data-ed="'+k+'"]');if(el)el.innerHTML=v}
const posKey='rodPos:'+sig+':'+theme;
let pos={};try{pos=JSON.parse(localStorage.getItem(posKey)||'{}')}catch(e){}
function place(el,v){
  if(!v){el.style.objectPosition=el.dataset.op??el.style.objectPosition;el.style.transform=el.dataset.tf??el.style.transform;return}
  el.style.objectPosition=v.x+'% '+v.y+'%';
  el.style.transform=v.z>1.001?'scale('+v.z+')':'';el.style.transformOrigin=v.x+'% '+v.y+'%';
}
document.querySelectorAll('[data-im]').forEach(el=>{el.dataset.op=el.style.objectPosition;el.dataset.tf=el.style.transform;if(pos[el.dataset.im])place(el,pos[el.dataset.im])});
function readPos(el){
  const v=pos[el.dataset.im];if(v)return {...v};
  const m=(getComputedStyle(el).objectPosition||'50% 50%').match(/(-?[\d.]+)%\s+(-?[\d.]+)%/);
  return {x:m?+m[1]:50,y:m?+m[2]:50,z:1};
}
function savePos(){try{localStorage.setItem(posKey,JSON.stringify(pos))}catch(e){};markEdited()}
let pan=null;
function startPan(e){
  const el=e.target.closest?.('[data-im]');if(!el||e.button!==0||e.target.closest('[data-ed]'))return false;
  e.preventDefault();const r=el.getBoundingClientRect(),v=readPos(el);
  const k=r.width/(el.offsetWidth*v.z||1),nw=el.naturalWidth||el.offsetWidth,nh=el.naturalHeight||el.offsetHeight;
  const cover=Math.max(el.offsetWidth/nw,el.offsetHeight/nh);
  pan={el,v,x0:e.clientX,y0:e.clientY,sx:v.x,sy:v.y,
    rx:Math.max(1,(nw*cover-el.offsetWidth+el.offsetWidth*(v.z-1))*k),
    ry:Math.max(1,(nh*cover-el.offsetHeight+el.offsetHeight*(v.z-1))*k)};
  el.classList.add('panning');return true;
}
addEventListener('pointermove',e=>{if(!pan)return;const v=pan.v;
  v.x=Math.max(0,Math.min(100,pan.sx-(e.clientX-pan.x0)/pan.rx*100));
  v.y=Math.max(0,Math.min(100,pan.sy-(e.clientY-pan.y0)/pan.ry*100));
  place(pan.el,v);pos[pan.el.dataset.im]=v});
addEventListener('pointerup',()=>{if(!pan)return;pan.el.classList.remove('panning');pan=null;savePos()});
addEventListener('wheel',e=>{
  if(!root.classList.contains('editing'))return;const el=e.target.closest?.('[data-im]');if(!el)return;
  e.preventDefault();const v=readPos(el);v.z=Math.max(1,Math.min(4,v.z*Math.exp(-e.deltaY*.0015)));
  pos[el.dataset.im]=v;place(el,v);clearTimeout(savePos.t);savePos.t=setTimeout(savePos,300);
},{passive:false});
addEventListener('dblclick',e=>{
  if(!root.classList.contains('editing'))return;const el=e.target.closest?.('[data-im]');if(!el||e.target.closest('[data-ed]'))return;
  delete pos[el.dataset.im];place(el,null);savePos();say('Картинка вернулась на место');
},true);
addEventListener('dragstart',e=>{if(root.classList.contains('editing')&&e.target.closest?.('[data-im]'))e.preventDefault()},true);

// 3. Панель
root.classList.add('withBar');
const bar=document.createElement('div');bar.className='pBar';
bar.innerHTML=`<div class="pTheme" role="group" aria-label="Тема текущего слайда"><button data-t="light" title="Назначить светлую тему слайду">Светлая</button><button data-t="dark" title="Назначить тёмную тему слайду">Тёмная</button></div>
<button class="pArrow" data-a="prev" title="Назад (←)">‹</button>
<div class="pStrip"></div>
<button class="pArrow" data-a="next" title="Вперёд (→)">›</button>
<div class="pCount"></div>
<button data-a="edit" aria-pressed="false" title="Править текст и картинки (E)">Править</button>
<button data-a="picture" title="Выберите картинку на слайде, затем нажмите Ctrl+V" hidden>Заменить картинку</button>
<button data-a="delete" title="Удалить выделенное или текущий слайд (Backspace)" hidden>Удалить</button>
<button data-a="undo" title="Отменить последнее удаление (Ctrl+Z)" hidden>Вернуть</button>
<button data-a="exports" title="Обновить показ и скачать файлы">Публикация и файлы</button>
<button data-a="share" title="Скопировать ссылку на показ">Ссылка на показ</button>
<button class="pPrimary" data-a="full" title="Полный экран (F)">⛶ Полный экран</button>`;
const hint=document.createElement('div');hint.className='pHint';
const picker=document.createElement('input');picker.type='file';picker.accept='image/*';
picker.onchange=()=>{replacePicture(picker.files[0],selected?.closest('[data-im]'));picker.value=''};
function mount(){
 if(bar.isConnected)return;
 document.body.append(bar,hint);build();pictureLoad.then(markEdited);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
else queueMicrotask(mount);

function say(t){hint.textContent=t;hint.classList.add('show');clearTimeout(say.t);say.t=setTimeout(()=>hint.classList.remove('show'),2200)}
const cur=()=>Math.max(0,sections.findIndex(s=>s.classList.contains('on')));
const go=i=>{i=Math.max(0,Math.min(sections.length-1,i));location.hash='#'+sections[i].dataset.n};
const refit=()=>dispatchEvent(new Event('resize'));

function build(){
  const strip=bar.querySelector('.pStrip');
  sections.forEach((s,i)=>{
    const t=document.createElement('div');t.className='pThumb';t.title=episodeTitle(s).replace(/\s+/g,' ')||s.getAttribute('aria-label')||'';
    t.innerHTML='<img loading="lazy" alt="" draggable="false" src="slides/thumbs/'+(s.dataset.theme||theme)+'/'+shot(s)+'.jpg"><span>'+(i+1)+'</span>';
    t.onclick=e=>{e.stopPropagation();go(i)};strip.append(t);
    // Перетаскивание в режиме правки
    t.draggable=true;
    t.ondragstart=e=>{if(!root.classList.contains('editing')){e.preventDefault();return}drag=i;t.classList.add('drag');e.dataTransfer.effectAllowed='move'};
    t.ondragend=()=>{t.classList.remove('drag');strip.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))};
    t.ondragover=e=>{if(drag<0)return;e.preventDefault();strip.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));t.classList.add('over')};
    t.ondrop=e=>{e.preventDefault();if(drag<0||drag===i)return;move(drag,i);drag=-1};
  });
  bar.querySelectorAll('.pTheme button').forEach(b=>{
    b.onclick=e=>{
      e.stopPropagation();
      const s=sections[cur()], value=b.dataset.t;
      if(document.body.classList.contains('site')){window.theme(value);return}
      s.dataset.theme=value;
      slideThemes[shot(s)]=value;
      try{localStorage.setItem(themeKey,JSON.stringify(slideThemes))}catch(e){}
      applySlideTheme(s);
      bar.querySelectorAll('.pThumb img')[cur()].src='slides/thumbs/'+value+'/'+shot(s)+'.jpg';
      updateThemeButtons(s);
    };
  });
  bar.onclick=e=>{
    e.stopPropagation();const a=e.target.closest('[data-a]')?.dataset.a;
    if(a==='prev')go(cur()-1);if(a==='next')go(cur()+1);
    if(a==='full')full();if(a==='edit')edit(!root.classList.contains('editing'));if(a==='exports')window.rodExports.open({file,serialize:async()=>{await pictureLoad;return exportHtml()},save});if(a==='picture')picker.click();if(a==='share')share();if(a==='delete')deleteSelected();if(a==='undo')undoRemoval();
  };
  markEdited();sync();setInterval(sync,250);refit();
  if(sessionStorage.getItem('rodEditing')){
    const notice=sessionStorage.getItem('rodEditing');
    sessionStorage.removeItem('rodEditing');edit(true);
    if(notice!=='1')say(notice);
  }
}
let drag=-1;
function move(from,to){
  const keys=sections.map(shot);const [k]=keys.splice(from,1);keys.splice(to,0,k);
  const order=allSections.map(s=>removed.has(shot(s))?shot(s):keys.shift());
  try{localStorage.setItem(orderKey,JSON.stringify(order))}catch(e){}
  sessionStorage.setItem('rodEditing','1');
  location.hash='#'+String(to+1).padStart(2,'0');location.reload();
}
function updateThemeButtons(s){
  const active=s.dataset.theme||(s.classList.contains('night')?'dark':theme);
  bar.querySelectorAll('.pTheme button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===active)));
}
function episodeTitle(s){
  const heading=s.querySelector('.episode .story h2');
  if(!s.classList.contains('episode')||!heading)return '';
  const title=heading.cloneNode(true);
  title.querySelectorAll('br').forEach(br=>br.replaceWith('\n'));
  title.querySelectorAll('div,p').forEach(line=>line.prepend('\n'));
  return title.textContent.trim();
}
async function share(){
  if(pictures.size&&!window.rodExports.isPublished(exportHtml())){say('Опубликуйте правки через «Публикация и файлы», чтобы картинки появились у зрителей');return}
  const base=location.protocol==='file:'?'https://rodnusha-itsalive.itsalive.chatgpt.site/pitch/'+file:new URL(file,location.href).href;
  const url=new URL(base);
  url.search='';url.hash='';url.searchParams.set('show','');
  for(const t of ['light','dark']){
    const ids=sections.filter(s=>s.dataset.theme===t).map(shot);
    if(ids.length)url.searchParams.set(t,ids.join('.'));
  }
  url.searchParams.set('order',allSections.map(shot).join('.'));
  if(removed.size)url.searchParams.set('remove',[...removed].join('.'));
  for(const s of sections){
    const value=episodeTitle(s);
    if(value&&value.length<=240)url.searchParams.set('title'+shot(s),value);
  }
  try{await navigator.clipboard.writeText(url.href);say('Ссылка на показ скопирована')}
  catch(e){window.prompt('Ссылка на показ',url.href)}
}
let last=-1;
function sync(){
  const i=cur();if(i===last)return;last=i;
  select(null);
  const thumbs=bar.querySelectorAll('.pThumb');thumbs.forEach((t,j)=>t.classList.toggle('cur',j===i));
  thumbs[i]?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  bar.querySelector('.pCount').textContent=(i+1)+' / '+sections.length;
  updateThemeButtons(sections[i]);
}
function markEdited(){
  const thumbs=bar.querySelectorAll('.pThumb');
  sections.forEach((s,i)=>thumbs[i]?.classList.toggle('edited',([...s.querySelectorAll('[data-ed]')].some(el=>el.dataset.ed in edits)||[...s.querySelectorAll('[data-im]')].some(el=>el.dataset.im in pos||pictures.has(el.dataset.im)))));
}

// Полный экран: панель прячется, Esc возвращает
function full(){if(document.fullscreenElement)document.exitFullscreen();else root.requestFullscreen().catch(()=>{})}
document.addEventListener('fullscreenchange',()=>{root.classList.toggle('withBar',!document.fullscreenElement);if(document.fullscreenElement)edit(false);refit()});

// Правка текста
function edit(on){
  root.classList.toggle('editing',on);
  bar.querySelector('[data-a=edit]').setAttribute('aria-pressed',String(on));
  for(const el of document.querySelectorAll('[data-ed]'))el.contentEditable=on?'true':'false';
  if(!on&&document.activeElement?.dataset?.ed)document.activeElement.blur();
  select(null);
  bar.querySelector('[data-a=delete]').hidden=!on;
  bar.querySelector('[data-a=undo]').hidden=!on||!removalHistory.length;
  if(on)say('Выберите картинку и нажмите Ctrl + V. Backspace удаляет выделенное.');
}
document.addEventListener('input',e=>{
  const el=e.target.closest?.('[data-ed]');if(!el)return;
  edits[el.dataset.ed]=el.innerHTML;try{localStorage.setItem(store,JSON.stringify(edits))}catch(err){}
  if(el.matches('.episode .story h2')){
    const slide=el.closest('section');
    const title=episodeTitle(slide).replace(/\s+/g,' ');
    if(title){slide.setAttribute('aria-label',title);bar.querySelectorAll('.pThumb')[sections.indexOf(slide)].title=title}
  }
  markEdited();
},true);
// Пока правим, клики и клавиши не листают слайды
function select(el){
 selected?.removeAttribute('data-edit-selected');
 selected=el;
 selected?.setAttribute('data-edit-selected','');
 bar.querySelector('[data-a=picture]').hidden=!selected?.matches('[data-im]');
}
function saveRemovals(){
 try{localStorage.setItem(removalKey,JSON.stringify(removalHistory))}catch(e){}
 bar.querySelector('[data-a=undo]').hidden=!removalHistory.length;
}
function refreshAfterSlideChange(preferred,message){
 const active=allSections.filter(s=>!removed.has(shot(s)));
 const i=Math.max(0,active.indexOf(preferred));
 sessionStorage.setItem('rodEditing',message);
 history.replaceState(null,'','#'+String(i+1).padStart(2,'0'));
 location.reload();
}
function deleteSelected(){
 const current=sections[cur()];
 const target=selected&&current.contains(selected)?selected:current;
 if(target===current&&sections.length===1){say('В презентации должен остаться хотя бы один слайд');return}
 const id=itemIds.get(target);
 if(id===undefined||removed.has(id))return;
 removed.add(id);removalHistory.push(id);saveRemovals();select(null);
 if(target===current){refreshAfterSlideChange(sections[cur()+1]||sections[cur()-1],'Слайд удалён. Вернуть можно через Ctrl + Z');return}
 target.setAttribute('data-removed','');
 say('Элемент удалён. Вернуть можно через Ctrl + Z');
}
function undoRemoval(){
 const id=removalHistory.pop();
 if(id===undefined)return;
 const el=items.get(id);
 removed.delete(id);saveRemovals();
 if(el.matches('section')){refreshAfterSlideChange(el,'Слайд возвращён');return}
 el.removeAttribute('data-removed');
 say('Элемент возвращён');
}
addEventListener('click',e=>{
 if(!root.classList.contains('editing')||e.target.closest('.pBar,.rodExports'))return;
 const current=sections[cur()];
 let el=e.target.closest?.('[data-im]')||e.target;
 while(el&&el!==current&&!itemIds.has(el)&&!el.matches('[data-im]'))el=el.parentElement;
 select(el&&el!==current&&current.contains(el)?el:null);
 if(e.shiftKey||selected?.matches('[data-im]')){e.preventDefault();document.activeElement?.blur()}
 e.stopImmediatePropagation();
},true);
addEventListener('pointerdown',e=>{if(root.classList.contains('editing')&&!e.target.closest('.pBar,.rodExports')){if(e.shiftKey)e.preventDefault();else startPan(e);e.stopImmediatePropagation()}},true);
addEventListener('touchend',e=>{if(root.classList.contains('editing'))e.stopImmediatePropagation()},true);
addEventListener('keydown',e=>{
  if(e.target.closest?.('.rodExports'))return;
  const typing=Boolean(e.target.isContentEditable);
  if(typing){e.stopImmediatePropagation();if(e.key==='Escape')e.target.blur();return}
  if(root.classList.contains('editing')){
    if(e.key==='Backspace'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)deleteSelected();return}
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();undoRemoval();return}
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='e'||e.key==='е'||e.code==='KeyE'){e.preventDefault();e.stopImmediatePropagation();edit(!root.classList.contains('editing'))}
  else if(root.classList.contains('editing')&&e.key==='Escape'){e.stopImmediatePropagation();edit(false)}
},true);
document.addEventListener('paste',e=>{
  if(!root.classList.contains('editing'))return;
  const image=[...e.clipboardData.items].find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
  if(image&&selected?.matches('[data-im]')){
    e.preventDefault();replacePicture(image,selected);return;
  }
  if(!e.target.closest?.('[data-ed]'))return;
  e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
},true);

// Сохранить: исходная разметка + правки, отдаём файлом
function exportHtml(){
  const doc=new DOMParser().parseFromString(pristine,'text/html');
  for(const el of document.querySelectorAll('[data-ed]')){const t=doc.querySelector('[data-ed="'+el.dataset.ed+'"]');if(t)t.innerHTML=el.innerHTML}
  for(const [k,v] of Object.entries(pos)){const t=doc.querySelector('[data-im="'+k+'"]');if(!t)continue;t.style.objectPosition=v.x+'% '+v.y+'%';if(v.z>1.001){t.style.transform='scale('+v.z+')';t.style.transformOrigin=v.x+'% '+v.y+'%'}else{t.style.transform='';t.style.transformOrigin=''}}
  const saved=arrange([...doc.querySelectorAll('main>section')],allSections.map(shot));
  saved.forEach((s,i)=>{
    if(allSections[i].dataset.theme)s.dataset.theme=allSections[i].dataset.theme;
    const title=episodeTitle(s);
    if(title)s.setAttribute('aria-label',title.replace(/\s+/g,' '));
  });
  deckVisibility.apply(deckVisibility.identify(saved),removed);
  deckVisibility.number(saved.filter(s=>!s.hasAttribute('data-removed')));
  for(const [id,src] of pictures){
    const target=doc.querySelector('[data-im="'+id+'"]');
    if(target)pictureSource(target,src);
  }
  doc.querySelectorAll('[data-im]').forEach(el=>{el.removeAttribute('data-im');el.removeAttribute('data-op');el.removeAttribute('data-tf')});
  doc.querySelectorAll('[data-ed]').forEach(el=>el.removeAttribute('data-ed'));
  doc.documentElement.classList.remove('withBar','editing','liveShow');
  doc.querySelectorAll('[contenteditable]').forEach(el=>el.removeAttribute('contenteditable'));
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
}
async function save(){
  await pictureLoad;
  const html=exportHtml();
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download=file;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  say('Скачан '+file+'. Замените им файл в папке Full');
}
})();
