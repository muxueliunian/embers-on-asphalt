// 用自动驾驶跑到指定时刻并截图：node play.js level t1,t2 W H aid skill
const E=require('./env');const [,,id,ts,W0,H0,aid,sk]=process.argv;const W=+(W0||1000),H=+(H0||460);const {r,gl}=E.renderer(W,H);
const L=G.LEVELS.find(l=>l.id==id),R=new G.Race(L,{aid:+(aid||1)});const V=new G.View(r,R,{});V.resize(W,H);const hud=G.HUD?new G.HUD(R,V):null;
const k=+(sk||.9),pf=G.speedProfile(R.T,G.profParams(R.sp,L.mu*.97*k*k),R.lineK);const T=ts.split(',').map(Number);let n=0,acc=0,b=0;const h=1/120;
while(n<T.length&&R.t<130){const P=R.P;let bias=0;for(const c of R.cars){const d=c.s-R.pAbs,ln=R.T.at(R.lineArr,P.loc.s);if(d>-6&&d<34&&Math.abs(c.n-ln)<2.7){const hw=R.T.hw[P.loc.i]-1.3,a=c.n+2.8,q=c.n-2.8,oa=a<hw,oq=q>-hw;bias=(oa&&oq?(Math.abs(a-P.loc.n)<Math.abs(q-P.loc.n)?a:q):oa?a:q)-ln}}b=G.damp(b,bias,3,h);
 const i=G.autopilot(P,pf,R.lineArr,1,{k:R.lineK,tc:+aid===0,bias:b,vcap:id=='gb20'?58:999});if(L.ers)i.ers=R.t>3;R.step(h,i);for(const e of R.ev){V.event(e);hud&&hud.event&&hud.event(e)}R.ev.length=0;acc+=h;
 const want=R.t>=T[n],nearShot=T[n]-R.t<2.2;if(acc>=1/30&&(nearShot||want)){V.render(acc,hud);if(hud)hud.update(acc);if(want){const c=E.read(gl,W,H);if(hud){hud.draw(c.getContext('2d'),W,H,1)}E.save(c,require('../paths').OUT+`p_${id}_${n}.jpg`);console.log('shot',id,R.t.toFixed(1),R.state,'P'+R.position,JSON.stringify(r.info.render));n++}acc=0}else if(acc>1/30)acc=0;if(R.state!='run'&&!want)break}
console.log(R.state,R.reason||'');process.exit(0)
