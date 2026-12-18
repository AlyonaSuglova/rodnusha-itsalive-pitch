const fs = require('node:fs/promises');
const http = require('node:http');
const {join,resolve,extname,sep} = require('node:path');
const {performance} = require('node:perf_hooks');
const {chromium} = require('playwright');

const root = resolve(__dirname, '../..');
const output = resolve(process.argv[2]);
const theme = process.argv[3] === 'dark' ? 'dark' : 'light';
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4',
  '.woff2':'font/woff2'};
const motion = new Map(Object.entries({'02':8.42,'03':10,'05':16.04,'06':4.25,'07':2.29,
  '08':23.83,'09':4.25,'10':2.29,'13':16.04}));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function serve(req,res) {
  try {
    const file = resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));
    if(!file.startsWith(root+sep)) {res.writeHead(403).end();return}
    const data = await fs.readFile(file);
    const type = mime[extname(file)] || 'application/octet-stream';
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    if(range){
      const start = Number(range[1]);
      const end = Math.min(range[2]?Number(range[2]):data.length-1,data.length-1);
      if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();return}
      res.writeHead(206,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${data.length}`}).end(data.subarray(start,end+1));
    }else res.writeHead(200,{'Content-Type':type,'Content-Length':data.length,'Accept-Ranges':'bytes'}).end(data);
  }catch{res.writeHead(404).end()}
}

async function assets(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('section.on img')].filter(img=>img.src).map(img=>img.decode().catch(()=>{})));
  });
}

async function run(){
  await fs.mkdir(output,{recursive:true});
  const server=http.createServer((req,res)=>void serve(req,res));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.ROD_CHROME||undefined,
      args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const base=`http://127.0.0.1:${server.address().port}/pitch/${theme}.html`;
    const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});
    const page=await context.newPage();
    await page.goto(base+'?proof',{waitUntil:'domcontentloaded'});
    await page.locator('section.on').waitFor();
    const slides=await page.locator('main>section:not([data-removed])').evaluateAll(sections=>sections.map(section=>({
      n:section.dataset.n,id:section.dataset.thumb||section.dataset.n,title:section.getAttribute('aria-label'),
      cameras:[...section.querySelectorAll('video[data-v]:not([data-removed])')]
        .filter(video=>!video.closest('[data-removed]')).map(video=>video.dataset.v),
    })));
    if(!slides.length||slides.some(slide=>!/^\d{2}$/.test(slide.id)))throw Error('Unexpected deck structure');
    for(const slide of slides){
      await page.goto(base+'?proof#'+slide.n,{waitUntil:'domcontentloaded'});
      await page.locator(`section.on[data-n="${slide.n}"]`).waitFor();
      await assets(page);
      await page.screenshot({path:join(output,slide.id+'.jpg'),quality:94,type:'jpeg'});
    }
    await fs.writeFile(join(output,'slides.json'),JSON.stringify(slides));
    if(process.env.ROD_STILLS_ONLY)return;
    for(const slide of slides.filter(slide=>motion.has(slide.id))){
      const folder=join(output,slide.id);
      await fs.mkdir(folder,{recursive:true});
      // Load the target page once, then restart its animation from another slide.
      const other=slides.find(item=>item.n!==slide.n);
      if(other){
        await page.goto(base+'?show&capture=1#'+slide.n,{waitUntil:'domcontentloaded'});
        await assets(page);
        await page.goto(base+'?show&capture=1#'+other.n,{waitUntil:'domcontentloaded'});
        await page.locator(`section.on[data-n="${other.n}"]`).waitFor();
      }
      const start=performance.now();
      await page.goto(base+'?show&capture=1#'+slide.n,{waitUntil:'domcontentloaded'});
      await page.locator(`section.on[data-n="${slide.n}"]`).waitFor();
      const durations=[];
      const length=motion.get(slide.id);
      let last=0;
      do{
        const moment=Math.min(length,(performance.now()-start)/1000);
        const file=String(durations.length).padStart(4,'0')+'.jpg';
        await page.screenshot({path:join(folder,file),quality:86,type:'jpeg'});
        durations.push({file,moment});
        last=(performance.now()-start)/1000;
        if(last<length)await delay(Math.max(0,100-(last-moment)*1000));
      }while(last<length);
      const manifest=durations.map((frame,i)=>`file '${frame.file}'\nduration ${Math.max(.034,(durations[i+1]?.moment||length)-(i?frame.moment:0)).toFixed(5)}`);
      await fs.writeFile(join(folder,'frames.txt'),manifest.join('\n')+`\nfile '${durations.at(-1).file}'\n`);
      console.log('Recorded',slide.id,durations.length,'frames');
    }
  }finally{if(browser)await browser.close();server.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1});
