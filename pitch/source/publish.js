(() => {
  const repository='AlyonaSuglova/rodnusha-itsalive-pitch';
  const base='https://github.com/'+repository;
  const api='https://api.github.com/repos/'+repository;
  const downloads=base+'/releases/download/exports/';
  const workflow=base+'/actions/workflows/exports.yml';
  const inPublisher=location.origin==='https://alyonasuglova.github.io'&&location.pathname.startsWith('/rodnusha-itsalive-pitch/');
  const dialog=document.createElement('dialog');
  dialog.className='rodExports';
  dialog.innerHTML=`
    <form method="dialog" class="rodExportsPanel">
      <header><h2>Публикация и файлы</h2><button value="close" aria-label="Закрыть">×</button></header>
      <div class="rodDownloadGrid">
        <a href="${downloads}Rodnusha-Site.zip">Архив сайта</a>
        <a href="${downloads}Rodnusha-ITSALIVE.pptx">PowerPoint с видео</a>
        <a href="${downloads}Rodnusha-PowerPoint.zip">Архив PowerPoint</a>
        <a href="${downloads}Rodnusha-ITSALIVE.pdf">PDF</a>
        <button type="button" data-local>Скачать HTML с правками</button>
        <a href="${workflow}" target="_blank" rel="noopener">Статус сборки</a>
        <a data-show href="#">Открыть опубликованный показ</a>
      </div>
      <section data-remote>
        <p>Публикация обновит показ на GitHub Pages и запустит сборку файлов. До окончания сборки доступны файлы предыдущей версии.</p>
        <label>Токен GitHub<input type="password" data-token autocomplete="off" spellcheck="false"></label>
        <p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Создать токен для этого репозитория</a>. Для публикации нужен доступ Contents на запись. Для отдельной пересборки нужен доступ Actions на запись.</p>
        <div class="rodDownloadGrid">
          <button type="button" data-publish>Опубликовать на GitHub</button>
          <button type="button" data-rebuild>Пересобрать файлы</button>
        </div>
      </section>
      <p data-offline hidden>Для публикации откройте <a href="https://alyonasuglova.github.io/rodnusha-itsalive-pitch/pitch/light.html">онлайн-конструктор на GitHub</a>.</p>
      <output data-status role="status" aria-live="polite"></output>
    </form>`;

  const ui=selector=>dialog.querySelector(selector);
  const token=ui('[data-token]');
  const status=ui('[data-status]');
  let job, initialFile, publishedHtml, pending=false;
  ui('[data-remote]').hidden=!inPublisher;
  ui('[data-offline]').hidden=inPublisher;
  const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
  function sourcePath(file){return '/contents/pitch/'+file}
  async function request(path,options={}){
    const reply=await fetch(api+path,{cache:'no-store',...options,headers:{...headers,...options.headers}});
    if(!reply.ok){
      const problem=await reply.json().catch(()=>({}));
      throw new Error(problem.message||'GitHub ответил кодом '+reply.status);
    }
    return reply.status===204?null:reply.json();
  }
  function encoded(text){
    const bytes=new TextEncoder().encode(text);
    let value='';
    for(let i=0;i<bytes.length;i+=32768)value+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return btoa(value);
  }
  async function write(action){
    if(pending)return;
    const secret=token.value.trim();
    if(!secret){status.textContent='Вставьте токен GitHub.';token.focus();return}
    pending=true;
    token.value='';
    ui('[data-publish]').disabled=ui('[data-rebuild]').disabled=true;
    status.textContent='GitHub принимает запрос…';
    const authorization={Authorization:'Bearer '+secret,'Content-Type':'application/json'};
    try{
      if(action==='publish'){
        if(!initialFile)throw new Error('Откройте онлайн-конструктор заново, чтобы получить текущую версию GitHub.');
        const baseline=await initialFile;
        if(!baseline?.sha)throw new Error('Не удалось получить текущую версию GitHub.');
        const html=await job.serialize();
        const result=await request(sourcePath(job.file),{method:'PUT',headers:authorization,
          body:JSON.stringify({message:'Обновить презентацию из конструктора',branch:'main',sha:baseline.sha,content:encoded(html)})});
        initialFile=Promise.resolve(result.content);
        publishedHtml=html;
        status.textContent='Правки опубликованы. GitHub обновляет показ и собирает архив, PowerPoint и PDF. Ход работы виден по ссылке «Статус сборки».';
      }else{
        await request('/actions/workflows/exports.yml/dispatches',{method:'POST',headers:authorization,body:JSON.stringify({ref:'main',inputs:{theme:job.file.replace('.html','')}})});
        status.textContent='Сборка запущена для опубликованной версии. Ход работы виден по ссылке «Статус сборки».';
      }
    }catch(error){status.textContent='GitHub не принял запрос: '+error.message}
    finally{pending=false;ui('[data-publish]').disabled=ui('[data-rebuild]').disabled=false}
  }
  ui('[data-publish]').onclick=()=>write('publish');
  ui('[data-rebuild]').onclick=()=>write('rebuild');
  ui('[data-local]').onclick=()=>job.save();
  dialog.addEventListener('close',()=>{token.value=''});
  dialog.addEventListener('click',event=>event.stopPropagation());
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  if(inPublisher&&!location.search.includes('proof')&&!new URLSearchParams(location.search).has('show')){
    const file=location.pathname.endsWith('/dark.html')?'dark.html':'light.html';
    initialFile=request(sourcePath(file)+'?ref=main').catch(()=>null);
  }
  window.rodExports={
    isPublished:html=>publishedHtml===html,
    open(options){
      job=options;
      ui('[data-show]').href='https://alyonasuglova.github.io/rodnusha-itsalive-pitch/pitch/'+job.file+'?show';
      if(!dialog.isConnected)document.body.append(dialog);
      if(!dialog.open)dialog.showModal();
    }
  };
})();
