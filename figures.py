"""Raporda kullanılan şekilleri denetim sonuçlarından yeniden üretir."""
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
RESULT = ROOT / "results"
TEAL, ORANGE, INK = "#006C72", "#A64D20", "#192F3E"
plt.rcParams.update({"font.size":10, "font.family":"DejaVu Sans", "axes.spines.top":False,
                     "axes.spines.right":False,"axes.labelcolor":INK,"text.color":INK,
                     "axes.edgecolor":"#80919B","xtick.color":INK,"ytick.color":INK})


def identity_plot():
    m=pd.read_csv(RESULT/"metrics.csv").query("policy == 'P0'").pivot(index="group",columns="metric",values="value")
    ppv=m.loc["E","PPV"]
    fig,ax=plt.subplots(figsize=(7.0,2.55),layout="constrained")
    fnr=np.linspace(0,1,201)
    def line(g, q):
        p=m.loc[g,"prevalence"]
        return 100*p/(1-p)*(1-q)/q*(1-fnr)
    ax.fill_between(100*fnr,line("K",ppv+.05),line("K",ppv-.05),color=TEAL,alpha=.12,
                    label="Kadın, PPV %75–85")
    for g,color,label,style in [("E",ORANGE,"Erkek taban oranı","-"),("K",TEAL,"Kadın taban oranı","--")]:
        ax.plot(100*fnr,line(g,ppv),color=color,ls=style,lw=2,label=label+" · PPV %80")
        ax.scatter(100*m.loc[g,"FNR"],100*m.loc[g,"FPR"],color=color,s=48,zorder=4,
                   clip_on=False,marker="o" if g=="E" else "s")
    ax.annotate("Erkek (4,8; 25,0)",(100*m.loc["E","FNR"],25),xytext=(13,28.2),fontsize=9)
    ax.annotate("Kadın (14,3; 0,0)",(100*m.loc["K","FNR"],0),xytext=(19,2.1),fontsize=9)
    ax.set(xlabel="Yanlış negatif oranı (%)",ylabel="Yanlış pozitif oranı (%)",xlim=(0,100),ylim=(0,32))
    ax.grid(axis="y",alpha=.2)
    ax.legend(loc="upper right",fontsize=8.3,frameon=False)
    fig.savefig(RESULT/"ozdeslik.png",dpi=220); plt.close(fig)


def feature_plot():
    df=pd.read_csv(RESULT/"contributions.csv").query("quantity=='high'").copy()
    df=df.loc[df.value.abs().nlargest(6).index].sort_values("value")
    fig,ax=plt.subplots(figsize=(7.0,2.48),layout="constrained")
    ax.axvline(0,color="#808E97",lw=1)
    for i,row in enumerate(df.itertuples()):
        col=ORANGE if row.feature=="sex" else TEAL
        ax.plot([100*row.lo,100*row.hi],[i,i],color=col,lw=2)
        ax.scatter(row.value*100,i,color=col,s=36,zorder=3)
    labels={"thal":"Talyum testi (thal)","ca":"Damar sayısı (ca)","sex":"Kayıtlı cinsiyet (sex)",
            "cp":"Göğüs ağrısı tipi (cp)","oldpeak":"ST çökmesi (oldpeak)","exang":"Efor anjinası (exang)",
            "slope":"ST eğimi (slope)"}
    ax.set_yticks(range(len(df)),[labels.get(k,k) for k in df.feature])
    ax.set_xlabel("Yüksek risk oranı farkına katkı (yüzde puan)")
    ax.set_ylim(-.55,len(df)-.45); ax.grid(axis="x",alpha=.18)
    fig.savefig(RESULT/"oznitelik.png",dpi=220); plt.close(fig)


if __name__=="__main__":
    identity_plot()
    feature_plot()
