/* Exercise the actual async source-loader prefix with a minimal fake DOM. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..');
const script=fs.readFileSync(path.join(ROOT,'catalog.js'),'utf8');
const cut=script.indexOf('const $=s=>');
assert(cut>0,'loader boundary missing');
const probe=script.slice(0,cut)+
  'globalThis.loaded={sourceCorpus,queuedOpen};\n'+
  script.slice(script.lastIndexOf('})().catch('));
assert(script.includes("const db=Array.from(sourceCorpus.querySelectorAll('details')).map"));
assert(script.includes('boot();\nconst ecosystemFooter'));
assert(script.includes('if(queuedOpen&&onCover)showCover(false)'));
const rows=Array.from({length:204},(_,j)=>({id:'cr-'+String(j+1).padStart(3,'0')}));
function target(){
 const handlers=new Map(),attrs=new Map();
 return {handlers,attrs,
   addEventListener:(kind,cb)=>handlers.set(kind,cb),
   removeEventListener:(kind,cb)=>{if(handlers.get(kind)===cb)handlers.delete(kind)},
   setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)
 };
}
async function run(lang,opts={}){
 const existing=target(),jacket=target(),open=target(),document=target();
 let removed=false,fetches=0,errors=0,clicks=0;
 Object.assign(existing,{dataset:opts.inline?{}:{corpusSource:opts.badPath?'other.html':'corpus.html'},querySelectorAll:()=>rows});
 const source={querySelectorAll:()=>opts.missingId?rows.slice(1):rows};
 const parsed={
   documentElement:{lang:opts.badLang?'und':lang,dataset:{catalogueSource:opts.badMarker?'0':'1'}},
   querySelector:s=>s==='#corpus'?(opts.noCorpus?null:source):(opts.noRobots?null:{})
 };
 Object.assign(document,{documentElement:{lang,classList:{remove:c=>{assert.equal(c,'js');removed=true}}},
 querySelector:s=>({'#corpus':existing,'#jacket':jacket,'#uncover':open}[s])});
 const context=vm.createContext({document,AbortController,setTimeout,clearTimeout,
   console:{error:()=>errors++},
   fetch:async (url,params)=>{
     fetches++;assert.equal(url,'corpus.html');assert(params.signal);
     if(opts.click){
       open.handlers.get('click')({preventDefault:()=>clicks++,stopImmediatePropagation:()=>{}});
     }
     if(opts.reject)throw Error('network');
     return {ok:!opts.notOk,text:async()=> 'source'};
   },
   DOMParser:class {parseFromString(s,type){assert.equal(s,'source');assert.equal(type,'text/html');return parsed}}
 });
 await vm.runInContext(probe,context);
 const failed=opts.badPath||opts.badLang||opts.badMarker||opts.noCorpus||opts.noRobots||opts.missingId||opts.reject||opts.notOk;
 assert.equal(removed,!!failed);assert.equal(errors,failed?1:0);
 assert.equal(open.handlers.size,0);assert.equal(document.handlers.size,0);assert.equal(jacket.attrs.size,0);
 if(failed)assert.equal(context.loaded,undefined);
 else{
   assert.equal(context.loaded.sourceCorpus,opts.inline?existing:source);
   assert.equal(context.loaded.queuedOpen,!!opts.click);
 }
 assert.equal(fetches,opts.inline||opts.badPath?0:1);
 assert.equal(clicks,opts.click?1:0);
}
(async()=>{
 for(const lang of ['ru','en']){
   await run(lang);await run(lang,{click:true});await run(lang,{inline:true});
   for(const key of ['badPath','badLang','badMarker','noCorpus','noRobots','missingId','reject','notOk'])await run(lang,{[key]:true});
 }
 console.log('22 loader scenarios passed (RU and EN success, queued click, inline source, invalid/failing fallback).')
})().catch(err=>{console.error(err);process.exitCode=1});

// Exercise the real title/boot routing without loading article bodies.
const titleCode=script.slice(script.indexOf('const switcher='),script.indexOf('function snapshot()'));
const bootCode=script.slice(script.indexOf('function boot(){'),script.indexOf('function jump('));
function testCoverRoute(hash,state,expected){
 const rows=new Map([['015',{s:1,t:'CR-015'}],['204',{s:2,t:'CR-204'}]]);
 const switcher={},coverSwitcher={};
 const context=vm.createContext({
   location:{hash},history:{state},document:{},modal:{open:false},
   $:s=>s==='.topline .lang'?switcher:s==='#jacket>.lang'?coverSwitcher:{},
   byId:rows,sections:['Position','Theses','Concepts'],
   themes:['Position','Model','Implications'],slot:s=>s,
   tr:(ru,en)=>en,letter:s=>String(s+1).padStart(2,'0'),
   sec:0,opened:null,rear:false,onCover:true,savedY:null,
   displaySide:value=>{context.rear=value},
   rerender:(s,id,y)=>{context.sec=s;context.opened=id;context.y=y},
   adjust:()=>{},finishCover:()=>vm.runInContext('title()',context)
 });
 vm.runInContext(titleCode+bootCode+';boot()',context);
 assert.deepEqual([context.onCover,context.rear,context.sec,context.opened,coverSwitcher.hash,switcher.hash],expected,hash);
}
testCoverRoute('#back-cover/cr-015',null,[true,true,1,'015','back-cover/cr-015','list/cr-015']);
testCoverRoute('#back-cover/cr-204',null,[true,true,2,'204','back-cover/cr-204','list/cr-204']);
testCoverRoute('#back-cover/section-03',null,[true,true,2,null,'back-cover/section-03','list/section-03']);
testCoverRoute('#back-cover',null,[true,true,0,null,'back-cover','list/section-01']);
testCoverRoute('#back-cover',{id:'015',s:1,y:28},[true,true,1,'015','back-cover/cr-015','list/cr-015']);
testCoverRoute('#cover/cr-015',null,[true,false,1,'015','cover/cr-015','list/cr-015']);
testCoverRoute('#cover',null,[true,false,0,null,'cover','list/section-01']);
testCoverRoute('#list/cr-015',null,[false,false,1,'015','cover/cr-015','list/cr-015']);
testCoverRoute('#cr-015',null,[false,false,1,'015','cover/cr-015','list/cr-015']);
testCoverRoute('#list/section-03',null,[false,false,2,null,'cover/section-03','list/section-03']);
testCoverRoute('#back-cover/cr-999',null,[true,true,0,null,'back-cover','list/section-01']);
console.log('11 cover and legacy route scenarios passed.');

// Exercise the exact link decoration used in notebook article(q).
const linkCodeStart=script.indexOf('txt.querySelectorAll(\'a[href^="https://"],a[href^="http://"]\')');
const linkCodeEnd=script.indexOf('txt.querySelectorAll(\'a[href^="#cr-"]\')',linkCodeStart);
assert(linkCodeStart>0&&linkCodeEnd>linkCodeStart);
const links=[
 {href:'https://prostostone.github.io/Monophenomenalism/model.html',target:'_blank',rel:'noopener noreferrer'},
 {href:'https://prostostone.github.io:443/map/'},
 {href:'https://github.com/ProstoStone/'},
 {href:'https://prostostone.github.io.example.com/'},
 {href:'http://prostostone.github.io/'},
].map(a=>({...a,removeAttribute(key){delete this[key]}}));
vm.runInNewContext(script.slice(linkCodeStart,linkCodeEnd),{URL,txt:{querySelectorAll:()=>links}});
for(const a of links.slice(0,2)){assert.equal(a.target,undefined);assert.equal(a.rel,undefined)}
for(const a of links.slice(2)){assert.equal(a.target,'_blank');assert.equal(a.rel,'noopener noreferrer')}
console.log('5 notebook link target scenarios passed.');

// Section shortcuts must focus the target, not reset the tab order to the article start.
const jumpCode=script.slice(script.indexOf('function jump(to){'),script.indexOf('function panel('));
for(const [to,selector] of [['end','.conclusion'],['refs','.sources'],['start','.abstract'],['0','#head0'],['6','#head6']]){
 const events=[];
 const target={focus:opts=>{assert.equal(target.tabIndex,-1);assert.equal(opts.preventScroll,true);events.push('focus')}};
 const context={modal:{close:()=>events.push('close')},$:s=>{assert.equal(s,selector);return target},
   clearMotion:()=>events.push('clear'),adjust:(el,offset)=>{assert.equal(el,target);assert.equal(offset,14);events.push('adjust')},
   flow:{focus:()=>assert.fail('must not focus the flow container')},refresh:()=>events.push('refresh')};
 vm.runInNewContext(jumpCode+';jump('+JSON.stringify(to)+')',context);
 assert.deepEqual(events,['close','clear','adjust','focus','refresh']);
}
console.log('5 section focus scenarios passed.');
