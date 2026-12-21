/* Hyperdrive — Soft Drums: decoded, gapless Web Audio loop. */
(function(root){
'use strict';
class FlightMusic {
 constructor(context){this.ctx=context;this.level=1;this.volume=.15;this.active=false;this.offset=0;this.source=null;this.buffer=null;this.loading=null;this.bus=context.createGain();this.bus.gain.value=0;this.bus.connect(context.destination);}
 setVolume(value){this.volume=Math.max(0,Math.min(1,Number(value)||0));this.bus.gain.setTargetAtTime(this.active?this.volume*.5:0,this.ctx.currentTime,.015);}
 async load(){if(this.buffer)return this.buffer;if(!this.loading){this.loading=(async()=>{for(const ext of ['ogg','mp3']){try{const r=await fetch('assets/audio/hyperdrive.'+ext);if(!r.ok)throw Error('HTTP '+r.status);return await this.ctx.decodeAudioData(await r.arrayBuffer());}catch(e){if(ext==='mp3')throw e;}}})().then(b=>this.buffer=b).finally(()=>{this.loading=null;});}return this.loading;}
 start(){if(this.active)return;this.active=true;this.setVolume(this.volume);this.load().then(()=>{if(!this.active||this.source)return;const s=this.ctx.createBufferSource();s.buffer=this.buffer;s.loop=true;s.connect(this.bus);this.startedAt=this.ctx.currentTime;s.start(0,this.offset%this.buffer.duration);this.source=s;}).catch(e=>{this.active=false;this.setVolume(this.volume);console.warn('SpaceJumper music unavailable',e);});}
 stop(){this.active=false;this.setVolume(this.volume);if(this.source){this.offset=(this.offset+Math.max(0,this.ctx.currentTime-this.startedAt))%this.buffer.duration;const s=this.source;this.source=null;s.stop();s.disconnect();}}
}
if(typeof module!=='undefined')module.exports={FlightMusic};root.FlightMusic=FlightMusic;
})(typeof globalThis!=='undefined'?globalThis:this);
