// node sum.js seed ticks urg beds -> one JSON line
const path=require('path');globalThis.AW={TUNE:{urg:+process.argv[4],beds:+process.argv[5]}};
for (const f of ['world','agent','sim']) require(path.join(process.env.JSDIR||path.join(__dirname,'..','js'),f+'.js'));
AW.STATS={planted:0,plantLost:0};
const seed=+process.argv[2], ticks=+process.argv[3]; const sim=new AW.Sim(seed), w=sim.world;
const D=sim.tribes.map(()=>({}));
const od=w.die.bind(w); w.die=function(b){const r=od(b); const c=b.diedAt&&b.diedAt.cause||'?'; D[b.tribe][c]=(D[b.tribe][c]||0)+1; return r;};
const place={}; const op=w.place.bind(w); w.place=function(b,it){const r=op(b,it); if(!r.stale){const k=it+(r.ok?'+':'-'); place[k]=(place[k]||0)+1;} return r;};
const t0=Date.now(); const S={}; const od2=sim.minds; sim.step(ticks); for(const m of sim.minds){const k=m.b.tribe+':'+(m.bestSleep()||'-'); S[k]=(S[k]||0)+1;}
const out={sleepBest:S,seed, ms:Math.round((Date.now()-t0)/ticks*1000), plants:AW.STATS, place, tribes:sim.tribes.map((t,k)=>({n:t.name.slice(0,4),pop:t.alive,ext:t.extinct?t.extinctDay:0,stage:AW.LADDER[t.stage][0],towns:t.towns.filter(c=>c.pop>0).length,huts:t.huts,houses:t.houses,wells:t.wells,grain:t.lore.grows.has('grain'),brick:t.lore.itemSet.has('brick'),hk:t.lore.itemSet.has('housekit'),wells0:t.lore.itemSet.has('wellkit'),reached:Object.keys(t.reached||{}).length,bread:t.lore.itemSet.has('bread'),D:D[k]}))};
console.log(JSON.stringify(out));
