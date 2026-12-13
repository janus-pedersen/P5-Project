"""Plots results.csv into plots/read-rate.pdf and plots/rssi.pdf (and .png).

Usage: python3 plot.py   (needs matplotlib: pip install matplotlib)
"""
import csv
from collections import defaultdict
from pathlib import Path

import matplotlib.pyplot as plt

HERE = Path(__file__).parent
# Okabe-Ito colours (safe for colour blindness), plus a marker and line style each so the
# plots still read when printed in black and white.
SERIES = {
    '1': ('Antenna facing the tag', '#0072B2', 'o', '-'),
    '2': ('Antenna facing up', '#D55E00', 's', '--'),
}

plt.rcParams.update({
    'font.size': 10,
    'font.family': 'serif',
    'mathtext.fontset': 'dejavuserif',
    'axes.edgecolor': 'black',
    'axes.labelcolor': 'black',
    'xtick.color': 'black',
    'ytick.color': 'black',
    'xtick.direction': 'in',
    'ytick.direction': 'in',
    'xtick.top': True,
    'ytick.right': True,
    'grid.color': '#dddddd',
    'grid.linestyle': ':',
})

rows = list(csv.DictReader(open(HERE / 'results.csv')))


def points(series, key, scale):
    """Every measurement, grouped by distance."""
    by_distance = defaultdict(list)
    for r in rows:
        if r['series'] == series and r[key]:
            by_distance[float(r['distance_cm'])].append(float(r[key]) * scale)
    return dict(sorted(by_distance.items()))


def median(values):
    values = sorted(values)
    middle = len(values) // 2
    return values[middle] if len(values) % 2 else (values[middle - 1] + values[middle]) / 2


def plot(key, ylabel, filename, scale=1, log_x=False):
    fig, ax = plt.subplots(figsize=(6.4, 3.4))
    for series, (label, color, marker, linestyle) in SERIES.items():
        by_distance = points(series, key, scale)
        ax.plot(list(by_distance), [median(v) for v in by_distance.values()], color=color, linewidth=1.4,
                linestyle=linestyle, marker=marker, markevery=[], label=label)
        ax.scatter([d for d, v in by_distance.items() for _ in v], [x for v in by_distance.values() for x in v],
                   color=color, marker=marker, s=16, zorder=3, edgecolors='white', linewidths=0.6)
        # A box where a distance was measured 3 or more times (two readings are just the two dots).
        repeated = {d: v for d, v in by_distance.items() if len(v) >= 3}
        if repeated:
            ax.boxplot(list(repeated.values()), positions=list(repeated), manage_ticks=False, whis=(0, 100),
                       widths=[d * 0.15 if log_x else 4 for d in repeated], zorder=2,
                       boxprops={'color': color}, whiskerprops={'color': color}, capprops={'color': color},
                       medianprops={'color': color, 'linewidth': 1.6})
    if log_x:
        ax.set_xscale('log')
        ticks = [5, 10, 20, 30, 50, 70, 100, 150]
        ax.set_xticks(ticks)
        ax.set_xticklabels([str(t) for t in ticks])
        ax.minorticks_off()
    else:
        # Axes meet at (0, 0); dots on the axis are drawn whole instead of cut in half.
        ax.set_xlim(left=0)
        ax.set_ylim(bottom=0)
        for artist in ax.lines + ax.collections:
            artist.set_clip_on(False)
            artist.set_in_layout(False)
    ax.set_xlabel('Distance from antenna (cm)')
    ax.set_ylabel(ylabel)
    ax.grid(axis='y')
    ax.legend(frameon=True, edgecolor='black', fancybox=False)
    fig.tight_layout()
    out = HERE / 'plots'
    out.mkdir(exist_ok=True)
    for ext in ('pdf', 'png'):
        fig.savefig(out / f'{filename}.{ext}', dpi=200)
    plt.close(fig)


plot('read_rate', 'Scans with a read (%)', 'read-rate', scale=100)
plot('best_rssi_dbm', 'Best RSSI (dBm)', 'rssi', log_x=True)
