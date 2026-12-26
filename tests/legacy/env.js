// 离线渲染环境：headless-gl + napi canvas
const fs=require('fs'),vm=require('vm');const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');GlobalFonts.registerFromPath(require('../paths').FONT,'WQY');
globalThis.THREE=require('three');globalThis.G={canvas:(w,h)=>createCanvas(w,h)};
const D=require('../paths').GAME+'js/';for(const f of (process.env.FILES||'core,trackdata,tracks,physics,levels,race,tex,carmodel,world,fx,cockpitview,hud').split(',')){if(fs.existsSync(D+f+'.js'))vm.runInThisContext(fs.readFileSync(D+f+'.js','utf8'),{filename:f+'.js'})}
exports.renderer=(w,h)=>{const gl=require('gl')(w,h,{preserveDrawingBuffer:true,antialias:true});const cv={width:w,height:h,style:{},addEventListener(){},removeEventListener(){},getContext:()=>gl};
 const r=new THREE.WebGLRenderer({canvas:cv,context:gl});r.setSize(w,h,false);r.debug.checkShaderErrors=true;return {r,gl}};
exports.read=(gl,w,h)=>{const px=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);const c=createCanvas(w,h),g=c.getContext('2d'),im=g.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=((h-1-y)*w+x)*4,b=(y*w+x)*4;im.data[b]=px[a];im.data[b+1]=px[a+1];im.data[b+2]=px[a+2];im.data[b+3]=255}g.putImageData(im,0,0);return c};
exports.save=(c,f)=>fs.writeFileSync(f,c.toBuffer('image/jpeg',88));
