'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function setup({vk=false,yandex=false}={}){
 const calls=[],events={},store={},scope={
  console:{warn(){}},navigator:{language:'en-US'},
  location:{search:vk?'?vk_app_id=123&vk_platform=desktop_web&vk_language=ru':''},
  URLSearchParams,setTimeout,clearTimeout,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}}
 };
 scope.window=scope;
 if(vk)scope.vkBridge={
  send:async(type,data)=>{
   calls.push([type,data]);
   if(type==='VKWebAppStorageGet')return {keys:data.keys.map(key=>({key,value:store[key]||''}))};
   if(type==='VKWebAppStorageSet')store[data.key]=data.value;
   if(type==='VKWebAppCheckNativeAds'||type==='VKWebAppShowNativeAds')return {result:true};
   return {};
  },
  subscribe:fn=>events.callback=fn
 };
 if(yandex)scope.YaGames={init:async()=>({
  environment:{i18n:{lang:'en'}},on:(name,fn)=>events[name]=fn,
  getPlayer:async()=>({getData:async()=>({best:8}),setData:async()=>{},setStats:async()=>{},isAuthorized:()=>true}),
  features:{LoadingAPI:{ready:()=>calls.push(['ready'])},GameplayAPI:{start:()=>calls.push(['start']),stop:()=>calls.push(['stop'])}},
  adv:{showFullscreenAdv:({onClose})=>onClose(true)}
 })};
 vm.runInNewContext(fs.readFileSync('platform.js','utf8'),scope);
 return {p:scope.Platform,calls,events,store};
}
test('standalone platform retains local game data without remote SDK',async()=>{
 const {p}=setup();await p.init();
 assert.equal(p.name,'local');assert.equal(p.available,false);
 assert.equal(await p.save({best:45,settings:{music:12}}),true);
 assert.equal((await p.load(['best','settings'])).best,45);
});
test('VK launch initializes bridge and roundtrips cloud record and settings',async()=>{
 const {p,calls,events}=setup({vk:true});await p.init();
 assert.equal(p.name,'vk');assert.equal(p.lang(),'ru');assert.equal(p.available,true);
 assert.equal(await p.save({best:31,settings:{music:7}}),true);
 const data=await p.load(['best','settings']);
 assert.equal(data.best,31);assert.equal(data.settings.music,7);
 assert.equal(await p.showFullscreenAd(),true);
 assert.equal(calls[0][0],'VKWebAppInit');
 assert.equal(calls.at(-1)[1].ad_format,'interstitial');
 let paused=0,resumed=0;p.onPause(()=>paused++);p.onResume(()=>resumed++);
 events.callback({detail:{type:'VKWebAppViewHide'}});
 assert.equal(p.pausedByPlatform,true);assert.equal(paused,1);
 events.callback({detail:{type:'VKWebAppViewRestore'}});
 assert.equal(resumed,1);assert.equal(p.pausedByPlatform,false);
});
test('Yandex preserves its existing SDK lifecycle',async()=>{
 const {p,calls,events}=setup({yandex:true});await p.init();
 assert.equal(p.name,'yandex');
 assert.equal((await p.load(['best'])).best,8);
 p.ready();p.gameplayStart();p.gameplayStop();
 assert.deepEqual(calls.map(x=>x[0]),['ready','start','stop']);
 assert.equal(await p.showFullscreenAd(),true);
 let pauses=0;p.onPause(()=>pauses++);
 events.game_api_pause();assert.equal(pauses,1);
});
