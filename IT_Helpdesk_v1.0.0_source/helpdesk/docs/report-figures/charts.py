import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
for f in fm.findSystemFonts():
    if 'Inter' in f: fm.fontManager.addfont(f)
plt.rcParams.update({'font.family':'Inter','font.size':11,'axes.spines.top':False,'axes.spines.right':False,'axes.edgecolor':'#9aa3b2','axes.labelcolor':'#333','xtick.color':'#555','ytick.color':'#555'})
BLUE='#2f5bd3'; GREY='#b8bfcc'; DARK='#1c2333'; RED='#c4372b'

# 1. Release burn-up
sprints=['Sprint 1','Sprint 2','Sprint 3','Sprint 4']; done=[14,13,12,8]
cum=[sum(done[:i+1]) for i in range(4)]
fig,ax=plt.subplots(figsize=(8,4.2),dpi=200)
ax.bar(sprints,done,color=GREY,width=0.5,label='Points completed in sprint')
ax.plot(sprints,cum,color=BLUE,marker='o',lw=2.5,label='Cumulative points completed')
ax.axhline(47,color=DARK,ls='--',lw=1); ax.text(-0.3,48.2,'MVP scope: 47 points',ha='left',color=DARK,fontsize=10)
for i,(d,c) in enumerate(zip(done,cum)):
    ax.text(i,d/2,str(d),ha='center',va='center',color='white',fontweight='bold'); ax.text(i+0.08,c-3.2,str(c),ha='left',color=BLUE,fontweight='bold')
ax.set_ylim(0,55); ax.set_ylabel('Story points')
ax.set_title('Release burn-up: all 47 MVP points delivered in 4 sprints',loc='left',fontsize=13,fontweight='bold',color=DARK)
ax.legend(frameon=False,loc='upper center',bbox_to_anchor=(0.5,-0.1),ncol=2,fontsize=10)
fig.tight_layout(); fig.savefig('burnup.png'); plt.close(fig)

# 2. Risk dumbbell
risks=[('R-2 SLA / escalation failures',15,10),('R-1 Wrong team routing',12,8),('R-4 Email integration failure',12,6),('R-3 Unauthorized access',10,5),('R-5 Low user adoption',9,9),('R-7 Regression on change (added S2)',9,3),('R-6 Slow under peak load',8,4),('R-8 Escalation stops when server down (added S3)',8,8)]
fig,ax=plt.subplots(figsize=(8.5,4.6),dpi=200)
for i,(n,a,b) in enumerate(risks):
    y=len(risks)-1-i
    ax.plot([b,a],[y,y],color=GREY,lw=3,zorder=1)
    ax.scatter(a,y,color=GREY,s=60,zorder=2); ax.scatter(b,y,color=BLUE,s=70,zorder=3)
    ax.text(a+0.35,y,str(a),va='center',color='#777',fontsize=10)
    ax.text(b-0.35,y,str(b),va='center',ha='right',color=BLUE,fontsize=10,fontweight='bold')
ax.set_yticks(range(len(risks))); ax.set_yticklabels([r[0] for r in risks][::-1])
ax.set_xlim(0,17); ax.set_xlabel('Risk score = Probability × Impact (1–25)')
ax.scatter([],[],color=GREY,s=60,label='First assessed'); ax.scatter([],[],color=BLUE,s=70,label='After Sprint 4')
ax.legend(frameon=False,loc='lower right',fontsize=10)
ax.set_title('Six of eight risks lowered; total score 83 → 53',loc='left',fontsize=13,fontweight='bold',color=DARK)
fig.tight_layout(); fig.savefig('risks.png'); plt.close(fig)

# 3. Load test p99 before/after on 10k tickets
sc=['Agent queue','Employee ticket list','Manager dashboard','Create ticket']
before=[147,2251,8061,196]; after=[134,399,18,148]
import numpy as np
y=np.arange(len(sc))[::-1]
fig,ax=plt.subplots(figsize=(8.5,3.9),dpi=200)
ax.barh(y+0.18,before,height=0.34,color=GREY,label='Before fixes')
ax.barh(y-0.18,after,height=0.34,color=BLUE,label='After fixes')
ax.set_xscale('log'); ax.set_xlim(8,30000); ax.set_ylim(-0.95,3.6)
ax.axvline(500,color=RED,ls='--',lw=1); ax.text(540,-0.75,'target: p99 < 500 ms',color=RED,fontsize=10)
for yy,b,a in zip(y,before,after):
    ax.text(b*1.08,yy+0.18,f'{b:,} ms',va='center',fontsize=9,color='#666')
    ax.text(a*1.08,yy-0.18,f'{a:,} ms',va='center',fontsize=9,color=BLUE,fontweight='bold')
ax.set_yticks(y); ax.set_yticklabels(sc); ax.set_xlabel('99th-percentile latency, ms (log scale) — 10,000 tickets, 50 connections (20 for create)')
ax.legend(frameon=False,loc='lower right',fontsize=10)
ax.set_title('After the Sprint 4 fixes every scenario meets p99 < 500 ms',loc='left',fontsize=13,fontweight='bold',color=DARK)
fig.tight_layout(); fig.savefig('loadtest.png'); plt.close(fig)
print('ok', sum(r[1] for r in risks), sum(r[2] for r in risks))
