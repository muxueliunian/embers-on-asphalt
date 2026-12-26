const G=require('./load')(['core','trackdata','tracks','physics']);
for(const [id,sp,mu,line] of [['interlagos','v8_2008',1.2,'line'],['interlagos','v6_2016',1.05,'rain'],['silverstone','v6_2020',1.75,'line'],['yas','v6_2020',1.75,'line']])for(const aid of [0,1]){
 const T=G.getTrack(id),S=G.SPEC[sp],pr=G.speedProfile(T,G.profParams(S,mu*.97),T[line+'K']);
 for(const sk of [.92,.97,1.0]){const c=new G.Car(T,S,mu);c.place(0,T.line[0],70);let t=0,dist=0,ls=0,maxo=0,ev={},mb=0;const h=1/240;
 while(dist<T.len&&t<200){const i=G.autopilot(c,pr,T[line],sk,{k:T[line+"K"],tc:aid===0});c.step(h,i,{mu:()=>1,aid,line:T[line]},(e)=>ev[e]=(ev[e]||0)+1);let d=c.loc.s-ls;if(d<-T.len/2)d+=T.len;dist+=d;ls=c.loc.s;t+=h;maxo=Math.max(maxo,Math.abs(c.loc.n)-T.hw[c.loc.i]);mb=Math.max(mb,Math.abs(c.beta||0))}
 console.log(id,sp,'aid',aid,'sk',sk,'prof',pr.lap.toFixed(1),'t',t.toFixed(1),'off',maxo.toFixed(1),'beta',mb.toFixed(2),JSON.stringify(ev))}}
