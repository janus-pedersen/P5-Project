"""Reproduce the two southbound profiles from the reduced device export."""
from datetime import datetime
import csv
from pathlib import Path
from statistics import median

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'data/gps-comparison-2026-12-11/positions.csv'
with DATA.open() as f:
    rows = list(csv.DictReader(f))

plt.rcParams.update({'font.size': 10, 'font.family': 'DejaVu Sans', 'pdf.fonttype': 42,
                     'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.edgecolor': '#7b8892', 'axes.labelcolor': '#172d44',
                     'xtick.color': '#364759', 'ytick.color': '#364759'})
fig, ax = plt.subplots(figsize=(6.55, 3.46), layout='constrained')
ax.set(xlim=(-15, 1055), ylim=(-.45, 20.25), xticks=range(0, 1001, 200),
       yticks=range(0, 21, 5), xlabel='Distance south along Jonstrupvej (m)',
       ylabel='Distance to centre line (m)')
ax.grid(axis='y', color='#dce2e7', lw=.8)
ax.set_axisbelow(True)
for period, label, colour, marker, style in [
    ('night', 'Before repair', '#a54813', 'o', '--'),
    ('evening', 'After repair', '#00658f', 's', '-')]:
    full = [r for r in rows if r['period'] == period]
    sample = [r for r in full if r['along_m']]
    x = [float(r['along_m']) for r in sample]
    y = [float(r['distance_m']) for r in sample]
    estimates = [float(r['estimate_m']) for r in full if r['estimate_m']]
    delays = [(datetime.fromisoformat(r['received']) - datetime.fromisoformat(r['recorded'])).total_seconds()
              for r in full]
    assert x == sorted(x)
    print(period, len(full), 'records, estimates', len(estimates), 'median',
          round(median(estimates), 1) if estimates else None, 'largest delay (s)', max(delays))
    print(len(y), 'road points, median (m)', round(median(y), 1), 'max (m)', round(max(y), 1),
          'at', round(x[y.index(max(y))]), 'm, within 5 m', sum(d <= 5 for d in y),
          'over 10 m', sum(d > 10 for d in y))
    ax.plot(x, y, marker=marker, markersize=5, markeredgecolor='white', markeredgewidth=.65,
            color=colour, lw=1.6, linestyle=style, label=f'{label}  (n = {len(y)})')
    peak = x[y.index(max(y))], max(y)
    ax.annotate(f'{peak[1]:.1f} m', xy=peak, xytext=(12, 3) if period=='night' else (57, 6),
                textcoords='offset points', weight='bold', color=colour, va='center',
                arrowprops=dict(arrowstyle='-', lw=.8, color=colour, shrinkA=2, shrinkB=4),
                bbox=dict(fc='white', ec='none', pad=.5))
ax.legend(loc='upper right', frameon=False, handlelength=2.8)
fig.savefig(HERE / 'southbound.pdf')
fig.savefig(HERE / 'southbound.png', dpi=240)
