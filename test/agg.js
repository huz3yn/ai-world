const fs=require('fs');const L=fs.readFileSync(0,'utf8').trim().split('\n').filter(l=>l.startsWith('{')).map(JSON.parse);
const T=L.flatMap(r=>r.tribes); const med=a=>{a=a.slice().sort((x,y)=>x-y);return a[a.length>>1];};
const sumD=c=>T.reduce((s,t)=>s+(t.D[c]||0),0);
const stages={}; for(const t of T) stages[t.stage]=(stages[t.stage]||0)+1;
console.log('runs',L.length,'extinct',T.filter(t=>t.ext).length+'/'+T.length,'medPop',med(T.map(t=>t.pop)),'pops',T.map(t=>t.pop).join(','));
console.log('deaths aclıq',sumD('aclıq'),'susuzluq',sumD('susuzluq'),'soyuq',sumD('soyuq'),'qocalıq',sumD('qocalıq'));
console.log('houses',T.map(t=>t.houses).join(','),'grain',T.filter(t=>t.grain).length,'bread',T.filter(t=>t.bread).length,'multiTown',T.filter(t=>t.towns>1).length);
console.log('stages',JSON.stringify(stages),'ms/1k med',med(L.map(r=>r.ms)));
const P={};for(const r of L)for(const k in r.place)P[k]=(P[k]||0)+r.place[k];console.log('place',JSON.stringify(P),'plants',JSON.stringify(L.reduce((a,r)=>({planted:a.planted+r.plants.planted,lost:a.lost+r.plants.plantLost}),{planted:0,lost:0})));
