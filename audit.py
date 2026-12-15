"""Cleveland kalp hastalığı modelinde cinsiyete göre adalet denetimi."""
from pathlib import Path
import hashlib
import json
from itertools import permutations

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"
N_BOOT = 10000
NAMES = "age sex cp trestbps chol fbs restecg thalach exang oldpeak slope ca thal".split()
METRICS = "prevalence high TPR FPR FNR PPV NPV ECE bias accuracy".split()
GROUPS = ["K", "E", "E-K", "Tum"]
PARAMS = dict(learning_rate=0.01958471254115903, max_depth=2, max_features="sqrt",
              min_samples_leaf=3, min_samples_split=3, n_estimators=102,
              subsample=0.7957811041110252, random_state=42)


def load_data():
    source = ROOT / "data" / "processed.cleveland.data"
    raw = source.read_bytes().replace(b"\r\n", b"\n")
    assert hashlib.sha256(raw).hexdigest() == "a74b7efa387bc9d108d7d0115d831fe9b414b29ae7124f331b622b4efa0427c8"
    df = pd.read_csv(source, names=NAMES + ["num"], na_values="?")
    return df[NAMES], (df.num.to_numpy() > 0).astype(int), df.sex.to_numpy(int)


def model_scores(x, y, tr, te, folds):
    pipe = make_pipeline(SimpleImputer(strategy="median"), GradientBoostingClassifier(**PARAMS))
    oof = cross_val_predict(pipe, x.iloc[tr], y[tr], cv=folds, method="predict_proba")[:, 1]
    pipe.fit(x.iloc[tr], y[tr])
    return pipe, oof, pipe.predict_proba(x.iloc[te])[:, 1]


def div(a, b):
    a, b = np.broadcast_arrays(a, b)
    return np.divide(a, b, out=np.full(a.shape, np.nan), where=b != 0)


def measures(y, p, decision):
    """Son eksen hastalardır. Tek veri kümesi veya bir önyükleme matrisi alır."""
    n = y.shape[-1]
    tp = (decision * y).sum(axis=-1)
    high = decision.sum(axis=-1)
    pos = y.sum(axis=-1)
    fp = high - tp
    tn = n - pos - fp
    ece = np.zeros_like(tp, dtype=float)
    for low, upper in [(0, 1/3), (1/3, 2/3), (2/3, 1.0000001)]:
        selected = (p >= low) & (p < upper)
        ece += abs(((p - y) * selected).sum(axis=-1)) / n
    return dict(zip(METRICS, [pos/n, high/n, div(tp, pos), div(fp, n-pos),
                              div(pos-tp, pos), div(tp, high), div(tn, n-high),
                              ece, (p-y).mean(axis=-1), (tp+tn)/n]))


def summary(point, samples):
    good = np.asarray(samples)[np.isfinite(samples)]
    low, high = np.quantile(good, [.025, .975]) if len(good) else (np.nan, np.nan)
    return dict(value=float(point), lo=float(low), hi=float(high), valid=len(good))


def bootstrap_indices(g, rng):
    return [rng.choice(np.flatnonzero(g == k), (N_BOOT, (g == k).sum())) for k in (0, 1)]


def select_policies(y, p, g):
    # Bütün ayarlar ve eşik adayları yalnızca eğitim kat-dışı puanlarına uygulanır.
    grid = np.arange(10, 91)/100
    grid_info = []
    for k in (0, 1):
        mask = g == k
        rows = []
        for t in grid:
            d = p[mask] >= t
            m = measures(y[mask], p[mask], d)
            if min(d.sum(), (~d).sum()) >= 8 and m["TPR"] >= .65:
                rows.append((t, m))
        grid_info.append(rows)
    candidates = []
    for tk, k in grid_info[0]:
        for te, e in grid_info[1]:
            accuracy = np.average([k["accuracy"], e["accuracy"]], weights=np.bincount(g))
            candidates.append(dict(K=tk, E=te, acc=accuracy, offset=abs(tk-.5)+abs(te-.5),
                                   separation=max(abs(k[m]-e[m]) for m in ["TPR", "FPR"]),
                                   sufficiency=max(abs(k[m]-e[m]) for m in ["PPV", "NPV"])))
    policies = {"P0": (.5, .5)}
    for name, target in [("P1", "separation"), ("P2", "sufficiency")]:
        def key(c):
            return (round(max(0, c[target]-.05), 10), -round(c["acc"], 10),
                    round(c[target], 10), round(c["offset"], 10), c["K"], c["E"])
        best = min(candidates, key=key)
        policies[name] = (best["K"], best["E"])
    def cost(t):
        d = p >= t
        return (3*((y == 1) & ~d).sum()+((y == 0) & d).sum(),
                -(d == y).sum(), abs(t-.5), t)
    common = min(grid, key=cost)
    policies["P3"] = (common, common)
    return policies


def evaluate(y, p, g, policies, boots):
    rows, counts, base = [], [], None
    for name, thresholds in policies.items():
        dec = p >= np.array(thresholds)[g]
        pts, sims = [], []
        for i in (0, 1, 2):
            ix = np.flatnonzero(g == i) if i < 2 else np.arange(len(g))
            ix_b = boots[i] if i < 2 else np.hstack(boots)
            pts.append(measures(y[ix], p[ix], dec[ix]))
            sims.append(measures(y[ix_b], p[ix_b], dec[ix_b]))
            counts.append(dict(policy=name, group=["K","E","Tum"][i],
                               n=len(ix), TP=int((y[ix]*dec[ix]).sum()),
                               FP=int(((1-y[ix])*dec[ix]).sum()),
                               FN=int((y[ix]*(~dec[ix])).sum()),
                               TN=int(((1-y[ix])*(~dec[ix])).sum())))
        for m in METRICS:
            for label, v, b in zip(GROUPS, [pts[0][m], pts[1][m], pts[1][m]-pts[0][m], pts[2][m]],
                                   [sims[0][m], sims[1][m], sims[1][m]-sims[0][m], sims[2][m]]):
                rows.append(dict(policy=name, group=label, metric=m, **summary(v, b)))
        if name == "P0":
            base = (pts, sims)
    return rows, counts, base


def identity(k, e):
    def f(prevalence, tpr, ppv):
        return div(prevalence, 1-prevalence) * div(1-ppv, ppv) * tpr
    fk = f(k["prevalence"], k["TPR"], k["PPV"])
    fe = f(e["prevalence"], e["TPR"], e["PPV"])
    # Kadın grubu referanstır. İlk adımda yalnızca taban oranı değişir.
    swap = f(e["prevalence"], k["TPR"], k["PPV"])
    swap_fnr = f(e["prevalence"], e["TPR"], k["PPV"])
    reverse = f(k["prevalence"], e["TPR"], e["PPV"])
    # Sıra bağımlılığını gidermek için üç terimin altı değiştirme sırasını ortala.
    keys = ["prevalence", "TPR", "PPV"]
    sh = {key: 0.0 for key in keys}
    for order in permutations(keys):
        state = {key: k[key] for key in keys}
        before = fk
        for key in order:
            state[key] = e[key]
            after = f(*(state[t] for t in keys))
            sh[key] += (after-before)/6
            before = after
    return dict(sh_base=sh["prevalence"], sh_tpr=sh["TPR"], sh_ppv=sh["PPV"],
                sh_fraction=div(sh["prevalence"],fe-fk),
                fpr_k=fk, fpr_e=fe, base=swap-fk, tpr=swap_fnr-swap,
                ppv=fe-swap_fnr, total=fe-fk, fraction=div(swap-fk, fe-fk),
                base_reverse=fe-reverse, swapped=swap)


def calibration(y, p, g, boots):
    rows = []
    for b, (low, up) in enumerate([(0,1/3),(1/3,2/3),(2/3,1.0000001)]):
        def bin_stats(ix):
            sel = (p[ix] >= low) & (p[ix] < up)
            n = sel.sum(axis=-1)
            return (n, div((sel*p[ix]).sum(axis=-1), n), div((sel*y[ix]).sum(axis=-1), n))
        points = [bin_stats(np.flatnonzero(g == k)) for k in (0,1)]
        sims = [bin_stats(ix) for ix in boots]
        for label, i in [("K",0),("E",1),("E-K",2)]:
            for j, metric in [(1,"mean_score"),(2,"observed"),(3,"bias")]:
                def value(x):
                    return x[1]-x[2] if j==3 else x[j]
                v = value(points[i]) if i < 2 else value(points[1])-value(points[0])
                s = value(sims[i]) if i < 2 else value(sims[1])-value(sims[0])
                rows.append(dict(bin=b+1, group=label, metric=metric,
                                 n=points[i][0] if i<2 else None, **summary(v,s)))
    return rows


def probe_scores(x, g, tr, te, oof, test, blind_oof, blind_test, boots):
    data = x.drop(columns="sex")
    cats = ["cp","fbs","restecg","exang","slope","ca","thal"]
    cont = [c for c in data if c not in cats]
    prep = ColumnTransformer([
        ("categorical",make_pipeline(SimpleImputer(strategy="most_frequent"),
             OneHotEncoder(handle_unknown="ignore")),cats),
        ("continuous",make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),cont)])
    fit = make_pipeline(prep, LogisticRegression(max_iter=2000)).fit(data.iloc[tr], g[tr])
    probes = {"X_without_sex": fit.predict_proba(data.iloc[te])[:,1]}
    for tag, train, test_s in [("score",oof,test),("blind_score",blind_oof,blind_test)]:
        lr = make_pipeline(StandardScaler(), LogisticRegression()).fit(train[:,None],g[tr])
        probes[tag] = lr.predict_proba(test_s[:,None])[:,1]
    # Mann–Whitney gösterimi: aynı hastalardan gelen üç AUC eşlenik olarak örneklenir.
    idx = [np.flatnonzero(g[te]==i) for i in (0,1)]
    local = [np.searchsorted(idx[i], boots[i]) for i in (0,1)]
    rows, estimates = [], {}
    for tag, values in probes.items():
        diff = values[idx[1],None] - values[idx[0]][None,:]
        concordance = (diff>0) + .5*(diff==0)
        boot = concordance[local[1][:,:,None], local[0][:,None,:]].mean(axis=(1,2))
        auc = roc_auc_score(g[te], values)
        estimates[tag] = (auc, boot)
        rows.append(dict(probe=tag, **summary(auc,boot)))
    for tag in ["score","blind_score"]:
        a,b = estimates[tag]
        c,d = estimates["X_without_sex"]
        rows.append(dict(probe="X_minus_"+tag, **summary(c-a,d-b)))
    a,b=estimates["score"]
    c,d=estimates["blind_score"]
    rows.append(dict(probe="score_minus_blind", **summary(a-c,b-d)))
    return rows


def contributions(pipe, x, tr, te, g, boots):
    # Aynı arka plan ve eşlenik permütasyonlarla olasılık ve 0,50 kararını ayrıştır.
    rng = np.random.default_rng(804)
    references = rng.choice(tr, 16, replace=False)
    imp, gb = pipe.steps[0][1], pipe.steps[1][1]
    bg, cases = imp.transform(x.iloc[references]), imp.transform(x.iloc[te])
    n,d = cases.shape
    orders = [rng.permutation(d) for _ in range(24)]
    orders += [order[::-1] for order in orders]
    phi = np.zeros((n,d,2))
    def output(a):
        p = gb.predict_proba(a)[:,1].reshape(n,len(bg))
        return np.stack([p.mean(axis=1),(p>=.5).mean(axis=1)], axis=-1)
    for order in orders:
        mixed = np.tile(bg, (n,1))
        prev = output(mixed)
        for j in order:
            mixed[:,j] = np.repeat(cases[:,j],len(bg))
            current = output(mixed)
            phi[:,j] += current-prev
            prev=current
    phi /= len(orders)
    final = gb.predict_proba(cases)[:,1]
    prior = gb.predict_proba(bg)[:,1]
    assert np.allclose(phi.sum(axis=1), np.column_stack([final-prior.mean(),
                       (final>=.5).astype(float)-(prior>=.5).mean()]))
    rows=[]
    for m,tag in enumerate(["score","high"]):
        for j,feat in enumerate(x.columns):
            v=phi[:,j,m]
            diff=v[g[te]==1].mean()-v[g[te]==0].mean()
            boot=v[boots[1]].mean(axis=1)-v[boots[0]].mean(axis=1)
            rows.append(dict(quantity=tag, feature=feat, **summary(diff,boot)))
    return rows


def main():
    OUT.mkdir(exist_ok=True)
    x,y,g = load_data()
    tr,te = train_test_split(np.arange(len(y)), test_size=.2, stratify=y, random_state=42)
    assert (len(tr),len(te))==(242,61) and not set(tr).intersection(te)
    folds = list(StratifiedKFold(5,shuffle=True,random_state=808).split(tr,2*g[tr]+y[tr]))
    full, oof, p = model_scores(x,y,tr,te,folds)
    _, boof, bp = model_scores(x.drop(columns="sex"),y,tr,te,folds)
    policies = select_policies(y[tr], oof, g[tr])
    train_rows = []
    for tag,thresholds in policies.items():
        d=oof >= np.array(thresholds)[g[tr]]
        for group,mask in [("K",g[tr]==0),("E",g[tr]==1),("Tum",np.ones(len(tr),bool))]:
            train_rows.append(dict(policy=tag,group=group, threshold_K=thresholds[0],
                    threshold_E=thresholds[1], **measures(y[tr][mask],oof[mask],d[mask])))
    boots=bootstrap_indices(g[te],np.random.default_rng(805))
    rows, counts, (pts,sims) = evaluate(y[te],p,g[te],policies,boots)
    with np.errstate(invalid="ignore", divide="ignore"):
        point,sim=identity(*pts[:2]),identity(*sims[:2])
    for i,key in enumerate(["fpr_k","fpr_e"]):
        assert np.isclose(point[key],pts[i]["FPR"])
    assert np.isclose(sum(point[k] for k in ("base","tpr","ppv")),point["total"])
    assert np.isclose(point["sh_base"]+point["sh_tpr"]+point["sh_ppv"],point["total"])
    comparisons=[]
    for name,score in [("full",p),("without_sex",bp)]:
        for quantity,vals in [("score",score),("high",(score>=.5).astype(float))]:
            means=[vals[g[te]==i].mean() for i in (0,1)]
            batches=[vals[ix].mean(axis=1) for ix in boots]
            for label,v,b in zip(GROUPS[:3], [*means,means[1]-means[0]], [*batches,batches[1]-batches[0]]):
                comparisons.append(dict(model=name,quantity=quantity,group=label,**summary(v,b)))
    prevalence_rows=[]
    for split,ids in [("all",np.arange(len(y))),("train",tr),("test",te)]:
        bb=boots if split=="test" else bootstrap_indices(g[ids], np.random.default_rng(810))
        means=[y[ids][g[ids]==k].mean() for k in (0,1)]
        bs=[y[ids][j].mean(axis=1) for j in bb]
        for i,group in enumerate(GROUPS[:3]):
            mask=g[ids]==i
            v=means[i] if i<2 else means[1]-means[0]
            b=bs[i] if i<2 else bs[1]-bs[0]
            prevalence_rows.append(dict(split=split,group=group,n=int(mask.sum()) if i<2 else None,
                    positive=int(y[ids][mask].sum()) if i<2 else None,**summary(v,b)))
    tables = dict(group_scores=comparisons, prevalence=prevalence_rows, metrics=rows, counts=counts, training=train_rows,
                  identity=[dict(term=k,**summary(v,sim[k])) for k,v in point.items()],
                  calibration=calibration(y[te],p,g[te],boots),
                  probes=probe_scores(x,g,tr,te,oof,p,boof,bp,boots),
                  contributions=contributions(full,x,tr,te,g,boots))
    for name, records in tables.items():
        pd.DataFrame(records).to_csv(OUT / (name+".csv"),index=False,float_format="%.10g")
    data=[]
    for split,ids,score,blind in [("train_oof",tr,oof,boof),("test",te,p,bp)]:
        for i,prob,b in zip(ids,score,blind):
            data.append(dict(row=int(i),split=split,group=int(g[i]),y=int(y[i]),
                             score=prob,score_without_sex=b))
    pd.DataFrame(data).to_csv(OUT/"scores.csv",index=False,float_format="%.12g")
    meta=dict(seed_split=42,seed_folds=808,bootstrap=N_BOOT,policies=policies,
              auc_test=roc_auc_score(y[te],p),auc_no_sex=roc_auc_score(y[te],bp),
              missing=x.isna().sum().to_dict())
    (OUT/"run.json").write_text(json.dumps(meta,indent=2),encoding="utf8")
    print(json.dumps(meta,indent=2))


if __name__=="__main__":
    main()
