"""Generate the report figure with Python 3, matplotlib and numpy.

Kraus, Antennas (1988), Sec. 7-7, eqs. 3-4. The increased-directivity
model assumes a cosine element pattern, independent of azimuth. Plot
an upright antenna in a vertical plane. No receiver observations enter
the model. The sky plot uses the logged directions and means only.
"""
import csv
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import patheffects as pe

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'data/gps-antenna/satellite-means.csv'
N, SPACING = 4, 0.23  # turn count and turn spacing in wavelengths
FLOOR = -30
NAVY, GRID, BLUE, COPPER = '#172d44', '#bac8d1', '#006592', '#a8430b'


def gain(elevation):
    """Normalised power in dB. Elevation is in degrees above the horizon."""
    mu = np.sin(np.deg2rad(elevation))
    u = np.pi * (SPACING * (1 - mu) + 1 / (2 * N))
    field = mu * np.sin(np.pi / (2 * N)) * np.sin(N * u) / np.sin(u)
    with np.errstate(divide='ignore'):
        return 20 * np.log10(np.abs(field))


def observations():
    with DATA.open() as f:
        rows = list(csv.DictReader(f))
    for config in ('patch', 'patch_plate', 'helix_v1', 'helix_v2'):
        top = sorted((float(r['mean_cno_dbhz']) for r in rows
                      if r['configuration'] == config), reverse=True)[:4]
        print(config, 'best %.1f, top four %.1f' % (top[0], np.mean(top)))
    return [r for r in rows if r['configuration'] == 'helix_v2'
            and int(r['samples']) == 60 and r['elevation_deg'] and r['azimuth_deg']]


def label(ax, x, y, text, size=9, **kw):
    return ax.text(x, y, text, ha='center', va='center', fontsize=size, zorder=6,
                   path_effects=[pe.withStroke(linewidth=2.3, foreground='white')], **kw)


def xy(degrees, radius):
    angle = np.deg2rad(degrees)
    return radius * np.sin(angle), radius * np.cos(angle)


def plot():
    data = observations()
    el = np.linspace(0, 90, 9001)
    half = 10 * np.log10(0.5)
    limit = np.interp(half, gain(el[el >= 45]), el[el >= 45])
    off = 90 - limit
    print('Half-power elevation %.3f, beamwidth %.3f, 45 deg %.3f dB' %
          (limit, 2 * off, gain(45)))
    plt.rcParams.update({'text.color': NAVY, 'font.family': 'DejaVu Sans',
                         'pdf.fonttype': 42, 'font.size': 9})
    fig = plt.figure(figsize=(7.1, 3.15))
    a = fig.add_axes([.01, .025, .515, .842])
    b = fig.add_axes([.552, .025, .446, .842])
    for ax in (a, b):
        ax.set_aspect('equal')
        ax.axis('off')
    fig.text(.267, .93, 'Modelled relative gain (dB)', ha='center', weight='bold', fontsize=10)
    fig.text(.775, .93, 'Observed C/N₀ (dB-Hz)', ha='center', weight='bold', fontsize=10)

    # Symmetric vertical cut. In this dB diagram the centre is the plotting floor.
    a.set(xlim=(-1.19, 1.19), ylim=(-.36, 1.34))
    angle = np.linspace(-90, 90, 1801)
    for r in (1/3, 2/3, 1):
        a.plot(*xy(angle, r), lw=.8, color=GRID)
    for theta in range(-90, 91, 30):
        a.plot(*xy(theta, np.array([0, 1])), color=GRID, lw=.7)
        if abs(theta) < 90:
            label(a, *xy(theta, 1.12), 'Zenith' if theta == 0 else f'{90-abs(theta)}°')
    for radius, db in [(0, '−30'), (1/3, '−20'), (2/3, '−10'), (1, '0')]:
        for side in (-1, 1) if radius else (1,):
            label(a, radius*side, -.084, db, size=8)
    label(a, 0, -.25, 'Horizon', size=9)
    radius = np.clip((gain(90 - np.abs(angle)) - FLOOR) / -FLOOR, 0, 1)
    a.fill(*xy(angle, radius), color='#e2f1f7', zorder=0)
    a.plot(*xy(angle, radius), color=BLUE, lw=2, zorder=3)
    r = 1 + half / -FLOOR
    for theta in [-off, off]:
        a.plot(*xy(theta, np.array([0, r])), ls=(0, (3, 2)), color=COPPER, lw=1.1)
        a.scatter(*xy(theta, r), s=27, c=COPPER, edgecolor='white', linewidth=.7, zorder=5)
    a.plot(*xy(np.linspace(-off, off, 100), .54), color=COPPER, lw=1)
    label(a, 0, .54, f'{2*off:.0f}°', size=9, color=COPPER, weight='bold')
    a.plot([.46, .74], [.796, .796], color=COPPER, lw=.8)
    label(a, .84, .796, '−3 dB', size=8, color=COPPER)

    # Sky coordinates: clockwise from north, zenith at centre.
    b.set(xlim=(-1.28, 1.28), ylim=(-1.22, 1.22))
    for elev in (0, 30, 60):
        b.add_patch(plt.Circle((0, 0), 1-elev/90, ec=GRID, fill=False, lw=.85))
    for az in range(0, 360, 45):
        b.plot(*xy(az, np.array([0, 1])), lw=.65, color=GRID)
    for az, direction in enumerate('NESW'):
        label(b, *xy(90*az, 1.115), direction, weight='bold')
    for elev in (30, 60):
        label(b, *xy(59, 1-elev/90), f'{elev}°', size=8)
    offsets = {8:(.01, .155), 3:(-.18, -.11), 2:(-.086, .153),
               27:(.215, -.02), 1:(-.202, .13), 22:(-.18, .115)}
    for row in data:
        x, y = xy(float(row['azimuth_deg']), 1 - float(row['elevation_deg'])/90)
        dx, dy = offsets[int(row['prn'])]
        b.scatter(x, y, s=35, c=COPPER, edgecolor='white', linewidth=.75, zorder=4)
        label(b, x+dx, y+dy, row['mean_cno_dbhz'], weight='bold', size=9)
    for ext in ('pdf', 'png'):
        fig.savefig(HERE / ('helix-pattern.' + ext), dpi=320, bbox_inches='tight',
                    pad_inches=.025)
    plt.close(fig)


if __name__ == '__main__':
    plot()
