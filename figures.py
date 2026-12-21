import csv, numpy as np,matplotlib as mpl
mpl.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image
from matplotlib.ticker import FuncFormatter
from matplotlib.lines import Line2D
T=list(csv.DictReader(open('hourly.csv')))
R=list(csv.DictReader(open('summary.csv')))
navy='#113445'; muted='#496573';teal='#007e77';orange='#bc5229'
mpl.rcParams.update({'font.family':'DejaVu Sans','axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'axes.spines.bottom':False,'text.color':navy,'xtick.color':muted,'ytick.color':muted,'font.size':11,'axes.labelcolor':muted})
fig=plt.figure(figsize=(13,8.5),facecolor='#f6f8f7')
fig.text(.055,.937,'MAKASSAR   /   SOUTH SULAWESI                                     EPA SWMM 5.2.4     +     OPENSTREETMAP',fontsize=10,weight='bold',color=teal)
fig.text(.055,.877,'How rainfall and drainage change modeled access',fontsize=23,weight='bold')
fig.text(.055,.833,'At peak storage, 34 sample points lose a short route in the reference case and 174 under combined stress.',fontsize=12)
ax=fig.add_axes([.10,.53,.84,.205],facecolor='none')
colors=['#007a70','#7954a6','#297cc2','#c45027','#697578']
names=['Reference','Constrained drainage','Heavier rain','Combined stress','Increased drainage']
for i,r in enumerate(R):
 a=[x for x in T if x['scenario']==r['scenario']]
 x=[float(f['hour']) for f in a]; y=[float(f['storage_m3'])/1000 for f in a]
 ax.plot(x,y,color=colors[i],lw=2.7 if i in [0,3] else 2,ls='--' if i==4 else '-',label=names[i])
ax.set_xlim(0,96);ax.set_xticks([0,24,48,72,96],['12 Feb','13 Feb','14 Feb','15 Feb','16 Feb']);ax.set_yticks([0,500,1000]);ax.grid(axis='y',alpha=.27);ax.tick_params(length=0,pad=6)
ax.axvspan(71,96,color='#81989f',alpha=.11);ax.text(84,970,'Dry tail',ha='center',color=muted)
ax.legend(loc='upper left',ncol=2,frameon=False,fontsize=9)
fig.text(.055,.759,'01   Stored water (thousand m³)',weight='bold',fontsize=13)
fig.text(.055,.431,'02   Loss of hospital access within 1.5 km',weight='bold',fontsize=13)
fig.text(.055,.391,'Each scenario uses its own storage peak. Dots use a 15 cm link cutoff. Lines span alternative 20 cm and 10 cm cutoffs.',color=muted,fontsize=10)
ax=fig.add_axes([.291,.147,.647,.22],facecolor='none')
for i,r in enumerate(R):
 a,b,c=[int(r['lost'+k]) for k in ('20','15','10')]
 ax.plot([a,c],[i,i],color=colors[i],lw=4,solid_capstyle='round');ax.scatter([b],[i],s=108,c=colors[i],edgecolors='white',zorder=4);ax.text(c+6,i,f'{b}  ({100*b/1062:.1f}%)',va='center',weight='bold',fontsize=10)
ax.set_xlim(0,254);ax.set_ylim(4.5,-.5);ax.set_yticks(range(5),[f'{x}   /   {r["drain_mm_h"]} mm/h' for x,r in zip(names,R)],fontsize=10);ax.set_xticks([0,50,100,150,200]);ax.grid(axis='x',alpha=.25);ax.tick_params(length=0,pad=6)
fig.text(.055,.068,'Denominator: 1,062 built-area sample points connected in dry conditions. Rain totals: 115.1 mm or 172.65 mm (+50%).',fontsize=10)
fig.text(.055,.038,'Mostafa Sadeghnejad   /   Scenario screening only. No measured flood depths, patient counts or confirmed closures.',fontsize=9,color=muted)
fig.savefig('Comparison.png',dpi=190)
im=Image.open('Comparison.png');im.thumbnail((850,650));im.save('comparison_small.png')
