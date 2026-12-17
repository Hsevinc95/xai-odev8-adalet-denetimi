const FEATURES = "age sex cp trestbps chol fbs restecg thalach exang oldpeak slope ca thal".split(" ");
const RATE = 0.01958471254115903, SUBSAMPLE = 0.7957811041110252;
const sum = a => a.reduce((s, v) => s + v, 0);
const mean = a => sum(a) / a.length;
const seq = n => Array.from({length:n}, (_,i) => i);
const logistic = z => 1 / (1 + Math.exp(-z));
function quantile(a, p) {
  const s = [...a].sort((x,y)=>x-y), t=(s.length-1)*p, i=Math.floor(t);
  return s[i] + (s[Math.min(i+1,s.length-1)]-s[i])*(t-i);
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(a, random) {
  const b = [...a];
  for (let i=b.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1)); [b[i],b[j]]=[b[j],b[i]];
  }
  return b;
}
function parseData(text) {
  const rows=text.trim().split(/\s+/).map(line=>line.split(",").map(v=>v==="?"?NaN:Number(v)));
  if(rows.length!==303 || rows.some(r=>r.length!==14)) throw Error("Unexpected Cleveland data");
  return {x:rows.map(r=>r.slice(0,13)), y:rows.map(r=>Number(r[13]>0))};
}
function leafValue(tree,row) {
  let n=tree;
  while(n.f!==undefined) n=row[n.f]<=n.cut?n.left:n.right;
  return n.value;
}
function fit(data, y) {
  const med=FEATURES.map((_,f)=>quantile(data.map(r=>r[f]).filter(Number.isFinite),.5));
  const clean=r=>r.map((v,f)=>Number.isFinite(v)?v:med[f]);
  const x=data.map(clean), n=y.length, ids=seq(n), random=rng(42);
  const base=Math.log(mean(y)/(1-mean(y))), z=Array(n).fill(base), trees=[];
  for(let round=0; round<102; round++) {
    const pr=z.map(logistic), resid=y.map((v,i)=>v-pr[i]);
    function grow(rows, depth) {
      const nRows=rows.length, total=sum(rows.map(i=>resid[i]));
      let best=0, fBest=-1, cut=0;
      if(depth<2 && nRows>=6) {
        const features=shuffle(seq(FEATURES.length),random);
        for(let fi=0;fi<features.length;fi++) {
          if(fi>=3 && fBest>=0) break;
          const f=features[fi], sorted=[...rows].sort((i,j)=>x[i][f]-x[j][f]);
          let leftSum=0;
          for(let k=1;k<nRows;k++) {
            leftSum+=resid[sorted[k-1]];
            if(k<3 || nRows-k<3 || x[sorted[k-1]][f]===x[sorted[k]][f]) continue;
            const gain=leftSum**2/k+(total-leftSum)**2/(nRows-k)-total**2/nRows;
            if(gain>best+1e-12) {best=gain; fBest=f; cut=(x[sorted[k-1]][f]+x[sorted[k]][f])/2;}
          }
        }
      }
      if(fBest<0) return {n:nRows,value:total/Math.max(1e-12,sum(rows.map(i=>pr[i]*(1-pr[i]))))};
      const left=rows.filter(i=>x[i][fBest]<=cut), right=rows.filter(i=>x[i][fBest]>cut);
      return {n:nRows,f:fBest,cut,left:grow(left,depth+1),right:grow(right,depth+1)};
    }
    const tree=grow(shuffle(ids,random).slice(0,Math.floor(n*SUBSAMPLE)),0);
    trees.push(tree); for(let i=0;i<n;i++) z[i]+=RATE*leafValue(tree,x[i]);
  }
  function predict(row) {const r=clean(row); return base+RATE*sum(trees.map(t=>leafValue(t,r)));}
  return {base,trees,clean,predict};
}
function loss(z,y,scale=1) {
  return mean(z.map((v,i)=>{const a=v/scale;return Math.max(a,0)+Math.log1p(Math.exp(-Math.abs(a)))-y[i]*a;}));
}
function fitT(z,y) {
  let lo=Math.log(.1), hi=Math.log(10);
  for(let i=0;i<65;i++) {
    const a=(2*lo+hi)/3, b=(lo+2*hi)/3;
    if(loss(z,y,Math.exp(a))<loss(z,y,Math.exp(b))) hi=b; else lo=a;
  }
  return Math.exp((lo+hi)/2);
}
function reliability(p,y) {
  const bins=seq(5).map(()=>({n:0,p:0,y:0}));
  p.forEach((v,i)=>{const b=bins[Math.min(4,Math.floor(v*5))];b.n++;b.p+=v;b.y+=y[i];});
  return {bins,ece:sum(bins.map(b=>Math.abs(b.p-b.y)))/p.length};
}
function scores(p, u, method) {
  if(method==="LAC") return [p,1-p];
  const probs=[1-p,p], first=Number(p>.5), second=1-first, out=[0,0];
  out[first]=u*probs[first]; out[second]=probs[first]+u*probs[second];
  return out;
}
// Alpha = 1/10. Integer arithmetic avoids floating-point rank errors.
function threshold(a) {
  const k=Math.ceil(9*(a.length+1)/10);
  return k>a.length?Infinity:[...a].sort((x,y)=>x-y)[k-1];
}
function evaluate(rows, q) {
  let hit=0,size=0,empty=0;
  for(const r of rows) {
    const bound=typeof q==="function"?q(r):q;
    const cuts=Array.isArray(bound)?bound:[bound,bound];
    const length=Number(r.s[0]<=cuts[0])+Number(r.s[1]<=cuts[1]);
    hit+=Number(r.s[r.y]<=cuts[r.y]);size+=length;empty+=Number(length===0);
  }
  return {n:rows.length,coverage:hit/rows.length,size:size/rows.length,empty:empty/rows.length};
}
function summary(values) {return {avg:mean(values),lo:quantile(values,.05),hi:quantile(values,.95)};}
function run(data, repeats=150) {
  const {x,y}=data, detail=[], calibration=[], shift=[], manifests=[], composition=[];
  for(let s=0;s<repeats;s++) {
    const ids=shuffle(seq(y.length),rng(90000+s));
    const train=ids.slice(0,128), temp=ids.slice(128,158), conf=ids.slice(158,203), test=ids.slice(203);
    const model=fit(train.map(i=>x[i]),train.map(i=>y[i]));
    const t=fitT(temp.map(i=>model.predict(x[i])),temp.map(i=>y[i]));
    const testY=test.map(i=>y[i]), testZ=test.map(i=>model.predict(x[i]));
    const old=reliability(testZ.map(logistic),testY), post=reliability(testZ.map(v=>logistic(v/t)),testY);
    calibration.push({s,t,beforeECE:old.ece,afterECE:post.ece,beforeNLL:loss(testZ,testY),afterNLL:loss(testZ,testY,t),bins:[old.bins,post.bins]});
    const ur=rng(300000+s), shiftRng=rng(500000+s);
    const obs=new Map([...conf,...test].map(i=>[i,{i,y:y[i],sex:x[i][1],p:logistic(model.predict(x[i])/t),u:ur()}]));
    const sourceTest=test.slice(0,25);
    const accepted=test.slice(25).filter(i=>shiftRng()<(x[i][0]>=55?1:.15));
    if(accepted.length<=20)throw Error("Insufficient target observations in split "+s);
    const targetCal=accepted.slice(0,20), targetTest=accepted.slice(20);
    manifests.push({s,train,temp,conf,test,sourceTest,targetCal,targetTest});
    composition.push({sourceAge:mean(sourceTest.map(i=>Number(x[i][0]>=55))),targetAge:mean(targetTest.map(i=>Number(x[i][0]>=55))),targetN:targetTest.length});
    for(const method of ["LAC","APS"]) {
      function rows(list){return list.map(i=>{const r=obs.get(i);return {...r,s:scores(r.p,r.u,method)};});}
      const c=rows(conf), d=rows(test);
      const getQ=rs=>threshold(rs.map(r=>r.s[r.y]));
      const q=getQ(c), bySex=[0,1].map(g=>getQ(c.filter(r=>r.sex===g)));
      const byClass=[0,1].map(label=>getQ(c.filter(r=>r.y===label)));
      for(const rule of ["pooled","sex","class"]) {
        const bound=rule==="pooled"?q:rule==="class"?byClass:r=>bySex[r.sex];
        const groups={all:d,F:d.filter(r=>!r.sex),M:d.filter(r=>r.sex),negative:d.filter(r=>!r.y),positive:d.filter(r=>r.y)};
        for(const [group,subset] of Object.entries(groups)) detail.push({s,method,rule,group,...evaluate(subset,bound)});
      }
      for(const [scenario,ids,q0] of [["source",sourceTest,q],["target",targetTest,q],["target_source20",targetTest,getQ(c.slice(0,20))],["target_recal20",targetTest,getQ(rows(targetCal))]]) {
        shift.push({s,method,scenario,...evaluate(rows(ids),q0)});
      }
    }
  }
  return {detail,calibration,shift,manifests,composition};
}
// Exact path-dependent Shapley values: each depth-two tree uses at most
// three distinct features. Enumerate the small game and sum over trees.
function explain(model,row) {
  const obs=model.clean(row), phi=Array(FEATURES.length).fill(0); let expected=model.base;
  for(const t of model.trees) {
    const f=[...new Set([t.f,t.left?.f,t.right?.f].filter(v=>v!==undefined))], m=f.length;
    function v(node,mask) {
      if(node.f===undefined) return node.value;
      if(mask & (1<<f.indexOf(node.f)))return v(obs[node.f]<=node.cut?node.left:node.right,mask);
      return (node.left.n*v(node.left,mask)+node.right.n*v(node.right,mask))/node.n;
    }
    const vals=seq(1<<m).map(mask=>v(t,mask)); expected+=RATE*vals[0];
    const fac=[1,1,2,6];
    for(let j=0;j<m;j++)for(let mask=0;mask<vals.length;mask++) if(!(mask&(1<<j))) {
      const k=seq(m).filter(i=>mask&(1<<i)).length;
      phi[f[j]]+=RATE*fac[k]*fac[m-k-1]/fac[m]*(vals[mask|(1<<j)]-vals[mask]);
    }
  }
  const err=Math.abs(model.predict(row)-expected-sum(phi));
  if(err>1e-9)throw Error("SHAP additivity error "+err);
  return {phi,err};
}
function top3(a){return seq(a.length).sort((i,j)=>Math.abs(a[j])-Math.abs(a[i])||i-j).slice(0,3);}
function jaccard(a,b){const n=a.filter(i=>b.includes(i)).length;return n/(6-n);}
function bootstrap(data,manifest,B=24) {
  const {train,test}=manifest, profiles=[], global=[], example=[], errors=[];
  for(let b=0;b<B;b++) {
    const br=rng(700000+b), indices=train.map(()=>train[Math.floor(br()*train.length)]);
    const model=fit(indices.map(i=>data.x[i]),indices.map(i=>data.y[i]));
    const explanations=test.map(i=>explain(model,data.x[i]));
    const v=explanations.map(e=>e.phi); errors.push(Math.max(...explanations.map(e=>e.err)));
    global.push(FEATURES.map((_,j)=>mean(v.map(row=>Math.abs(row[j])))));
    profiles.push(v.map(top3)); example.push(v[0]);
  }
  const gJ=[],localJ=test.map(()=>[]);
  for(let i=0;i<B;i++)for(let j=0;j<i;j++) {
    gJ.push(jaccard(top3(global[i]),top3(global[j])));
    test.forEach((_,k)=>localJ[k].push(jaccard(profiles[i][k],profiles[j][k])));
  }
  const table=FEATURES.map((name,j)=>({name,global:summary(global.map(g=>g[j])),top:mean(global.map(g=>Number(top3(g).includes(j)))),example:summary(example.map(e=>e[j])),caseTop:mean(profiles.map(p=>Number(p[0].includes(j))))}));
  return {B,caseRow:test[0]+1,table,globalJ:mean(gJ),localJ:summary(localJ.map(mean)),caseJ:mean(localJ[0]),maxAdditivityError:Math.max(...errors),global,example};
}
function aggregate(rows,keys,metrics) {
  const groups=new Map();
  for(const row of rows){const k=keys.map(key=>row[key]).join("/");if(!groups.has(k))groups.set(k,[]);groups.get(k).push(row);}
  return Object.fromEntries([...groups].map(([k,rs])=>[k,Object.fromEntries(metrics.map(m=>[m,summary(rs.map(r=>r[m]))]))]));
}
function analyze(raw) {
  const data=parseData(raw), result=run(data), exp=bootstrap(data,result.manifests[0]);
  const av={coverage:aggregate(result.detail,["method","rule","group"],["coverage","size","empty","n"]),shift:aggregate(result.shift,["method","scenario"],["coverage","size","empty","n"]),calibration:aggregate(result.calibration,[],["t","beforeECE","afterECE","beforeNLL","afterNLL"])[""],composition:aggregate(result.composition,[],["sourceAge","targetAge","targetN"])[""]};
  const bins=[0,1].map(b=>seq(5).map(j=>Object.fromEntries(["n","p","y"].map(key=>[key,sum(result.calibration.map(row=>row.bins[b][j][key]))]))));
  return {...av,bins,exp,raw:result};
}

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
function local(name) { return fileURLToPath(new URL(name, import.meta.url)); }
const raw = readFileSync(local("cleveland.csv"), "utf8");
const result = analyze(raw);
const {raw: repetitions, ...metrics} = result;
writeFileSync(local("results.json"), JSON.stringify(metrics, null, 2));
writeFileSync(local("splits.json"), JSON.stringify(repetitions));
console.log("150 splits, 24 bootstrap fits. See results.json and splits.json.");
