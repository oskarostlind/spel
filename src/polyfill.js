// Det som saknas i tv-webbläsare från 2018 till 2020.
if(typeof globalThis==='undefined')window.globalThis=window;
[Array,String,Float32Array,Uint8Array,Uint16Array,Uint32Array].forEach(function(C){if(!C.prototype.at)Object.defineProperty(C.prototype,'at',{value:function(i){return this[i<0?this.length+i:i]},writable:true,configurable:true})});
if(!Object.fromEntries)Object.fromEntries=function(it){var o={};Array.from(it).forEach(function(e){o[e[0]]=e[1]});return o};
if(!window.WeakRef)window.WeakRef=function(o){this.deref=function(){return o}};
if(!window.FinalizationRegistry)window.FinalizationRegistry=function(){this.register=this.unregister=function(){}};
