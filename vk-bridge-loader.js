/* VK Bridge is only required inside a VK Mini App. This loader avoids introducing
   VK dependencies for standalone and Yandex Games builds. */
(function(global){
 'use strict';
 const params=new URLSearchParams(global.location?.search||'');
 if(!params.has('vk_app_id')||!params.has('vk_platform'))return;
 const script=document.createElement('script');
 script.src='https://unpkg.com/@vkontakte/vk-bridge@2/dist/browser.min.js';
 script.async=false;
 script.onerror=()=>console.warn('VK Bridge unavailable: falling back to local mode');
 document.head.appendChild(script);
})(window);
