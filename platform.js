(function(global){
'use strict';
// One stable contract for Yandex Games, VK Mini Apps and standalone browsers.
let provider='local',ysdk=null,player=null,bridge=null;
let readySent=false,gameplayActive=false,pausedByPlatform=false;
const hooks={pause:null,resume:null};
const localKey='sj-platform-data';
function bounded(promise,ms=8000){
 let timer;
 return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('SDK timeout')),ms);})]).finally(()=>clearTimeout(timer));
}
const vkKeys=['best','settings','lastRun','stats'];
function isVKLaunch(){
 const params=new URLSearchParams(global.location?.search||'');
 return params.has('vk_app_id')&&params.has('vk_platform');
}
function pausePlatform(){
 if(pausedByPlatform)return;
 pausedByPlatform=true;hooks.pause?.();
}
function resumePlatform(){
 if(!pausedByPlatform)return;
 pausedByPlatform=false;hooks.resume?.();
}
function localRead(){
 try{return JSON.parse(global.localStorage?.getItem(localKey)||'{}')||{};}catch{return {};}
}
function localWrite(data){
 try{global.localStorage?.setItem(localKey,JSON.stringify({...localRead(),...data}));return true;}catch{return false;}
}
async function initYandex(){
 if(!global.YaGames)return false;
 try{
  ysdk=await global.YaGames.init();
  ysdk.on?.('game_api_pause',pausePlatform);
  ysdk.on?.('game_api_resume',resumePlatform);
  try{player=await ysdk.getPlayer();}catch(error){player=null;}
  provider='yandex';
  return true;
 }catch(error){console.warn('Yandex Games SDK init failed',error);return false;}
}
async function initVK(){
 if(!isVKLaunch())return false;
 if(global.vkBridgeReady)await global.vkBridgeReady;
 if(!global.vkBridge?.send)return false;
 const candidate=global.vkBridge;
 try{
  const result=await bounded(candidate.send('VKWebAppInit'));
  if(result?.result===false)return false;
  bridge=candidate;
  provider='vk';
  bridge.subscribe?.(event=>{
   const type=event?.detail?.type;
   if(type==='VKWebAppViewHide')pausePlatform();
   if(type==='VKWebAppViewRestore')resumePlatform();
  });
  return true;
 }catch(error){console.warn('VK Bridge init failed',error);return false;}
}
async function init(){
 if(isVKLaunch()){await initVK();return provider;}
 await initYandex();
 return provider;
}
function onPause(callback){hooks.pause=callback;}
function onResume(callback){hooks.resume=callback;}
function ready(){
 if(readySent)return;
 readySent=true;
 if(provider==='yandex'){
  try{ysdk.features?.LoadingAPI?.ready?.();}catch(error){console.warn('LoadingAPI.ready failed',error);}
 }
}
function gameplayStart(){
 if(!readySent||pausedByPlatform||gameplayActive)return;
 gameplayActive=true;
 if(provider==='yandex'){
  try{ysdk.features?.GameplayAPI?.start?.();}catch(error){console.warn('GameplayAPI.start failed',error);}
 }
}
function gameplayStop(){
 if(!gameplayActive)return;
 gameplayActive=false;
 if(provider==='yandex'){
  try{ysdk.features?.GameplayAPI?.stop?.();}catch(error){console.warn('GameplayAPI.stop failed',error);}
 }
}
function lang(){
 const params=new URLSearchParams(global.location?.search||'');
 const vkLanguage=params.get('vk_language');
 const raw=(provider==='yandex'&&ysdk?.environment?.i18n?.lang)||(provider==='vk'&&vkLanguage)||global.navigator?.language||'ru';
 return String(raw).slice(0,2).toLowerCase();
}
async function load(keys){
 if(provider==='yandex'){
  if(!player)return null;
  try{return await player.getData(keys);}catch(error){return null;}
 }
 if(provider==='vk'){
  try{
   const result=await bounded(bridge.send('VKWebAppStorageGet',{keys}));
   const values={};
   for(const entry of result?.keys||[]){
    if(!entry.value)continue;
    try{values[entry.key]=JSON.parse(entry.value);}catch(error){console.warn('Invalid VK storage value',entry.key);}
   }
   return values;
  }catch(error){return null;}
 }
 const saved=localRead(),data={};
 for(const key of keys)data[key]=saved[key];
 return data;
}
async function save(data){
 if(provider==='yandex'){
  if(!player)return false;
  try{await player.setData(data,true);return true;}catch(error){return false;}
 }
 if(provider==='vk'){
  try{
   // VK Bridge persists each key separately; JSON makes all game fields round-trip.
   const entries=Object.entries(data).filter(([key])=>vkKeys.includes(key));
   const results=await Promise.allSettled(entries.map(([key,value])=>bounded(bridge.send('VKWebAppStorageSet',{key,value:JSON.stringify(value)}))));
   return results.every(item=>item.status==='fulfilled'&&item.value?.result!==false);
  }catch(error){return false;}
 }
 return localWrite(data);
}
async function saveStats(stats){
 if(provider==='yandex'){
  if(!player)return false;
  try{await player.setStats(stats);return true;}catch(error){return false;}
 }
 return save({stats});
}
async function showFullscreenAd(){
 if(provider==='vk'){
  try{
   const params={ad_format:'interstitial'};
   if(bridge.supports&&!bridge.supports('VKWebAppShowNativeAds'))return false;
   const available=await bounded(bridge.send('VKWebAppCheckNativeAds',params));
   if(!available?.result)return false;
   return Boolean((await bounded(bridge.send('VKWebAppShowNativeAds',params),120000))?.result);
  }catch{return false;}
 }
 if(provider!=='yandex')return Promise.resolve(false);
 return new Promise(resolve=>{
  if(!ysdk?.adv?.showFullscreenAdv){resolve(false);return;}
  let settled=false;
  const finish=value=>{if(settled)return;settled=true;resolve(value);};
  try{ysdk.adv.showFullscreenAdv({onClose:shown=>finish(Boolean(shown)),onError:()=>finish(false)});}
  catch(error){finish(false);}
 });
}
function isAuthorized(){
 if(provider==='vk')return true; // VK launch already identifies the player.
 try{return Boolean(player?.isAuthorized?.());}catch(error){return false;}
}
async function auth(){
 if(provider==='vk')return true;
 if(provider!=='yandex')return false;
 if(!player){try{player=await ysdk.getPlayer();}catch(error){return false;}}
 if(isAuthorized())return true;
 try{await ysdk.auth.openAuthDialog();player=await ysdk.getPlayer();return isAuthorized();}
 catch(error){return false;}
}
async function submitScore(name,score){
 if(!isAuthorized())return false;
 if(provider==='vk'){
  // Personal best is saved separately; no global leaderboard is configured.
  return false;
 }
 if(provider!=='yandex')return false;
 try{
  if(typeof ysdk.isAvailableMethod==='function'){
   if(!await ysdk.isAvailableMethod('leaderboards.setScore'))return false;
  }
  await ysdk.leaderboards.setScore(name,Math.max(0,Math.floor(score)));return true;
 }catch(error){return false;}
}
global.Platform={
 init,onPause,onResume,ready,gameplayStart,gameplayStop,lang,load,save,saveStats,
 showFullscreenAd,isAuthorized,auth,submitScore,
 get available(){return provider!=='local';},
 get name(){return provider;},
 get pausedByPlatform(){return pausedByPlatform;}
};
})(window);
