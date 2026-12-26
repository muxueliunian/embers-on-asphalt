require('./sim.js');const G=globalThis.G;
for(const id of (process.argv[2]||'br08,gb20,br16,ad21').split(',')){const L=G.LEVELS.find(l=>l.id==id);console.log('==',id,'prof',new G.Race(L,{aid:1}).prof.lap.toFixed(1));
for(const aid of [2,1,0])for(const sk of [.96,.98,1,1.02]){const q=runLevel(id,aid,sk,{vcap:id=='gb20'?+(process.argv[3]||58):999});console.log(aid,sk,q.st,q.t,'P'+q.pos,q.mar||'',q.tyre??'',q.passed,q.ev)}}
