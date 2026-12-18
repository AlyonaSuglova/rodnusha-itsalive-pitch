const deckVisibility=(()=>{
 const slideId=s=>s.dataset.thumb||s.dataset.n;
 const elementSelector='.p,.job,.worksTitle,.carry,video';
 function identify(slides){
  const items=new Map();
  for(const s of slides){
   const id=slideId(s);
   s.dataset.thumb=id;
   items.set(id,s);
   s.querySelectorAll(elementSelector).forEach((el,i)=>items.set(id+'-'+i,el));
  }
  return items;
 }
 function apply(items,removed){
  for(const [id,el] of items)el.toggleAttribute('data-removed',removed.has(id));
 }
 function number(slides){
  const total=String(slides.length).padStart(2,'0');
  slides.forEach((s,i)=>{
   s.dataset.thumb=slideId(s);
   s.dataset.n=String(i+1).padStart(2,'0');
   for(const el of s.querySelectorAll('.txt'))if(/^\s*\d\d\/\d\d\s*$/.test(el.textContent))el.textContent=s.dataset.n+'/'+total;
  });
 }
 return {identify,apply,number};
})();
