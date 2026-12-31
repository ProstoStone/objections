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
