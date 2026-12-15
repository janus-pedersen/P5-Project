"""Reproduce the four southbound profiles and summarise the follow-up drives."""
from datetime import datetime
import csv
from pathlib import Path
from statistics import median

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'data/gps-comparison-2026-12-11'


def read(name):
    with (DATA / name).open() as f:
        return list(csv.DictReader(f))


def summary(name, rows):
    estimates = [float(r['estimate_m']) for r in rows if r['estimate_m']]
    delays = [(datetime.fromisoformat(r['received']) - datetime.fromisoformat(r['recorded'])).total_seconds()
              for r in rows]
    print(name, len(rows), 'updates, estimates', len(estimates), 'median',
          round(median(estimates), 1) if estimates else None, 'largest delay (s)', max(delays))


base = read('positions.csv')
later = read('followup.csv')
for period in ('night', 'evening'):
    summary(period, [r for r in base if r['period'] == period])
summary('12–13 December', later)
estimates = [float(r['estimate_m']) for r in later]
print('Estimates above 10 m:', sum(e > 10 for e in estimates), 'maximum (m)', round(max(estimates), 1))
print('Builds (sync, sensors)', {(r['sync'], r['sensors']) for r in read('followup-status.csv')})
batch = [r for r in later if r['received'].startswith('2026-12-12T16:49:')]
print('12 Dec 16:49', len(batch), 'updates received between', min(r['received'] for r in batch),
      'and', max(r['received'] for r in batch))

plt.rcParams.update({'font.size': 9.5, 'font.family': 'DejaVu Sans', 'pdf.fonttype': 42,
                     'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.edgecolor': '#7b8892', 'axes.labelcolor': '#172d44',
                     'xtick.color': '#364759', 'ytick.color': '#364759'})
fig, ax = plt.subplots(figsize=(6.55, 3.55), layout='constrained')
ax.set(xlim=(-15, 1055), ylim=(-.45, 20.25), xticks=range(0, 1001, 200),
       yticks=range(0, 21, 5), xlabel='Distance south along Jonstrupvej (m)',
       ylabel='Distance to centre line (m)')
ax.grid(axis='y', color='#dce2e7', lw=.8)
ax.set_axisbelow(True)
styles = {
    'night': ('#a54813', 'o', '--', 'Pass 1, before repair'),
    'evening': ('#00658f', 's', '-', 'Pass 2, after repair'),
    '12S': ('#008269', '^', '-.', 'Pass 3, after repair'),
    '13S': ('#674492', 'D', ':', 'Pass 4, after repair'),
}
for period in (*styles, '12N', '13N'):
    sample = [r for r in base + later if r['along_m'] and (r.get('period') or r.get('pass')) == period]
    x = [float(r['along_m']) for r in sample]
    y = [float(r['distance_m']) for r in sample]
    assert x == sorted(x, reverse=period.endswith('N'))
    nearest = min(range(len(x)), key=lambda i: abs(x[i]-450))
    print(period, len(y), 'fixes, median (m)', round(median(y), 1), 'max (m)', round(max(y), 1),
          'at', round(x[y.index(max(y))]), 'm, within 5 m', sum(d <= 5 for d in y),
          'over 10 m', sum(d > 10 for d in y), 'near 450 m', round(y[nearest], 1))
    if period not in styles:
        continue
    colour, marker, style, label = styles[period]
    ax.plot(x, y, marker=marker, markersize=5, markeredgecolor='white', markeredgewidth=.65,
            color=colour, lw=1.5, linestyle=style, label=f'{label}  (n = {len(y)})')
    if period in ('night', 'evening'):
        peak = x[y.index(max(y))], max(y)
        ax.annotate(f'{peak[1]:.1f} m', xy=peak, xytext=(12, 3) if period=='night' else (57, 6),
                    textcoords='offset points', weight='bold', color=colour, va='center',
                    arrowprops=dict(arrowstyle='-', lw=.8, color=colour, shrinkA=2, shrinkB=4),
                    bbox=dict(fc='white', ec='none', pad=.5))
ax.legend(loc='upper right', frameon=True, framealpha=1, edgecolor='none', handlelength=2.8)
fig.savefig(HERE / 'southbound.pdf')
fig.savefig(HERE / 'southbound.png', dpi=200)
