'use strict';
(async()=>{
// The compact public catalog contains a linked fallback TOC. Load the exact
// authoritative corpus only for the interactive reader; no-JS users keep the TOC.
const shell=document.querySelector('#corpus');
let sourceCorpus=shell,queuedOpen=false;
if(shell.dataset.corpusSource){
 const jacket=document.querySelector('#jacket'),open=document.querySelector('#uncover');
 jacket.setAttribute('aria-busy','true');
 const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),20000);
 const queueClick=e=>{queuedOpen=true;e.preventDefault();e.stopImmediatePropagation()};
 const queueKey=e=>{
   if(!e.target.closest('button,a')&&(e.key==='Enter'||e.key===' ')){
      queuedOpen=true;e.preventDefault();e.stopImmediatePropagation()
   }
 };
 open.addEventListener('click',queueClick,true);
 document.addEventListener('keydown',queueKey,true);
 try{
   if(shell.dataset.corpusSource!=='corpus.html')throw Error('Unexpected catalogue source');
   const response=await fetch(shell.dataset.corpusSource,{signal:abort.signal});
   if(!response.ok)throw Error('Catalogue source unavailable');
   const parsed=new DOMParser().parseFromString(await response.text(),'text/html');
   sourceCorpus=parsed.querySelector('#corpus');
   if(parsed.documentElement.dataset.catalogueSource!=='1'||parsed.documentElement.lang!==document.documentElement.lang||
      !parsed.querySelector('meta[name="robots"][content="noindex,follow"]')||!sourceCorpus)throw Error('Invalid catalogue source');
   const expected=Array.from(shell.querySelectorAll('li[id^="cr-"]'),a=>a.id).sort();
   const actual=Array.from(sourceCorpus.querySelectorAll('details[id^="cr-"]'),a=>a.id).sort();
   if(expected.length!==204||expected.join(',')!==actual.join(','))throw Error('Catalogue article IDs differ');
 }finally{
   clearTimeout(timeout);
   open.removeEventListener('click',queueClick,true);
   document.removeEventListener('keydown',queueKey,true);
   jacket.removeAttribute('aria-busy');
 }
}
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), body=document.body, app=$('#app'),modal=$('#dialog'),root=document.documentElement;
const english=root.lang==='en';
const tr=(ru,en)=>english?en:ru;
const translationNote=sourceCorpus.querySelector(':scope>p')?.outerHTML||'';
const db=Array.from(sourceCorpus.querySelectorAll('details')).map(el=>({
 id:el.id.slice(3),s:+el.parentElement.dataset.s,minutes:+el.dataset.min,
 t:el.querySelector('summary span').textContent,
 section:el.parentElement.querySelector('h2').textContent,
 body:el.querySelector('article').innerHTML
})),byId=new Map(db.map(x=>[x.id,x])),sections=[...new Set(db.map(x=>x.section))],groups=sections.map((_,s)=>db.filter(x=>x.s===s)),mobile=matchMedia('(max-width:820px)');
const textSafe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const titleHTML=s=>english?textSafe(s):textSafe(s).replace(/(^|\s)([ВвСсКкАаИиОоУуЯя]|из|со|во|по|об|от|за|на|для|не|ли|или|но|без) (?=\S)/g,'$1$2\u00a0');
const n2=n=>String(n).padStart(2,'0'),letter=(s)=>n2(s+1),count=(n,a,b,c)=>n+' '+([11,12,13,14].includes(n%100)?c:n%10===1?a:[2,3,4].includes(n%10)?b:c);
const paths={search:'M20.5 20.5l-5-5 M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0',mark:'M5 4Q5 2.8 6.5 2.8h11Q19 2.8 19 4v17L12 16.4 5 21Z',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',close:'M5 5l14 14M19 5L5 19',back:'M20 12H4M11 5l-7 7 7 7',next:'M4 12h16M13 5l7 7-7 7',open:'M5 19L19 5M6 5h13v13',list:'M4 5h1M4 12h1M4 19h1M9 5h11M9 12h11M9 19h11',book:'M12 6Q6 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14',stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',check:'M3 12l6 6L21 5',print:'M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6zM17 11.5h1',minus:'M5 12h14',plus:'M5 12h14M12 5v14',compass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2 6-6 2 2-6Z',browse:'M5 3h15v18H5zM2 6h5M2 12h5M2 18h5M11 8h5M11 12h5',expand:'M3 8V3h5 M16 3h5v5M3 16v5h5M21 16v5h-5'};
const ic=(k,w=20)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const btn=(a,t,h,cls='',extra='')=>'<button data-act="'+a+'" aria-label="'+textSafe(t)+'" title="'+textSafe(t)+'" class="'+cls+'" '+extra+'>'+h+'</button>';
const icon=(a,t,k,w=20,c='',extra='')=>btn(a,t,ic(k,w),'ico '+c,extra);
function get(k,d){try{return JSON.parse(localStorage['critique-pad.'+k])??d}catch{return d}}
function set(k,v){try{localStorage['critique-pad.'+k]=JSON.stringify(v)}catch{}}
const flow=$('#flow'),tools=$('#tools');
const themes=[tr('Позиция','Position'),tr('Модель явления','Model'),tr('Следствия','Implications')];
const tabs=[
 [[tr('Обоснование','Justification'),[0]],[tr('Сопоставления','Comparisons'),[13]]],
 [[tr('Тезисы','Theses'),[1]],[tr('Концепции','Concepts'),[2]],[tr('Проверка','Tests'),[14]],[tr('Работы','Works'),[15]]],
 [[tr('Мир','World'),[3,4,5]],[tr('Человек','Person'),[6,7,8,9]],[tr('Познание','Knowledge'),[10,11]],[tr('Общество','Society'),[12]]]
];
const slot=s=>tabs.findIndex(topic=>topic.some(([,ss])=>ss.includes(s)));
const idx=s=>tabs[slot(s)].findIndex(([,ss])=>ss.includes(s));
const subgroups=s=>tabs[slot(s)][idx(s)][1];
const total=ss=>ss.reduce((a,j)=>a+groups[j].length,0);
const amount=n=>english?n+(n===1?' objection':' objections'):count(n,'возражение','возражения','возражений');
const cover=$('#jacket'),mobileLayout=matchMedia('(max-width:760px)');
let marks=new Set(get('marks',[])),size=get('size',18),sec=0,opened=null,popped='',term='',savedY=null;
const memory=[0,1,3];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let folding=null;
function saveBtn(q){
 const t=marks.has(q.id)?tr('Убрать из закладок','Remove bookmark'):tr('Добавить в закладки','Bookmark article');
 return icon('mark/'+q.id,t,'mark',19,'save','aria-pressed="'+marks.has(q.id)+'"')
}
function layout(){
 const ti=slot(sec);
 app.dataset.theme=ti;
 const tag=(label,n,a,cls,on)=>btn(a,label+' · '+amount(n),'<span>'+label+'</span><small>'+n+'</small>',cls,'aria-pressed="'+on+'"');
 $('#tabs').innerHTML=themes.map((t,j)=>tag(t,total(tabs[j].flatMap(a=>a[1])),'theme/'+j,'tab',ti===j)).join('');
 $('#sub').innerHTML=tabs[ti].map(([label,ss])=>tag(label,total(ss),'sub/'+ss[0],'subtab',ss.includes(sec))).join('');
}
function configureTools(){
 const book=ic('close',20);
 tools.innerHTML=btn('cover',tr('Закрыть каталог','Close catalog'),book+'<span>'+tr('Закрыть каталог','Close catalog')+'</span>','shut')+
 btn('closeArticle',tr('Свернуть статью','Collapse article'),ic('up',15)+tr('Свернуть','Collapse'),'pinClose','hidden')+
 '<div class="icons">'+icon('search',tr('Искать по всем статьям','Search all articles'),'search',19)+
 btn('marks',tr('Закладки','Bookmarks'),ic('mark',18)+'<i '+(marks.size?'':'hidden')+'></i>','ico marks')+
 btn('size/-1',tr('Уменьшить текст','Decrease text size'),'−','ico reader-symbol')+btn('type',tr('Настройки чтения','Reading settings'),'A','ico reader-symbol')+btn('size/1',tr('Увеличить текст','Increase text size'),'+','ico reader-symbol')+btn('togglePaper',tr('Сменить тему','Toggle theme'),'◐','ico reader-symbol')+'</div>';
 const attach=()=>{(mobileLayout.matches?$('.sheet'):$('.bar')).append(tools);refresh()};
 attach();mobileLayout.addEventListener('change',attach)
}
function code(q){return '<span class="code">CR-'+q.id+'</span>'}
function question(q){
 return '<section class="question" id="q'+q.id+'"><h2><button class="qhead" data-act="q/'+q.id+'" aria-expanded="false" aria-controls="a'+q.id+'">'+code(q)+'<span class="qt">'+titleHTML(q.t)+'</span><span class="pm">'+ic('plus',19)+'</span></button></h2><div class="fold" id="a'+q.id+'" hidden></div></section>'
}
function rows(s){return groups[s].map(question).join('')}
function groupLabel(s){
 const name=titleHTML(sections[s]),n=groups[s].length;
 return '<h2 class="groupLabel"><span>'+name+'</span><small title="'+amount(n)+'">'+n+'</small></h2>'
}
function contents(){
 const ss=subgroups(sec);
 flow.innerHTML=ss.map(s=>'<div class="chapter" data-s="'+s+'">'+(ss.length>1?groupLabel(s):'')+rows(s)+'</div>').join('');
}
function article(q){
 const txt=document.createElement('div');txt.innerHTML=q.body;
 txt.children[0].className='abstract';txt.children[0].querySelector('strong').textContent=tr('Аннотация','Abstract');
 txt.children[1].className='keywords';
 txt.querySelectorAll('h3').forEach((el,i)=>{
  el.id='head'+i;
  if(el.textContent===tr('Заключение','Conclusion'))el.className='conclusion';
  if(el.textContent.startsWith(tr('Источники','Sources')))el.className='sources'
 });
 txt.querySelectorAll('table').forEach(t=>{const box=document.createElement('div');box.className='tableBox';box.tabIndex=0;t.before(box);box.append(t)});
 txt.querySelectorAll('a[href^="https://"],a[href^="http://"]').forEach(a=>{
  if(new URL(a.href).origin==='https://prostostone.github.io'){a.removeAttribute('target');a.removeAttribute('rel')}
  else{a.rel='noopener noreferrer';a.target='_blank'}
 });
 txt.querySelectorAll('a[href^="#cr-"]').forEach(a=>{const id=a.hash.substring(4);a.dataset.ref=id;a.title=byId.get(id).t;a.href='#list/cr-'+id});
 return '<article aria-labelledby="title'+q.id+'"><div class="meta">'+code(q)+'<i></i>'+ic('clock',14)+'<span>'+q.minutes+tr(' мин чтения',' min read')+'</span>'+saveBtn(q)+'</div><nav class="quick" aria-label="'+tr('По статье','Article navigation')+'">'+btn('outline',tr('Содержание статьи','Article contents'),tr('Содержание','Contents'))+btn('jump/end',tr('К заключению','Go to conclusion'),tr('Заключение','Conclusion'))+btn('jump/refs',tr('К литературе','Go to references'),tr('Литература','References'))+'</nav><div class="prose">'+txt.innerHTML+'</div><div class="end">'+btn('closeArticle',tr('Свернуть статью','Collapse article'),ic('up',16)+tr('Свернуть статью','Collapse article'))+saveBtn(q)+'</div></article>'
}
const rect=el=>el.getBoundingClientRect();
const offset=el=>rect(el).top-rect(flow).top;
function adjust(el,where=0){if(el)flow.scrollTop+=offset(el)-where}
const active=()=>opened&&$('#q'+opened);
function refresh(){
 const item=active();
 const y=item?offset(item):0,h=item?item.offsetHeight:0,show=!!(item&&y<flow.clientHeight-5&&y+h>0);
 const el=$('.pinClose');
 if(el&&el.hidden===show)el.hidden=!show;
 tools.classList.toggle('hasOpen',show);
 $('.bar').style.setProperty('--pos',show?Math.min(100,Math.max(0,(-y/(Math.max(1,h-flow.clientHeight)))*100))+'%':'0%');
}
function clearMotion(){if(folding){folding();folding=null}}
function slide(el,expand,done){
 clearMotion();
 const max=Math.min(flow.clientHeight+30,el.scrollHeight);
 if(reduced.matches||!el.animate||max<2){done();return}
 const off={height:'0px',opacity:.1},on={height:max+'px',opacity:1};
 const a=el.animate(expand?[off,on]:[on,off],{duration:expand?225:176,easing:'cubic-bezier(.22,.62,.27,1)',fill:'both'});
 function finish(){if(folding!==finish)return;folding=null;a.onfinish=null;a.cancel();done();refresh()}
 folding=finish;a.onfinish=finish;
}
function populate(id,animate){
 const q=byId.get(id),item=$('#q'+id),head=item.querySelector('.qhead'),body=item.querySelector('.fold');
 opened=id;sec=q.s;memory[slot(sec)]=sec;
 item.classList.add('reading');head.setAttribute('aria-expanded','true');head.querySelector('.qt').id='title'+id;head.querySelector('.pm').innerHTML=ic('minus',20);
 body.innerHTML=article(q);body.hidden=false;
 flow.classList.add('inArticle');
 if(animate)slide(body,true,()=>{if(offset(item)>flow.clientHeight*.49)adjust(item)})
}
function unmount(animate=false,returnTo=null){
 clearMotion();
 const row=active();if(!row)return;
 const head=row.querySelector('.qhead'),fold=row.querySelector('.fold');
 const place=returnTo??offset(row);
 opened=null;
 row.classList.remove('reading');head.setAttribute('aria-expanded','false');head.querySelector('.pm').innerHTML=ic('plus',19);
 flow.classList.remove('inArticle');
 function clear(){fold.hidden=true;fold.innerHTML='';adjust(row,place)}
 if(animate){adjust(row,place);slide(fold,false,clear)}
 else{fold.hidden=true;fold.innerHTML=''}
}
const switcher=$('.topline .lang'),coverSwitcher=$('#jacket>.lang');
function title(){
 const target=opened?'cr-'+opened:'section-'+letter(sec);
 switcher.hash='list/'+target;
 const side=rear?'back-cover':'cover';
 coverSwitcher.hash=side+(opened||sec?'/'+target:'');
 const base=tr('Каталог критики','Catalog of Criticism');
 document.title=onCover?base+tr(' - Монофеноменализм и «Модель явления»',' - Monophenomenalism and the Model of the Phenomenon'):opened?byId.get(opened).t+' - '+base:base+' · '+themes[slot(sec)]
}
function snapshot(){return {s:sec,id:opened,y:flow.scrollTop,back:savedY}}
function record(replace){
 const hash=onCover?(rear?'#back-cover':'#cover'):'#list/'+(opened?'cr-'+opened:'section-'+letter(sec));
 try{history[replace?'replaceState':'pushState']({...snapshot(),mfCatalogDepth:(history.state?.mfCatalogDepth||0)+(replace?0:1)},'',hash);if(!replace)window.dispatchEvent(new Event('mf-catalog-step'))}catch{}
 title()
}
function rerender(s,id=null,pos=null){
 clearMotion();sec=s;opened=null;savedY=null;
 memory[slot(s)]=s;flow.classList.remove('inArticle');
 layout();contents();flow.scrollTop=0;
 if(id){populate(id,false);adjust(active())}
 if(pos!==null)flow.scrollTop=pos;
 refresh();title()
}
function showQuestion(id){
 clearMotion();if(id===opened){collapse();return}
 record(true);
 let row=$('#q'+id),was=offset(row);
 if(opened){unmount();adjust(row,was)}
 const before=offset(row);savedY=before>=0&&before<flow.clientHeight-34?before:0;
 populate(id,true);
 const wanted=before<0||before>flow.clientHeight*.38?0:before;
 const dy=offset(row)-wanted;
 if(Math.abs(dy)>1){
   if(flow.scrollHeight-flow.scrollTop-flow.clientHeight<dy-1){
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
       if(opened===id)flow.scrollBy({top:offset(row)-wanted,behavior:reduced.matches?'instant':'smooth'})
     }))
   }else flow.scrollBy({top:dy,behavior:reduced.matches?'instant':'smooth'});
 }
 else adjust(row,wanted);
 record(false);refresh()
}
function collapse(){
 if(!opened)return;
 const item=active(),head=item.querySelector('.qhead');
 let where=savedY??0;
 if(where>flow.clientHeight*.73)where=10;
 head.focus({preventScroll:true});unmount(true,where);
 savedY=null;record(true);
}
function sectionNav(s){
 clearMotion();record(true);
 
 rerender(s);
 record(false)
}
function follow(id){
 if(!byId.has(id))return;
 if(modal.open)modal.close();
 record(true);rerender(byId.get(id).s,id);
 record(false);active().querySelector('button').focus({preventScroll:true})
}
let rear=false,onCover=true,travelling=false,turns=[];
const back=document.createElement('section');
back.className='rear-panel';
back.setAttribute('aria-label',tr('Задняя обложка','Back cover'));
const footerLinks=$('.catalog-footer-tail');
const groupsOnBack=Array.from(footerLinks.querySelectorAll('.es-footer-group'),nav=>{
 const group=document.createElement('nav');
 const label=nav.querySelector('.es-footer-label').textContent;
 group.setAttribute('aria-label',label);
 const heading=document.createElement('h3');
 heading.textContent=label;
 group.append(heading,...Array.from(nav.querySelectorAll('a'),a=>a.cloneNode(true)));
 return group
});
groupsOnBack[0].append(footerLinks.querySelector('.es-footer-tools-links a').cloneNode(true));
back.innerHTML='<h2>'+tr('Каталог критики','Catalog of Criticism')+'</h2>';
back.append(...groupsOnBack);
const backActions=document.createElement('div');
backActions.className='rear-actions';
backActions.innerHTML=btn('uncover',tr('Продолжить чтение','Resume reading'),tr('Продолжить чтение','Resume reading'),'resume')+
 btn('front',tr('Лицевая обложка','Front cover'),tr('Лицевая обложка','Front cover'));
back.append(backActions);
$('.board').append(back);
function displaySide(value){
 rear=value;
 cover.classList.toggle('rear',rear);
 back.hidden=!rear;
}
function finishCover(){
 for(let a of turns)a.cancel();
 turns=[];travelling=false;cover.hidden=!onCover;
 root.dataset.cover=onCover?'yes':'no';
 app.inert=onCover;cover.inert=!onCover;
 if(onCover){
  cover.scrollTop=0;
  $('#uncover').setAttribute('aria-label',opened||flow.scrollTop>24?tr('Продолжить чтение','Resume reading'):tr('Открыть каталог','Open catalog'));
  ;(rear?back.querySelector('.resume'):$('#uncover')).focus({preventScroll:true})
 }else{
  refresh();flow.focus({preventScroll:true})
 }
 title()
}
function showCover(closing){
 if(closing===onCover||travelling)return;
 if(modal.open)modal.close();
 clearMotion();
 flow.scrollTo({top:flow.scrollTop,behavior:'instant'});
 record(true);if(closing)displaySide(true);onCover=closing;
 record(false);
 if(reduced.matches||!cover.animate){finishCover();return}
 travelling=true;
 cover.hidden=false;root.dataset.cover='turning';
 if(closing)cover.scrollTop=0;
 app.inert=true;cover.inert=true;
 const paper=rect(app),book=rect($('.volume'));
 const scale='translate('+(book.left+book.width/2-paper.left-paper.width/2)+'px,'+(book.top+book.height/2-paper.top-paper.height/2)+'px) scale('+(book.width/paper.width)+','+(book.height/paper.height)+')';
 const options={duration:closing?495:565,fill:'both',easing:'cubic-bezier(.44,.07,.17,1)',direction:closing?'reverse':'normal'};
 const move=(el,frames)=>{const a=el.animate(frames,options);turns.push(a);return a};
 move(app,[{transform:scale,opacity:0},{transform:scale,opacity:1,offset:.24},{transform:'none',opacity:1}]);
 const angle=rear?1:-1;
 move($('.board'),[{transform:'rotateY(0)'},{transform:'rotateY('+(angle*48)+'deg)',offset:.42},{transform:'rotateY('+(angle*103)+'deg) translateZ(2px)',offset:.86},{transform:'rotateY('+(angle*112)+'deg)'}]);
 move($('.volume'),[{transform:'translateX(-.35%)'},{transform:'translateX(-.35%)',offset:.19},{transform:'translateX('+(rear?16:-16)+'%)'}]);
 for(let el of [$('.leaves'),$('.ribbon')])move(el,[{opacity:1},{opacity:1,offset:.12},{opacity:0,offset:.4},{opacity:0}]);
 move(cover,[{opacity:1},{opacity:1,offset:.53},{opacity:0,offset:.88},{opacity:0}]).onfinish=finishCover
}
function boot(){
 if(modal.open)modal.close();
 // A language link on either cover carries the selected article or section.
 const route=location.hash.match(/^#(?:(list|cover|back-cover)\/)?(cr|section)-(\d+)$/);
 const state=history.state;
 displaySide(location.hash==='#back-cover'||route?.[1]==='back-cover');
 onCover=!route||route[1]==='cover'||route[1]==='back-cover';
 const id=route?(route[2]==='cr'&&byId.has(route[3])?route[3]:null):byId.has(state?.id)?state.id:null;
 const index=id?byId.get(id).s:route&&route[2]==='section'?Number(route[3])-1:state?.s;
 const s=sections[index]?index:0;
 rerender(s,id,state?.y??null);savedY=state?.back??null;
 if(route&&!id&&!state)adjust($('[data-s="'+s+'"]'));
 finishCover()
}
function jump(to){
 modal.close();
 const target=$(to==='end'?'.conclusion':to==='refs'?'.sources':to==='start'?'.abstract':'#head'+to);
 if(target){clearMotion();adjust(target,14);target.tabIndex=-1;target.focus({preventScroll:true});refresh()}
}
function panel(key,title,html){
 popped=key;modal.className=key;
 modal.innerHTML='<header><h2 id="modalHeading">'+textSafe(title)+'</h2>'+icon('dismiss',tr('Закрыть','Close'),'close')+'</header>'+html;
 if(!modal.open)modal.showModal()
}
function outline(){
 const headings=$$('.prose h3').map(el=>el.textContent);
 const links=[tr('Аннотация','Abstract'),...headings].map((t,j)=>btn('jump/'+(j?j-1:'start'),t,titleHTML(t),'toc')).join('');
 panel('outline',tr('Содержание статьи','Article contents'),'<div class="scroll">'+links+translationNote+'</div>')
}
const norm=v=>v.toLowerCase().replaceAll('ё','е').replace(/[«»"“”.,;:!?()]/g,' ').replace(/\s+/g,' ').trim();
function find(val){
 const k=norm(val),id=k.match(/^(?:[cс][rр][\s–-]*)?(\d{1,3})$/);
 if(id&&byId.has(id[1].padStart(3,'0')))return [byId.get(id[1].padStart(3,'0'))];
 if(!k)return db;
 const tokens=k.split(' ');
 return db.map(q=>{
 if(!q.idx)q.idx=[q.t,q.body.split('</p>')[1],q.section,q.body].map(t=>norm(t.replace(/<[^>]+>/g,' ')));
 let n=0;
 for(let tok of tokens){let i=q.idx.findIndex(v=>v.includes(tok));if(i<0)return null;n+=i}
 return {q,n}
 }).filter(Boolean).sort((a,b)=>a.n-b.n).map(v=>v.q)
}
function results(){
 const found=popped==='search'?find(term):db.filter(q=>marks.has(q.id));
 $('#number').textContent=english?found.length+(found.length===1?' question':' questions'):count(found.length,'вопрос','вопроса','вопросов');
 let list=$('#matches');
 list.innerHTML=found.length?found.map(q=>'<div class="result">'+btn('follow/'+q.id,q.t,'<span>CR-'+q.id+' · '+textSafe(q.section)+'</span>'+titleHTML(q.t),'hit')+saveBtn(q)+'</div>').join(''):'<p class="empty">'+(popped==='search'?tr('Совпадений нет. Попробуйте другое слово или номер статьи.','No matches. Try another word or article number.'):tr('Здесь появятся статьи, которые вы отметите закладкой.','Articles you bookmark will appear here.'))+'</p>';
 list.scrollTop=0
}
function search(which){
 term='';
 panel(which,which==='search'?tr('Поиск по всем статьям','Search all articles'):tr('Закладки','Bookmarks'),(which==='search'?'<label>'+ic('search',18)+'<input type="search" autocomplete="off" placeholder="'+tr('Тема, слово или CR-номер','Topic, word or CR number')+'" aria-label="'+tr('Поиск','Search')+'"></label>':'')+'<div id="number" aria-live="polite"></div><div class="scroll" id="matches"></div>');
 results();
 const input=$('dialog input');
 if(input){
  input.focus();input.oninput=()=>{term=input.value;results()};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('.hit')?.click()}}
 }
}
let readerFont=get('readerFont','book'),readerSpacing=get('readerSpacing','normal'),readerTheme=get('readerTheme','light');
let siteTheme=get('siteTheme','light');
function applyReader(){root.dataset.siteTheme=siteTheme;root.dataset.readerFont=readerFont;root.dataset.readerSpacing=readerSpacing;root.dataset.readerTheme=readerTheme}
applyReader();
function readerOptions(){return '<div class="reader-options">'+[['font/book',tr('Книжный','Book')],['font/serif',tr('С засечками','Serif')],['font/sans',tr('Без засечек','Sans')],['spacing/compact',tr('Плотный','Compact')],['spacing/normal',tr('Обычный','Normal')],['spacing/wide',tr('Свободный','Wide')],['paper/light',tr('Светлая','Light')],['paper/sepia',tr('Сепия','Sepia')],['paper/dark',tr('Тёмная','Dark')]].map(([a,t])=>btn(a,t,t,'reader-choice','aria-pressed="'+[readerFont,readerSpacing,readerTheme].includes(a.split('/')[1])+'"')).join('')+'</div>'}
function settings(){
 panel('settings',tr('Настройки чтения','Reading settings'),readerOptions()+'<div class="sizeSetting">'+icon('size/-1',tr('Уменьшить','Decrease'),'minus',19,'',size<=15?'disabled':'')+'<span>'+size+' px</span>'+icon('size/1',tr('Увеличить','Increase'),'plus',19,'',size>=25?'disabled':'')+'</div><p class="sample">'+tr('Всё, что есть, есть явление. Явление одно.','All that exists is the phenomenon. The phenomenon is one.')+'</p>'+btn('size/0',tr('По умолчанию','Reset to default'),tr('По умолчанию','Reset to default'),'restore'))
}
function resizeText(delta){
 const el=$$('.prose>*').find(n=>offset(n)+n.offsetHeight>60);
 const y=el?offset(el):0;
 size=delta?Math.min(25,Math.max(15,size+delta)):18;set('size',size);
 root.style.setProperty('--ratio',size/18);
 if(el)adjust(el,y);
 if(modal.open)settings();refresh()
}
function action(s){
 const [a,k]=s.split('/');
 switch(a){
  case 'q':showQuestion(k);break;
  case 'closeArticle':collapse();break;
  case 'theme':sectionNav(memory[+k]);break;
  case 'sub':sectionNav(+k);break;
  case 'front':displaySide(false);record(false);finishCover();break;
  case 'cover':showCover(true);break;
  case 'uncover':showCover(false);break;
  case 'outline':outline();break;
  case 'jump':jump(k);break;
  case 'type':settings();break;
  case 'size':resizeText(+k);break;
  case 'font':readerFont=k;set('readerFont',k);applyReader();settings();break;
  case 'spacing':readerSpacing=k;set('readerSpacing',k);applyReader();settings();break;
  case 'togglePaper':siteTheme=siteTheme==='dark'?'light':'dark';readerTheme=siteTheme;set('siteTheme',siteTheme);set('readerTheme',readerTheme);applyReader();break;
  case 'paper':readerTheme=k;set('readerTheme',k);applyReader();settings();break;
  case 'search':case 'marks':search(a);break;
  case 'mark':{
    marks.has(k)?marks.delete(k):marks.add(k);set('marks',[...marks]);
    $$('[data-act="mark/'+k+'"]').forEach(el=>{el.outerHTML=saveBtn(byId.get(k))});
    $('.marks i').hidden=!marks.size;
    if(modal.open&&popped==='marks')results();
    break;
  }
  case 'dismiss':modal.close();break;
  case 'follow':follow(k);break;
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]'),a=e.target.closest('a[data-ref]');
 if(a){if(e.ctrlKey||e.shiftKey||e.metaKey)return;e.preventDefault();follow(a.dataset.ref);return}
 if(b){action(b.dataset.act);return}
 if(e.target===modal){const r=rect(modal);if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)modal.close()}
});
document.addEventListener('keydown',e=>{
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey)return;
 if(onCover){if(rear&&e.key==='Escape'){showCover(false);return}if(!e.target.closest('button,a')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();showCover(false)}return}
 if(e.key==='/'){e.preventDefault();search('search');return}
 if(e.key==='Escape'){opened?collapse():showCover(true);return}
 if(!e.target.closest('button,a,.tableBox')&&['PageDown','PageUp','End','Home',' '].includes(e.key)){
  e.preventDefault();flow.scrollBy({top:e.key==='Home'?-flow.scrollHeight:e.key==='End'?flow.scrollHeight:flow.clientHeight*.86*(e.key==='PageUp'||e.shiftKey?-1:1)})
 }
});
flow.addEventListener('scroll',refresh,{passive:true});
history.scrollRestoration='manual';
root.style.setProperty('--ratio',size/18);$('#nameplate').innerHTML='<span>'+tr('Закрыть каталог','Close catalog')+'</span><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>';$('#nameplate').setAttribute('aria-label',tr('Закрыть каталог','Close catalog'));$('#nameplate').title=tr('Закрыть каталог','Close catalog');
$('#nameplate').style.setProperty('font-family','var(--sans)','important');
$('#nameplate').style.setProperty('font-weight','700','important');
const projectsLink=document.createElement('a');
projectsLink.className='all-projects';
projectsLink.href=tr('https://prostostone.github.io/','https://prostostone.github.io/en/');
projectsLink.textContent=tr('Все проекты','All projects');
$('.topline .lang').before(projectsLink);
configureTools();
window.addEventListener('popstate',boot);window.addEventListener('resize',refresh);
boot();
const ecosystemFooter=$('#corpus>.catalog-footer-tail');
if(ecosystemFooter){ecosystemFooter.querySelector('.es-footer-to-top').setAttribute('href','#cover');cover.append(ecosystemFooter)}
if(!shell.dataset.corpusSource)shell.remove();
if(queuedOpen&&onCover)showCover(false);
document.fonts.ready.then(()=>{if(opened&&savedY===null&&!history.state?.y)adjust(active());refresh()});


// Shared contextual return, loaded after initial catalog routing.
{const script=document.createElement('script');script.src='https://prostostone.github.io/portal-return.js?v=objections-20261228-4';document.head.append(script);}

})().catch(error=>{document.documentElement.classList.remove('js');console.error('Catalogue unavailable; showing the static catalogue.',error)});
