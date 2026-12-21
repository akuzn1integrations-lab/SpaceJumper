(function(global){
 'use strict';
 const params=new URLSearchParams(global.location?.search||'');
 if(!params.has('vk_app_id')||!params.has('vk_platform'))return;
 global.vkBridgeReady=new Promise(resolve=>{
  const script=document.createElement('script');
  let timer;
  const finish=()=>{clearTimeout(timer);resolve();};
  script.src='https://unpkg.com/@vkontakte/vk-bridge@2/dist/browser.min.js';
  script.onload=finish;
  script.onerror=finish;
  timer=setTimeout(finish,8000);
  document.head.appendChild(script);
 });
})(window);
