const slides=[...document.querySelectorAll('main>section')], params=new URLSearchParams(location.search);
const proof=params.has('proof'), showMode=!proof&&params.has('show');
const baseTheme=document.body.classList.contains('dark')?'dark':'light';
const slideId=s=>s.dataset.thumb||s.dataset.n;
const originalThemes=new Map(slides.map(s=>[s,s.classList.contains('night')?'dark':baseTheme]));
function applySlideTheme(s){
 const theme=s.dataset.theme||originalThemes.get(s);
 document.body.classList.toggle('dark',theme==='dark');
 document.body.classList.toggle('light',theme!=='dark');
 if(!s.classList.contains('bleed')){
  const light=s.dataset.theme==='light';
  s.classList.toggle('night',originalThemes.get(s)==='dark'&&s.dataset.builtInNight==='true'&&!light);
  s.classList.toggle('day',s.dataset.builtInDay==='true'||light||s.dataset.theme==='dark');
  s.classList.toggle('pearl',s.dataset.builtInPearl==='true'||Boolean(s.dataset.theme));
  for(const im of s.querySelectorAll('img[data-i="waterLogo"]:not([data-rod-image]),img[data-i="inv"]:not(.coverLogo,[data-rod-image])'))im.src=media[theme==='dark'?'inv':'waterLogo'];
 }
}
for(const s of slides){
 s.dataset.builtInNight=String(s.classList.contains('night'));
 s.dataset.builtInDay=String(s.classList.contains('day'));
 s.dataset.builtInPearl=String(s.classList.contains('pearl'));
}
if(showMode){
 const byId=new Map(slides.map(s=>[slideId(s),s]));
 const light=new Set((params.get('light')||'').split('.'));
 const dark=new Set((params.get('dark')||'').split('.'));
 for(const [id,s] of byId){
  if(light.has(id))s.dataset.theme='light';
  if(dark.has(id))s.dataset.theme='dark';
  const title=params.get('title'+id);
  const heading=s.querySelector('.story h2');
  if(s.classList.contains('episode')&&heading&&title?.trim()&&title.length<=240){
   const lines=title.split(/\r?\n/);
   heading.replaceChildren();
   for(const [i,line] of lines.entries()){
    if(i)heading.append(document.createElement('br'));
    heading.append(line);
   }
   s.setAttribute('aria-label',lines.join(' '));
  }
 }
 const order=(params.get('order')||'').split('.');
 if(order.length===slides.length && new Set(order).size===slides.length && order.every(id=>byId.has(id))){
  slides.splice(0,slides.length,...order.map(id=>byId.get(id)));

 }
 const items=deckVisibility.identify(slides);
 const removed=new Set((params.get('remove')||'').split('.').filter(id=>items.has(id)));
 for(const [id,el] of items)if(el.hasAttribute('data-removed'))removed.add(id);
 if(slides.every(s=>removed.has(slideId(s))))removed.delete(slideId(slides[0]));
 deckVisibility.apply(items,removed);
}
const visible=slides.filter(s=>!s.hasAttribute('data-removed'));
if(visible.length)slides.splice(0,slides.length,...visible);
deckVisibility.number(slides);
if(!proof)document.documentElement.classList.add('liveShow');
slides.forEach(slide=>Array.from(slide.children).forEach((el,i)=>el.style.setProperty('--d',Math.min(i*43,310)+'ms')));
const fit=()=>document.documentElement.style.setProperty('--fit',Math.min(innerWidth/1920,(innerHeight-(document.documentElement.classList.contains('withBar')?118:0))/1080));
onresize=fit;fit();
let at=0,timer=0,cycle=0,stage=null,workCycle=0,workTimer=0,workFrame=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const modal=document.createElement('dialog');document.body.appendChild(modal);
modal.onclick=e=>{if(e.target===modal||e.target.matches('img,button'))modal.close()};
let afterMediaClose=null;
modal.onclose=()=>{
 modal.querySelector('video')?.pause();modal.replaceChildren();
 const resume=afterMediaClose;afterMediaClose=null;resume?.();
};
function frame(k,e){
 const s=slides[at];s.querySelectorAll('.spin,.emotion').forEach(t=>t.classList.toggle('now',t.classList.contains('spin'+k)||t.classList.contains('em'+e)))
}
function pauseAll(s){for(const v of s.querySelectorAll('video')){v.onended=v.onplay=v.onpause=v.onplaying=v.onerror=null;v.pause()}}
function show(i){
 if(stage)endFilm(false);
 clearInterval(timer);clearTimeout(workTimer);cancelAnimationFrame(workFrame);workCycle++;cycle++;
 const prev=slides[at];pauseAll(prev);prev.classList.remove('on','playing');
 prev.classList.remove('final','full');
 clearTimeout(prev._full);clearDrawings(prev);
 at=Math.min(slides.length-1,Math.max(0,i));let s=slides[at];
 for(const im of s.querySelectorAll('img[data-i]')){im.fetchPriority='high';if(!im.src)im.src=media[im.dataset.i]}
 applySlideTheme(s);
 s.classList.add('on');frame(0,0);let t=0;
 if(!proof&&s.querySelector('.spin'))timer=setInterval(()=>{t++;frame(t%8,Math.floor(t/3)%4)},480);
 if(location.hash!=='#'+s.dataset.n)history.replaceState(null,'','#'+s.dataset.n);
 enter(s)
}
function home(){show(Math.max(0,slides.findIndex(s=>s.dataset.n===location.hash.slice(1))))}
onhashchange=home;
function next(){
 if(stage){transitionFromFilm(stage,0);return}
 const s=slides[at];
 if(s.classList.contains('study')&&!s.classList.contains('final')){finishStudy(s,s.classList.contains('family'));return}
 if(s.querySelector('.epWatch')){playep(s);return}
 show(at+1)
}
function prev(){stage&&!showMode?endFilm(false):show(at-1)}
onkeydown=e=>{
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey)return;
 if(stage){
 if(e.key==='Escape'){e.preventDefault();endFilm(false);return}
 if(e.key===' '||e.key==='Enter'||e.key.toLowerCase()==='k'){e.preventDefault();toggleFilm();return}
 }else if((e.key===' '||e.key==='Enter')&&e.target.closest?.('button,a,video,[role="button"]'))return;
 if(['ArrowRight','ArrowDown',' ','PageDown','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)next()}
 if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(e.key)){e.preventDefault();if(!e.repeat)prev()}
 if(e.key==='Home')show(0);if(e.key==='End')show(slides.length-1);
 if(e.code==='KeyF')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});
};
let startX=0,lastSwipe=-1000;onpointerdown=e=>startX=e.clientX;
onclick=e=>{if(modal.open||stage||performance.now()-lastSwipe<400||e.target.closest('a,button,video,input,dialog,.feature,.phone,.zoomable'))return;if(Math.abs(e.clientX-startX)>60)return;e.clientX<innerWidth*.13?prev():next()};
ontouchend=e=>{if(modal.open)return;let dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>60){lastSwipe=performance.now();dx<0?next():prev()}};
function openSheet(s){if(!s.classList.contains('final'))finishStudy(s,true);s.classList.add('full')}
function finishStudy(s,now){
 s.classList.add('final');clearTimeout(s._full);clearTimeout(s._drawingEnd);if(proof||now||s.matches('.study.search,.study.family'))s.classList.add('full');else if(!now)s._full=setTimeout(()=>{if(s.classList.contains('on')&&s.classList.contains('final'))s.classList.add('full')},1300);for(const film of s.querySelectorAll('video'))film.pause();
 const pages=[...s.querySelectorAll('.lastpaper .view')];
 if(!proof&&pages.length>1&&!reduce.matches){
  clearInterval(timer);let j=0;timer=setInterval(()=>{if(!modal.open&&s.classList.contains('on')){j=(j+1)%pages.length;pages.forEach((v,i)=>v.classList.toggle('active',i===j))}},s.classList.contains('family')?1850:3300)
 }
}
const warmVideoUrls=new Map();
const drawingClips={
 rodTurn:[5,0,1],rodRed:[5,0,1],rodStorm:[5,0,1],
 v3345:[11.1,0,1.5],v3346:[11,0,3],
 v3347:[4,0,2],v3348:[7.25,.76,1.25],familyPaint:[9.8,0,1],
 boardPaint:[10.1,0,1],runePaint:[9.9,0,1],
 f3:[4,0,1],cam2:[8,0,1],surf:[8,0,1],
};
const drawingSource=key=>'assets/images/motion/'+key+'.webp';
const workSource=i=>'assets/images/showcase/work'+i+'.webp';
const imagePreloads=new Map();
const drawingBuffers=new Map();
function loadDrawing(key,priority='auto'){
 if(!['https:','http:'].includes(location.protocol))return Promise.resolve(null);
 if(!drawingBuffers.has(key)){
  drawingBuffers.set(key,fetch(drawingSource(key),{priority})
   .then(reply=>reply.ok?reply.blob():null)
   .catch(()=>null));
 }
 return drawingBuffers.get(key);
}
function preloadImage(url,priority='low'){
 if(imagePreloads.has(url))return;
 const image=new Image();image.fetchPriority=priority;image.src=url;imagePreloads.set(url,image);
}
function clearDrawings(slide){
 clearTimeout(slide._drawingEnd);slide._finishDrawings=null;
 for(const preview of slide.querySelectorAll('.drawingPreview')){
  if(preview.src.startsWith('blob:'))URL.revokeObjectURL(preview.src);
  preview.remove();
 }
}
async function showDrawing(video,slide,round){
 const key=video.dataset.v;
 const [duration,offset,rate]=drawingClips[key];
 const style=getComputedStyle(video);
 const image=new Image();
 image.className='drawingPreview';
 image.style.objectFit=style.objectFit;
 image.style.objectPosition=style.objectPosition;
 image.style.transform=style.transform;
 image.alt='';image.setAttribute('role','button');image.tabIndex=0;
 image.setAttribute('aria-label','Открыть видео и перемотать');
 let started=performance.now();
 function open(event){
  event.preventDefault();event.stopPropagation();
  const elapsed=(performance.now()-started)/1000;
  openMotionClip(video,offset+(video.loop?elapsed%duration:Math.min(duration,elapsed))*rate);
 }
 image.onclick=open;
 image.onkeydown=event=>{if(event.key==='Enter'||event.key===' ')open(event)};
 const bytes=await loadDrawing(key);
 if(round!==cycle||slide.classList.contains('final'))return performance.now();
 const source=bytes?URL.createObjectURL(bytes):drawingSource(key)+'?view='+round;
 image.src=source;
 video.after(image);
 try{
  await image.decode();
  started=performance.now();
  return started+duration*1000;
 }catch{
  if(source.startsWith('blob:'))URL.revokeObjectURL(source);
  image.remove();
  if(round===cycle&&!slide.classList.contains('final')){
   prepareVideo(video);video.currentTime=offset;video.play().catch(()=>{video.controls=true});
  }
  return performance.now()+duration*1000;
 }
}
function runDrawings(slide,films,round){
 const primary=[];
 for(const video of films){
  if(!drawingClips[video.dataset.v]||video.closest('[data-removed]'))continue;
  const done=showDrawing(video,slide,round);
  if(video.closest('.moviePaper'))primary.push(done);
 }
 if(!primary.length)return;
 Promise.all(primary).then(ends=>{
  if(round!==cycle||slide.classList.contains('final'))return;
  const finish=()=>{
   if(round!==cycle||slide.classList.contains('final'))return;
   if(modal.open)slide._finishDrawings=finish;
   else finishStudy(slide);
  };
  slide._drawingEnd=setTimeout(finish,Math.max(0,Math.max(...ends)-performance.now()));
 });
}
function prepareVideo(video){
 const key=video.dataset.v;
 const warm=warmVideoUrls.get(key);
 if(warm&&video.getAttribute('src')!==warm){video.src=warm;return}
 if(!video.src&&media[key])video.src=media[key];
}
async function warmDeck(){
 const mediaKeys=new Map();
 const active=slides[at];
 for(const index of tour)preloadImage(workSource(index),index===0?'high':'low');
 for(const key of Object.keys(drawingClips))loadDrawing(key,['f3','cam2','surf'].includes(key)?'high':'low');
 for(const slide of slides){
  for(const image of slide.querySelectorAll('img[data-i]')){
   if(image.src||!media[image.dataset.i]||image.closest('[data-removed]'))continue;
   image.loading='eager';
   image.fetchPriority=slide===active?'high':'low';
   image.src=media[image.dataset.i];
  }
  for(const video of slide.querySelectorAll('video[data-v]')){
   const key=video.dataset.v;
   if(slide.matches('.projects')||!media[key]||video.closest('[data-removed]')||mediaKeys.has(key))continue;
   if(video.dataset.p&&media[video.dataset.p])video.poster=media[video.dataset.p];
   mediaKeys.set(key,video.closest('.feature')?3:slide.matches('.camera:not(.packshot)')?0:slide.matches('.study')?1:2);
  }
 }
 if(!['https:','http:'].includes(location.protocol))return;
 const queue=[...mediaKeys].sort((a,b)=>a[1]-b[1]).map(([key])=>key);
 async function worker(){
  while(queue.length){
   const key=queue.shift();
   try{
    const reply=await fetch(media[key],{priority:'low'});
    if(reply.ok){
     const blob=await reply.blob();
     if(blob.size&&blob.type.startsWith('video/'))warmVideoUrls.set(key,URL.createObjectURL(blob));
    }
   }catch{}
  }
 }
 await Promise.all([worker(),worker(),worker()]);
}
function enter(s){
 const round=cycle;
 if(s.matches('.projects')){beginWorks(s);return}
 if(s.matches('.episode'))return;
 s.querySelectorAll('.lastpaper .view').forEach((el,j)=>el.classList.toggle('active',j===0));
 if(s.matches('.ref')){
   const galleries=[...s.querySelectorAll('.gallery')];
   const change=(g,i)=>[...g.children].forEach((el,j)=>el.classList.toggle('active',j===i%g.children.length));
   galleries.forEach(g=>change(g,0));
   let count=0;if(!proof&&!reduce.matches)timer=setInterval(()=>{if(!modal.open){let ix=count%galleries.length;change(galleries[ix],1+Math.floor(count/galleries.length));count++}},2450);
 }
 s.querySelectorAll('.viewShot').forEach(el=>el.classList.remove('selected'));
 const films=[...s.querySelectorAll('video')],study=s.matches('.study');
 for(const v of films){
 v.controls=false;
 v.defaultMuted=true;v.muted=true;v.playsInline=true;
 if(!proof&&!drawingClips[v.dataset.v])v.preload='auto';
 if(v.dataset.p)v.poster=media[v.dataset.p];
 if(proof||!drawingClips[v.dataset.v])prepareVideo(v);
 v.currentTime=v.dataset.v==='v3348' ? .76 : 0;
 if(study)v.playbackRate=({v3344:15,v3345:1.5,v3346:3,v3347:2,v3348:1.25})[v.dataset.v]||1;
 }
 if(proof){if(study)finishStudy(s);return}
 runDrawings(s,films,round);
 for(const video of films){
  if(!drawingClips[video.dataset.v]&&!video.closest('[data-removed]'))video.play().catch(()=>{if(round===cycle)video.controls=true});
 }
}
// Showcase. Each tile stays in its own row throughout the loop.
const tiles=[...document.querySelectorAll('.job')],grid=document.querySelector('.works');
const cells=[...tiles,grid.querySelector('.worksTitle')];
const rows=[[0,3,1],[7,9,2],[5,4,6,8]],tour=[0,3,1,2,7,5,4,6,8];
const sizes=[
 [[842,440,454],[452,832,452],[464,448,824],[590,542,604]],
 [[813,496,427],null,[427,496,813],[620,496,620]],
 [[528,396,402,394],[315,742,342,321],[295,325,770,330],[305,309,320,786],[356,430,480,454]]
];
const beat=2040;
const workImages=tiles.map(tile=>{
 const image=new Image();image.alt='';image.className='workAnimation';tile.append(image);return image;
});
let featured=-1, layout=null, morphFrame=0;
function positions(id){
 const heights=[[427,236,213],[217,442,217],[218,236,422]][rows.findIndex(row=>row.includes(id))];
 const result=[];
 let y=0;
 rows.forEach((row,r)=>{
   const widths=sizes[r][row.includes(id)?row.indexOf(id):row.length];
   let x=0;
   row.forEach((n,j)=>{result[n]=[x,y,widths[j],heights[r]];x+=widths[j]+16});
   y+=heights[r]+16;
 });
 return result
}
function placeAll(rects){
 layout=rects;
 cells.forEach((cell,j)=>{
  const [x,y,w,h]=layout[j];
  if(j===9)cell.style.setProperty('--titleScale',String(Math.min(1.43,h/240)));
  Object.assign(cell.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 });
}
function expand(id,initial,ticket){
 cancelAnimationFrame(morphFrame);
 const to=positions(id),from=layout;
 if(initial||proof||reduce.matches||!from)return placeAll(to);
 const start=performance.now();
 function tick(now){
  if(ticket!==workCycle)return;
  const t=Math.max(0,Math.min(1,(now-start)/460)),k=t*t*(3-2*t);
  placeAll(to.map((rect,i)=>rect.map((v,j)=>from[i][j]+(v-from[i][j])*k)));
  if(t<1)morphFrame=requestAnimationFrame(tick);
 }
 morphFrame=requestAnimationFrame(tick);
}
function beginWorks(){
 featured=-1;
 tiles.forEach(t=>{t.className='job';t.querySelector('i').style.transform='scaleX(0)'});
 runJob(0,true);
}
function runJob(i,initial=false){
 if(!grid.closest('section').classList.contains('on'))return;
 const ticket=++workCycle;clearTimeout(workTimer);cancelAnimationFrame(workFrame);
 const lead=tiles[i],image=workImages[i];
 featured=i;
 tiles.forEach((tile,j)=>{
  tile.classList.remove('workMoving');tile.classList.toggle('active',i===j);
  tile.setAttribute('aria-pressed',String(i===j));
  if(j!==i)workImages[j].removeAttribute('src');
 });
 expand(i,initial,ticket);
 const bar=lead.querySelector('i');bar.style.transform='scaleX(0)';
 if(proof)return;
 const nextId=tour[(tour.indexOf(i)+1)%tour.length];
 const advance=()=>{if(ticket===workCycle)runJob(nextId)};
 image.src=workSource(i);
 lead.classList.add('workMoving');
 image.decode().then(()=>{
  if(ticket!==workCycle)return;
  const started=performance.now();
  function progress(now){
   if(ticket!==workCycle)return;
   bar.style.transform='scaleX('+Math.min(1,(now-started)/beat)+')';
   workFrame=requestAnimationFrame(progress);
  }
  workFrame=requestAnimationFrame(progress);
  workTimer=setTimeout(advance,beat);
 }).catch(()=>{if(ticket===workCycle)workTimer=setTimeout(advance,beat)});
}
tiles.forEach((tile,i)=>tile.onclick=event=>{
 event.stopPropagation();
 if(i!==featured||!tile.classList.contains('workMoving')){runJob(i);return}
 workCycle++;clearTimeout(workTimer);cancelAnimationFrame(workFrame);
 tile.classList.remove('workMoving');workImages[i].removeAttribute('src');
});

// The film is reparented outside scaled <main>, so no text, phone or wallpaper is visible.
function playep(s){
 if(stage||!s.querySelector('.feature'))return;
 const el=s.querySelector('.feature'),clips=[...el.querySelectorAll('video')];
 const fc=stage={s,el,clips,index:0,opened:false,fullBefore:!!document.fullscreenElement};
 document.body.append(el);el.hidden=false;document.body.classList.add('showFilm');s.classList.add('playing');
 if(!showMode&&!fc.fullBefore&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>{fc.opened=true}).catch(()=>{});
 el.onclick=e=>{e.stopPropagation();if(performance.now()-lastSwipe<400)return;if(e.target.tagName==='VIDEO'&&e.target.controls)return;toggleFilm()};
 el.onpointermove=()=>{if(stage!==fc)return;el.classList.remove('immersive');clearTimeout(fc.idle);fc.idle=setTimeout(()=>{if(!clips[fc.index].paused)el.classList.add('immersive')},1150)};
 el.onpointermove();
 function play(k){
 if(stage!==fc)return;
 fc.index=k;let live=clips[k];
 for(const c of clips){c.classList.toggle('live',c===live);c.controls=c===live}
 prepareVideo(live);live.currentTime=0;live.muted=false;live.playsInline=true;
 live.onended=()=>{
  if(stage!==fc)return;
  if(clips[k+1])play(k+1);
  else{el.classList.remove('immersive');transitionFromFilm(fc,650)}
 };
 live.onseeking=()=>cancelFilmTransition(fc);
 live.onpause=()=>{if(stage===fc&&!live.ended)el.classList.remove('immersive')};
 live.onplay=()=>{if(stage===fc){cancelFilmTransition(fc);el.onpointermove()}};
 live.play().catch(()=>{if(stage===fc)live.controls=true});
 if(clips[k+1]&&!clips[k+1].src){clips[k+1].preload='auto';prepareVideo(clips[k+1])}
 }
 play(0);
}
function openMotionClip(preview,position=preview.currentTime){
 const clip=document.createElement('video');
 clip.src=warmVideoUrls.get(preview.dataset.v)||preview.currentSrc||media[preview.dataset.v];
 clip.controls=true;clip.playsInline=true;clip.muted=true;
 const close=document.createElement('button');
 close.type='button';close.className='closeMedia';close.textContent='Закрыть';
 modal.replaceChildren(clip,close);
 const slide=preview.closest('section'),round=cycle;
 afterMediaClose=()=>{
  if(round!==cycle||slide.classList.contains('final'))return;
  const finish=slide._finishDrawings;slide._finishDrawings=null;finish?.();
 };
 modal.showModal();
 clip.addEventListener('loadedmetadata',()=>{clip.currentTime=Math.min(position,clip.duration)},{once:true});
 clip.play().catch(()=>{});
}
for(const preview of document.querySelectorAll('.moviePaper video')){
 preview.onclick=event=>{event.stopPropagation();openMotionClip(preview)};
}
function toggleFilm(){if(!stage)return;const v=stage.clips[stage.index];if(v.paused)v.play().catch(()=>v.controls=true);else v.pause()}
function cancelFilmTransition(f){
 clearTimeout(f.transitionTimer);
 f.transitionTimer=null;
 f.el.classList.remove('filmEnding');
}
function transitionFromFilm(f,delay){
 if(stage!==f||f.el.classList.contains('filmEnding'))return;
 cancelFilmTransition(f);
 f.transitionTimer=setTimeout(()=>{
  if(stage!==f)return;
  f.el.classList.add('filmEnding');
  f.transitionTimer=setTimeout(()=>endFilm(true),reduce.matches?0:700);
 },delay);
}
function endFilm(advance){
 if(!stage)return;
 const f=stage;stage=null;cancelFilmTransition(f);clearTimeout(f.idle);for(const clip of f.clips)clip.onseeking=null;pauseAll(f.el);f.el.hidden=true;f.el.classList.remove('immersive');f.s.appendChild(f.el);
 f.s.classList.remove('playing');document.body.classList.remove('showFilm');
 if(!f.fullBefore&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 if(advance){
  show(at+1);
  if(!reduce.matches)slides[at].animate([{opacity:0},{opacity:1}],{duration:420,easing:'ease-out'});
 }
}
document.addEventListener('fullscreenchange',()=>{if(stage&&!document.fullscreenElement&&(stage.opened||stage.fullBefore))endFilm(false)});
document.querySelectorAll('.epWatch,.phone[role=button]').forEach(btn=>{
 btn.onclick=e=>{e.stopPropagation();playep(btn.closest('section'))};
 if(btn.matches('[role="button"]'))btn.onkeydown=e=>{if(!stage&&[' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();playep(btn.closest('section'))}};
});
document.querySelectorAll('.study .tabletop').forEach(t=>{
 t.onclick=e=>e.stopPropagation();
 if(proof||!t.querySelector('.moviePaper video'))return;
 const replay=document.createElement('button');
 replay.type='button';
 replay.className='p replayStudy';
 replay.textContent='Снова показать спидпейнты';
 replay.onclick=e=>{e.stopPropagation();show(at)};
 t.append(replay);
});
document.querySelectorAll('.zoomable').forEach(a=>a.onclick=e=>{e.stopPropagation();{const s=a.closest('.study');if(s&&!s.classList.contains('full')){openSheet(s);return}}modal.innerHTML='<img src="'+(a.querySelector('.view.active')||a.querySelector('img')).src+'">';modal.showModal()});
const big=document.querySelector('.bigfilm video');
if(big){
 const views=[...document.querySelectorAll('.viewShot')];
 const resume=()=>{views.forEach(el=>el.classList.remove('selected'));big.play().catch(()=>big.controls=true)};
 for(const btn of views)btn.onclick=e=>{e.stopPropagation();if(btn.classList.contains('selected'))return resume();views.forEach(el=>el.classList.toggle('selected',el===btn));big.pause();big.currentTime=+btn.dataset.seek};
 big.onclick=e=>{e.stopPropagation();if(big.paused)resume();else big.pause()};
}
home()
if(!proof&&slides[at].dataset.n==='01')preloadImage(workSource(0),'high');
if(!proof&&!params.has('capture'))setTimeout(warmDeck,0);
