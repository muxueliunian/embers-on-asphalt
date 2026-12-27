// 对手起步和首圈的检查：node field.js [关卡 种子数]。看车群在一号弯和首圈末拉开多少、对手有没有叠在一起、有没有人卡死，超出范围就以失败退出
// 对照数据是 FIA 的 Race History Chart，出处见 docs/racing.md
require('./sprint.js');const G=globalThis.G,h=1/120;const [,,ids='sp_int,sp_sil,sp_yas,br26',ns='3']=process.argv;let fail=0;
const avg=a=>a.reduce((p,q)=>p+q,0)/a.length;
for(const id of ids.split(',')){const M={};const add=(k,v)=>(M[k]=M[k]||[]).push(v);let stuck='';
 for(let seed=1;seed<=+ns;seed++){const L=G.shortLevel(G.find(id),{}),r=G.newRace(L,{aid:1,seed}),B={},T=r.T,C1=G.corners(T,r.aiProf).L.slice().sort((a,b)=>a.a-b.a)[0],s1=C1.a*T.ds,t1={},t2={},still={},g0=r.cars.slice().sort((a,b)=>b.s-a.s).map(c=>c.id);let ov=0,near=0,k=0;
  while(r.state==='run'&&r.t<150&&!(r.t>60&&r.cars.every(c=>c.out||c.id in t2))){r.step(h,G.botInput(r,.84,B));r.ev.length=0;
   for(const c of r.cars){if(c.out)continue;if(!(c.id in t1)&&c.s>=s1)t1[c.id]=r.t;if(!(c.id in t2)&&c.s>=T.len)t2[c.id]=r.t;still[c.id]=c.v<1.5&&r.t>5&&!(c.pit&&c.pit.st===2)?(still[c.id]||0)+h:0;if(still[c.id]>12&&!stuck)stuck=c.id+' 第 '+seed+' 场 '+r.t.toFixed(0)+' 秒时停了 12 秒'}
   if((k++&3)===0)for(let i=0;i<r.cars.length;i++)for(let j=i+1;j<r.cars.length;j++){const a=r.cars[i],b=r.cars[j];if(a.pit||b.pit||a.out||b.out)continue;if(Math.abs(r.wrap(a.s-b.s))<5&&Math.abs(a.n-b.n)<1.7&&Math.abs(a.yaw)<.2&&Math.abs(b.yaw)<.2)ov+=4*h}}
  const A=Object.values(t1).sort((a,b)=>a-b),E=Object.entries(t2).filter(q=>!r.cars.find(c=>c.id===q[0]).stops).sort((a,b)=>a[1]-b[1]),Z=E.map(q=>q[1]);add('一号弯',A[A.length-1]-A[0]);add('首圈末平均落后',avg(Z.slice(1).map(v=>v-Z[0])));add('换位',avg(E.map((q,i)=>Math.abs(i-g0.filter(x=>x in t2&&E.some(e=>e[0]===x)).indexOf(q[0])))));add('重叠',ov);add('互碰',r.aiHits);add('重碰',r.aiHeavy)}
 const m=k=>avg(M[k]),big=id==='br26',R={一号弯:big?[3,7.5]:[1.6,3.8],首圈末平均落后:big?[5,13]:[2.8,6],换位:[.5,4],重叠:[0,big?1.5:.8],互碰:[0,big?8:5],重碰:[0,big?3:1.4]},bad=[];for(const k in R)if(!(m(k)>=R[k][0]&&m(k)<=R[k][1]))bad.push(`${k} ${m(k).toFixed(2)} 不在 ${R[k].join(' 到 ')}`);if(stuck)bad.push('有车卡住：'+stuck);fail+=bad.length;
 console.log(id,`一号弯首尾 ${m('一号弯').toFixed(1)} 秒，首圈末平均落后领头 ${m('首圈末平均落后').toFixed(1)} 秒，平均换位 ${m('换位').toFixed(1)}，重叠 ${m('重叠').toFixed(2)} 车秒，互碰 ${m('互碰').toFixed(1)} 次（重 ${m('重碰').toFixed(1)}）`);for(const b of bad)console.log('   !! '+b)}
process.exit(fail?1:0)
