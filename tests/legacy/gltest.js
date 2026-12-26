const gl=require('gl')(64,64,{preserveDrawingBuffer:true});console.log(!!gl, gl&&gl.getParameter(gl.VERSION));
if(gl){console.log(gl.getSupportedExtensions())}
