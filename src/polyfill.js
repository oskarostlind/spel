// Det som saknas i tv-webbläsare från 2017 till 2020.
if(typeof globalThis==='undefined')window.globalThis=window;
[Array,String,Float32Array,Uint8Array,Uint16Array,Uint32Array].forEach(function(C){if(!C.prototype.at)Object.defineProperty(C.prototype,'at',{value:function(i){return this[i<0?this.length+i:i]},writable:true,configurable:true})});
if(![].flat)Object.defineProperty(Array.prototype,'flat',{value:function(n){n=n===undefined?1:n;return this.reduce(function(a,v){return a.concat(n>0&&Array.isArray(v)?v.flat(n-1):[v])},[])},writable:true,configurable:true});
if(![].flatMap)Object.defineProperty(Array.prototype,'flatMap',{value:function(f,t){return this.map(f,t).flat()},writable:true,configurable:true});
if(!window.queueMicrotask)window.queueMicrotask=function(f){Promise.resolve().then(f)};
if(!window.AbortController)window.AbortController=function(){this.signal={aborted:false,addEventListener:function(){},removeEventListener:function(){}};this.abort=function(){this.signal.aborted=true}};
if(!Object.fromEntries)Object.fromEntries=function(it){var o={};Array.from(it).forEach(function(e){o[e[0]]=e[1]});return o};
if(!window.WeakRef)window.WeakRef=function(o){this.deref=function(){return o}};
if(!window.FinalizationRegistry)window.FinalizationRegistry=function(){this.register=this.unregister=function(){}};
// Chrome 63 klarar inte sRGB-texturer: de blir svarta eller bleka. Då räknas färgerna om här och läggs i en vanlig RGBA8-textur.
(function(){var P=window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype;if(!P)return;var S=0x8C43,T=3553,storage=P.texStorage2D,sub=P.texSubImage2D,bad=null,marked=new WeakMap(),lut=new Uint8Array(256);
for(var i=0;i<256;i++){var c=i/255;lut[i]=Math.round(255*(c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)))}
// Prov: en grå punkt (188) ska läsas som cirka 128 om webbläsaren gör rätt.
function broken(){if(bad!==null)return bad;bad=false;var g=document.createElement('canvas').getContext('webgl2');if(!g)return bad;
var p=g.createProgram();[[g.VERTEX_SHADER,'void main(){gl_Position=vec4(0,0,0,1);gl_PointSize=9.;}'],[g.FRAGMENT_SHADER,'uniform sampler2D s;out vec4 o;void main(){o=texture(s,vec2(.5));}']].forEach(function(d){var s=g.createShader(d[0]);g.shaderSource(s,'#version 300 es\nprecision highp float;'+d[1]);g.compileShader(s);g.attachShader(p,s)});g.linkProgram(p);g.useProgram(p);
g.bindTexture(T,g.createTexture());g.texParameteri(T,g.TEXTURE_MIN_FILTER,g.NEAREST);storage.call(g,T,1,S,1,1);sub.call(g,T,0,0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([188,188,188,255]));
var o=new Uint8Array(4);g.drawArrays(g.POINTS,0,1);g.readPixels(g.drawingBufferWidth>>1,g.drawingBufferHeight>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,o);bad=g.getError()!==0||Math.abs(o[0]-128)>12;var x=g.getExtension('WEBGL_lose_context');if(x)x.loseContext();return bad}
function linear(d){var r=new Uint8Array(d.length);for(var i=0;i<d.length;i++)r[i]=(i&3)===3?d[i]:lut[d[i]];return r}
function pixels(m){var c=m;if(!m.getContext){c=document.createElement('canvas');c.width=m.naturalWidth||m.width;c.height=m.naturalHeight||m.height;c.getContext('2d').drawImage(m,0,0)}return c.getContext('2d').getImageData(0,0,c.width,c.height)}
P.texStorage2D=function(t,n,f,w,h){if(t!==T||f!==S||!broken())return storage.apply(this,arguments);storage.call(this,T,n,this.RGBA8,w,h);marked.set(this.getParameter(this.TEXTURE_BINDING_2D),1)};
P.texSubImage2D=function(t,l,x,y){var a=arguments;if(t!==T||!marked.has(this.getParameter(this.TEXTURE_BINDING_2D)))return sub.apply(this,a);
if(a.length>7)return sub.call(this,T,l,x,y,a[4],a[5],a[6],a[7],a[8]&&linear(a[8]));var d=pixels(a[6]);sub.call(this,T,l,x,y,d.width,d.height,a[4],a[5],linear(d.data))}})();
