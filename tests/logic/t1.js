const G=require('./load')(['core','trackdata','tracks']);const {createCanvas}=require('@napi-rs/canvas');const fs=require('fs');
for(const id of ['interlagos','silverstone','yas']){let t0=Date.now();const T=G.getTrack(id);console.log(id,T.N,T.len.toFixed(0),Date.now()-t0+'ms');
 const p={mu:1.75,kd:.0036,power:760,drag:.00105,brake:.95,vmax:92};const pr=G.speedProfile(T,p);console.log('dry lap',pr.lap.toFixed(1),'vmax',Math.max(...pr.v)*3.6|0,'vmin',Math.min(...pr.v)*3.6|0);
 let c=[],run=null;for(let i=0;i<T.N;i++){const big=Math.abs(T.k[i])>.006;if(big){if(!run||Math.sign(T.k[i])!=run.sg){run&&c.push(run);run={a:i,sg:Math.sign(T.k[i]),m:0,mi:i}}if(Math.abs(T.k[i])>run.m){run.m=Math.abs(T.k[i]);run.mi=i}}else if(run){c.push(run);run=null}}
 console.log(c.map(r=>`${(r.mi/T.N).toFixed(3)}@${(r.mi*T.ds)|0}m ${r.sg>0?'R':'L'}${(1/r.m)|0} ${(pr.v[r.mi]*3.6)|0}km/h`).join(' | '));
 console.log('wall min', Math.min(...T.wl).toFixed(1),Math.min(...T.wr).toFixed(1));
 const S=0.6,cv=createCanvas(900,1200),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,900,1200);const mx=Math.min(...T.x),mz=Math.min(...T.z);
 const L=(a,col,w)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();for(let i=0;i<=T.N;i++){const j=i%T.N,n=a(j);g.lineTo((T.x[j]-T.tz[j]*n-mx)*S+30,(T.z[j]+T.tx[j]*n-mz)*S+30)}g.stroke()};
 L(j=>-T.hw[j],'#000',1);L(j=>T.hw[j],'#000',1);L(j=>T.line[j],'red',1);L(j=>T.rain[j],'blue',1);L(j=>-T.wl[j],'#0a0',1);L(j=>T.wr[j],'#0a0',1);g.fillStyle='#000';g.font='14px sans';c.forEach(r=>g.fillText((r.mi/T.N).toFixed(2),(T.x[r.mi]-mx)*S+36,(T.z[r.mi]-mz)*S+30));fs.writeFileSync(require('../paths').OUT+`${id}.png`,cv.toBuffer('image/png'));}
