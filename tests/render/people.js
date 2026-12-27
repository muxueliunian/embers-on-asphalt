// 看人用的截图：进站人员和看台观众。node people.js 关卡 档位 宽 高 "时刻,…" [天气]
// 时刻：grid 发车格；数字是比赛秒数；near 进站前 12 米；s0.3 停稳后 0.3 秒；g0.2 绿灯后 0.2 秒；o0.8 离开车位 0.8 秒；
//       r1.0 TEAM 号车队（默认 1）的车停稳后 1 秒，自己正从旁边的通道开过去，GAP 是起步时离那个车位几米
// 环境变量：CAM="x,y,z,转向,俯仰[,视角]" 换成自由机位（相对自己的车，米和度，隐藏座舱）；NAME 文件名前缀；
//           CAM 里用分号隔开几个机位，同一时刻各出一张，文件名末尾加序号；COAT=1 观众都穿雨衣；WET=0..1 指定湿度
const E=require('./env');require('../logic/sprint');const [,,id,q0='3',W0='1280',H0='720',ts='grid',sky]=process.argv;const W=+W0,H=+H0,env=process.env;
(async()=>{const {r,gl}=E.renderer(W,H),Q=Object.assign({},G.QUALITY[+q0],JSON.parse(env.QO||'{}')),L0=G.find(id),L=L0.sprint?G.shortLevel(L0,{sky}):L0,R=G.newRace(L,{aid:1,seed:+(env.SEED||2),sky});let bad=0;const ce=console.error;console.error=(...a)=>{bad++;ce(a.join(' ').slice(0,1500))};
const X=await G.loadLevel(L,Q),V=new G.View(r,R,Q,X);V.resize(W,H,1);const B={},T=R.T,h=1/120;let pf,acc=0;
const input=()=>{if(L.sprint)return G.botInput(R,.9,B);pf=pf||G.speedProfile(T,G.profParams(R.sp,L.mu*.97*.81),R.lineK);const i=G.autopilot(R.P,pf,R.lineArr,1,{k:R.lineK});if(L.id==='gb20')i.thr=Math.min(i.thr||0,R.P.u>55?0:1);return i};
const step=()=>{R.step(h,input());for(const e of R.ev)V.event(e);R.ev.length=0;acc+=h;if(acc>1/30){if(R.pl&&R.pl.pit||acc>.2){V.skip=true;V.render(acc);V.skip=false;acc=0}}};
const CAMS=(env.CAM||'').split(';').map(c=>c.split(',').map(Number));let ci=0;
if(env.CAM){const c=V.cam,o=r.render.bind(r),M=new THREE.Matrix4(),e=new THREE.Euler(0,0,0,'YXZ');r.render=(s,k)=>{if(k!==c)return o(s,k);const [x,y,z,a,b,f]=CAMS[ci];e.set(b*Math.PI/180||0,a*Math.PI/180||0,0);V.cp.g.visible=false;V.self.g.visible=true;M.makeRotationFromEuler(e).setPosition(x,y,z);const F=c.fov;c.fov=f||50;c.updateProjectionMatrix();c.matrixWorld.multiplyMatrices(V.carG.matrixWorld,M);c.matrixWorldInverse.copy(c.matrixWorld).invert();o(s,k);c.fov=F}}
// 直接把车放到维修区入口，省得跑一圈
const toPit=(c,z)=>{if(c){c.s=T.len+z;c.n=R.pit.n(z);c.v=22;R.enter(c,z);c.pit.to='S';return}R.pAbs=T.len+z;R.req='S';R.P.u=22;R.enter(R.pl,z)};
let mode='';for(const n of ts.split(',')){const k=n[0],v=+n.slice(1);let ok;
if(n==='grid')ok=()=>1;else if(isFinite(n))ok=()=>R.t>=+n;else{while(R.t<6)step();const q=R.pit,p=()=>R.pl.pit;
if(k==='r'){if(mode!=='r'){mode='r';const b=+(env.TEAM||1),c=R.cars.find(c=>c.team===b);console.log('对手车队',c.id,b);toPit(null,q.box(b)-(+env.GAP||80));toPit(c,q.box(b)-30);c.v=15}const c=R.cars.find(c=>c.pit);ok=()=>c.pit&&c.pit.st===2&&c.pit.t>=v}
else{if(mode!=='s'){mode='s';toPit(null,q.box(3)-60)}ok=n==='near'?()=>q.box(3)-q.z(R.pAbs)<12:k==='s'?()=>p()&&p().st===2&&p().t>=v:k==='g'?()=>p()&&p().go&&p().t-p().go>=v:k==='o'?()=>{if(p()&&p().st===3){B.o=B.o||R.t;return R.t-B.o>=v}}:()=>1}}
let g=0;while(!ok()&&g++<120*90&&R.state==='run')step();if(env.COAT)V.w.crowdU.uCoat.value=+env.COAT;if(env.WET)R.wet=+env.WET;V.skip=false;const t0=Date.now();for(ci=0;ci<CAMS.length;ci++){for(let i=0;i<4;i++)V.render(1/240);E.save(E.read(gl,W,H),`${require('../paths').OUT}${env.NAME||id}_${q0}_${n}${ci?'_'+ci:''}.jpg`)}console.log(n,'t'+R.t.toFixed(1),(R.P.u*3.6|0)+'km/h',R.pl&&R.pl.pit?'进站'+R.pl.pit.st+' '+R.pl.pit.t.toFixed(2)+'/'+R.pl.pit.dur.toFixed(2):'',JSON.stringify(r.info.render),(Date.now()-t0>>2)+'ms')}
const e=gl.getError();console.log('GL错误',e,'报错',bad);process.exit(bad||e?1:0)})().catch(e=>{console.log(e.stack.slice(0,2500));process.exit(1)});
