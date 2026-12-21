'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const SpaceJumper=require('../engine.js'),I18n=require('../i18n.js');
function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
function element(){
 return {
  textContent:'',innerHTML:'',hidden:false,open:false,disabled:false,children:[],
  style:{setProperty(){}},classList:{toggle(){}},
  setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},
  append(n){this.children.push(n);},addEventListener(){},focus(){},
  getContext(){return {};},showModal(){this.open=true;},replaceChildren(){this.children=[];}
 };
}
function setup({browser='ru-RU',language='en',offline=false}={}){
 const init=deferred(),cloud=deferred(),nodes={},events={},domEvents={},calls=[];
 const get=id=>nodes[id]??=element();
 const document={
  hidden:false,documentElement:element(),getElementById:get,
  querySelectorAll:()=>[],querySelector:()=>null,createElement:element,
  addEventListener:(type,callback)=>{domEvents[type]=callback;}
 };
 const scope={
  document,navigator:{language:browser},SpaceJumper,I18n,URLSearchParams,
  console:{warn(){}},matchMedia:()=>({matches:false}),
  localStorage:{getItem:()=>null,setItem(){}},
  addEventListener(){},requestAnimationFrame(){},
  setTimeout,clearTimeout
 };
 scope.window=scope;
 if(!offline)scope.YaGames={init:()=>init.promise};
 const sdk={
  environment:{i18n:{lang:language}},
  on:(type,callback)=>{events[type]=callback;},
  getPlayer:async()=>({getData:()=>cloud.promise}),
  features:{
   LoadingAPI:{ready:()=>calls.push(['ready',document.documentElement.lang,get('card').innerHTML,get('settings').disabled])},
   GameplayAPI:{start:()=>calls.push(['start']),stop:()=>calls.push(['stop'])}
  }
 };
 vm.runInNewContext(fs.readFileSync('platform.js','utf8')+'\n'+fs.readFileSync('app.js','utf8')+
  '\nthis.app={bootPromise,start,beginRun,pause,resume,openSettings,getState:()=>state,getLang:()=>lang};',scope);
 return {app:scope.app,platform:scope.Platform,document,events,domEvents,calls,get,init,cloud,sdk};
}
async function initialized(options){
 const h=setup(options);
 h.init.resolve(h.sdk);h.cloud.resolve({});
 await h.app.bootPromise;
 return h;
}
test('SDK path is root-relative and loaded before application scripts',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/<script src="\/sdk\.js"><\/script>/);
 assert.ok(html.indexOf('src="/sdk.js"')<html.indexOf('src="platform.js"'));
 assert.ok(html.indexOf('src="vk-bridge-loader.js"')<html.indexOf('src="platform.js"'));
 assert.ok(html.indexOf('src="platform.js"')<html.indexOf('src="app.js"'));
});
test('slow SDK and cloud keep gameplay locked; platform language precedes Game Ready',async()=>{
 const h=setup();
 assert.equal(h.app.getState(),'loading');assert.equal(h.get('settings').disabled,true);
 h.app.start();await h.app.beginRun();h.app.openSettings();
 assert.equal(h.app.getState(),'loading');assert.equal(h.get('config').open,false);
 h.init.resolve(h.sdk);
 for(let i=0;i<12;i++)await Promise.resolve();
 assert.equal(h.app.getLang(),'en');assert.equal(h.app.getState(),'loading');
 assert.equal(h.calls.length,0);
 h.cloud.resolve({best:123});
 await h.app.bootPromise;
 assert.equal(h.app.getState(),'menu');assert.equal(h.get('best').textContent,'00123');
 assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'ready');assert.equal(h.calls[0][1],'en');
 assert.match(h.calls[0][2],/Your next jump/);assert.equal(h.calls[0][3],false);
 h.app.start();assert.equal(h.app.getState(),'playing');
 assert.equal(h.calls[1][0],'start');
});
test('SDK Russian overrides English browser; standalone fallback uses browser language',async()=>{
 const h=await initialized({browser:'en-US',language:'ru'});
 assert.equal(h.app.getLang(),'ru');assert.match(h.get('card').innerHTML,/Следующий прыжок/);
 const local=setup({browser:'en-US',offline:true});await local.app.bootPromise;
 assert.equal(local.app.getLang(),'en');assert.equal(local.app.getState(),'menu');
 local.app.start();assert.equal(local.app.getState(),'playing');
});
test('platform pause blocks all manual resume/start paths until SDK resume',async()=>{
 const h=await initialized();
 h.app.start();h.events.game_api_pause();assert.equal(h.app.getState(),'paused');
 h.app.resume();h.app.start();await h.app.beginRun();h.get('pause').onclick();
 assert.equal(h.app.getState(),'paused');assert.equal(h.platform.pausedByPlatform,true);
 assert.deepEqual(h.calls.map(c=>c[0]),['ready','start','stop']);
 h.events.game_api_resume();assert.equal(h.app.getState(),'playing');
 h.events.game_api_resume();
 assert.deepEqual(h.calls.map(c=>c[0]),['ready','start','stop','start']);
});
test('SDK resume while hidden waits for visibility, but never cancels a manual pause',async()=>{
 const h=await initialized();
 h.app.start();h.events.game_api_pause();
 h.document.hidden=true;h.events.game_api_resume();
 assert.equal(h.app.getState(),'paused');
 h.document.hidden=false;h.domEvents.visibilitychange();assert.equal(h.app.getState(),'playing');
 h.app.pause();h.events.game_api_pause();h.events.game_api_resume();
 assert.equal(h.app.getState(),'paused');
});
test('platform pause during startup prevents a run until platform resume',async()=>{
 const h=setup();h.init.resolve(h.sdk);
 for(let i=0;i<12;i++)await Promise.resolve();
 h.events.game_api_pause();h.cloud.resolve({});await h.app.bootPromise;
 h.app.start();await h.app.beginRun();assert.equal(h.app.getState(),'menu');
 h.events.game_api_resume();assert.equal(h.app.getState(),'menu');
 h.app.start();assert.equal(h.app.getState(),'playing');
});
