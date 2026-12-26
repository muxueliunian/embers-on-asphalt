const E=require('./env');const W=640,H=320;const {r,gl}=E.renderer(W,H);console.log('ptsize',gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE));
const L=G.LEVELS.find(l=>l.id=='br16'),R=new G.Race(L,{aid:1}),V=new G.View(r,R,{});V.resize(W,H);const pf=R.prof;let acc=0;
while(R.t<4){const i=G.autopilot(R.P,pf,R.lineArr,.9,{k:R.lineK});R.step(1/120,i);acc+=1/120;if(R.t>2&&acc>1/30){V.render(acc);acc=0}}
const fx=V.fx;let a=0;for(let i=0;i<fx.N;i++)if(fx.att[i*4+1]>.05)a++;console.log('alive',a,'uS',fx.pU.uS.value,fx.pU.uC.value,'v',fx.rainU.uV.value,fx.rainU.uK.value,fx.rainU.uO.value,'first',Array.from(fx.pos.slice(0,3)),R.P.x,R.P.y,R.P.z);
const pr=r.properties.get(fx.rainM.material);console.log('prog',!!pr.currentProgram, gl.getError());
V.cp.visible=false;V.render(.016);E.save(E.read(gl,W,H),require('../paths').OUT+'fd.jpg');process.exit(0)
