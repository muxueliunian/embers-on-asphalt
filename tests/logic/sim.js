// 无画面整关模拟
const G=require('./load')(['core','trackdata','tracks','physics','levels','race','contact','brain']);
globalThis.runLevel=(id,aid,skill,o={})=>{const L=G.LEVELS.find(l=>l.id==id),r=new G.Race(L,{aid,pace:o.pace});const h=1/120;let ev={};const pf=G.speedProfile(r.T,G.profParams(r.sp,L.mu*.97*skill*skill),r.lineK);
 while(r.state=='run'&&r.t<200){let bias=0,vc=999;const P=r.P;
  if(o.pass!==false)for(const c of r.cars){const d=c.s-r.pAbs;if(d>-6&&d<34&&Math.abs(c.n+0-(T=r.T,T.at(r.lineArr,P.loc.s)))<2.7){const hw=r.T.hw[P.loc.i]-1.3,ln=r.T.at(r.lineArr,P.loc.s);let a=c.n+2.8,b=c.n-2.8;const oka=a<hw,okb=b>-hw;let t=oka&&okb?(Math.abs(a-P.loc.n)<Math.abs(b-P.loc.n)?a:b):oka?a:b;bias=t-ln}}
  r._b=G.damp(r._b||0,bias,3,h);if(id=='gb20')vc=o.vcap||52;
  const i=G.autopilot(P,pf,r.lineArr,1,{k:r.lineK,tc:aid==0,bias:r._b,vcap:vc});if(o.mod)o.mod(r,i);if(L.ers)i.ers=r.t>3;r.step(h,i);for(const e of r.ev)ev[e.type]=(ev[e.type]||0)+1;r.ev.length=0;o.each&&o.each(r)}
 return {id,aid,skill,st:r.state,t:+r.t.toFixed(1),pos:r.finalPos||r.position,mar:r.margin&&+r.margin.toFixed(2),why:r.reason,ev:JSON.stringify(ev),tyre:r.tyre&&+r.tyre.toFixed(2),passed:r.passed}};
if(require.main===module){for(const id of ['br08','gb20','br16','ad21']){console.log('prof',new G.Race(G.LEVELS.find(l=>l.id==id),{aid:1}).prof.lap.toFixed(1));for(const aid of [1])for(const sk of [.8,.85,.9,.94,.98])console.log(JSON.stringify(runLevel(id,aid,sk)))}}
