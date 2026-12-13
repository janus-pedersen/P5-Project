"""Label the Blender views at a common print size.

Render ../edge-device/build.py, ../gps-antenna/render_helix.py and render_van.py first, then run
    uv run --with matplotlib --with pillow compose.py
Coordinates use a common 1120-unit page width. The diagram of the Pi header
uses physical pin numbering, in the same orientation as the wiring render.
"""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import patheffects
from matplotlib.patches import Arc, Circle
from PIL import Image

HERE = Path(__file__).resolve().parent
EDGE = HERE.parent / 'edge-device'
INK, LINE = '#192c43', '#435c75'
GPS, RFID = '#964418', '#095f88'
W = 1120


def canvas(height, image, box):
    fig = plt.figure(figsize=(W / 100, height / 100), dpi=250)
    ax = fig.add_axes((0, 0, 1, 1))
    ax.axis('off')
    ax.imshow(Image.open(image), extent=box, interpolation='lanczos')
    ax.set(xlim=(0, W), ylim=(height, 0))
    return ax


def text(ax, x, y, label, size=26, colour=INK, bold=True, align='center'):
    ax.text(x, y, label, color=colour, fontsize=size * .72, weight='bold' if bold else 'normal',
            ha=align, va='center', linespacing=1.14, zorder=5)


def leader(ax, start, end, colour=LINE):
    line, = ax.plot(*zip(start, end), lw=1.45, color=colour, zorder=3)
    line.set_path_effects([patheffects.withStroke(linewidth=3.5, foreground='white')])
    ax.add_patch(Circle(end, 5, fc=colour, ec='white', lw=1.15, zorder=4))


def save(ax, path):
    ax.figure.savefig(path, facecolor='white')
    plt.close(ax.figure)


def installation():
    spots = json.loads((HERE / 'van.json').read_text())
    def point(name):
        x, y = spots[name]
        return x * 1080 - 20, y * 675 + 60

    for clean in (False, True):
        ax = canvas(700, HERE / 'van.png', (-20, 1060, 735, 60))
        if not clean:
            text(ax, 144, 112, 'GPS helix', colour=GPS)
            leader(ax, (144, 137), point('gps_antenna'), GPS)
            text(ax, 581, 37, 'RFID antenna', colour=RFID)
            leader(ax, (581, 62), point('rfid_antenna'), RFID)
            text(ax, 902, 99, 'Raspberry Pi 5')
            leader(ax, (902, 124), point('pi'))
            text(ax, 1053, 340, 'Tagged\ntools', 23, RFID)
            leader(ax, (990, 340), point('tools'), RFID)
        save(ax, HERE.parent / ('system-overview-clean.png' if clean else 'system-overview.png'))


def components():
    ax = canvas(604, EDGE / 'edge-device-clean.png', (0, W, 580, 0))
    text(ax, 208, 30, 'GPS helix', colour=GPS)
    text(ax, 477, 101, 'NEO-6M', colour=GPS)
    leader(ax, (477, 123), (497, 202), GPS)
    text(ax, 736, 165, 'Raspberry Pi 5')
    leader(ax, (735, 188), (599, 308))
    text(ax, 952, 31, 'RFID antenna', colour=RFID)
    text(ax, 185, 551, 'Aluminium reflector', size=24)
    leader(ax, (185, 525), (184, 470))
    text(ax, 509, 551, 'USB-C power from van', size=24)
    leader(ax, (509, 525), (453, 456))
    text(ax, 811, 525, 'R200 reader', colour=RFID)
    leader(ax, (811, 500), (795, 390), RFID)
    save(ax, EDGE / 'edge-device.png')


def wiring():
    ax = canvas(942, EDGE / 'edge-device-wiring-clean.png', (0, W, 760, 0))
    text(ax, 500, 101, 'NEO-6M', colour=GPS, align='left')
    leader(ax, (481, 102), (405, 125), GPS)
    text(ax, 111, 692, 'To GPS helix', size=23, colour=GPS)
    text(ax, 950, 417, 'USB to R200', colour=RFID)
    leader(ax, (951, 444), (848, 541), RFID)
    text(ax, 480, 346, 'GPIO', size=23)
    leader(ax, (480, 366), (480, 458))
    # Contact positions are physical pin numbers, even pins on the outer row.
    ax.axhline(765, lw=1, color='#a5b4c3')
    colours = {4: '#cf3634', 6: '#202730', 32: '#ffffff', 33: '#ffcf24'}
    for pin in range(1, 41):
        x = 172 + ((pin - 1) // 2) * 41
        y = 814 if pin % 2 == 0 else 854
        used = pin in colours
        ax.add_patch(Circle((x, y), 19 if used else 15, fc=colours.get(pin, '#e3eaf0'),
                            ec=INK if used else 'none', lw=1.35))
        if used or pin in (1, 2, 39, 40):
            text(ax, x, y, str(pin), 21 if used else 18, 'white' if pin in (4, 6) else INK)
    text(ax, 139, 814, 'Outer', 21, align='right')
    text(ax, 139, 854, 'Inner', 21, align='right')
    text(ax, 987, 834, 'USB end', 21, align='left')
    for x, label in [(143, '4   5 V'), (370, '6   Ground'), (664, '32   Pi TX → GPS RX'), (958, '33   Pi RX ← GPS TX')]:
        text(ax, x, 907, label, 23)
    save(ax, EDGE / 'edge-device-wiring.png')


def dimensions():
    folder = HERE.parent / 'gps-antenna'
    geom = json.loads((folder / 'winding.json').read_text())
    ax = canvas(630, folder / 'assembly.png', (-72, 460, 597, 27))
    cx, cy = 808, 306
    ax.imshow(Image.open(folder / 'winding.png'), extent=(cx-252, cx+252, cy+270, cy-270),
              interpolation='lanczos')
    ax.imshow(Image.open(folder / 'plan.png'), extent=(337, 673, 467, 107),
              interpolation='lanczos')
    # In plan the legs are at 60, 180 and 300 degrees. y increases downwards.
    ax.add_patch(Arc((505, 287), 94, 94, theta1=184, theta2=296, color=LINE, lw=1.5))
    angle = ax.text(452, 196, '120°', color=INK, fontsize=17, weight='bold',
                    ha='center', va='center', zorder=5)
    angle.set_path_effects([patheffects.withStroke(linewidth=3, foreground='white')])
    scale = 540 / geom['height']
    radius, pitch = geom['diameter'] * scale / 2, geom['pitch'] * scale
    top = cy - geom['turns'] * pitch / 2
    left, right = cx - radius, cx + radius

    def dimension(a, b):
        ax.annotate('', xy=a, xytext=b, arrowprops=dict(arrowstyle='<->', color=LINE,
                    shrinkA=0, shrinkB=0, lw=1.6, mutation_scale=17))

    for x, y in [(left, top+pitch/2), (right, top)]:
        ax.plot([x, x], [53, y-8], lw=1, color=LINE)
    dimension((left, 63), (right, 63))
    text(ax, cx, 26, f"D = {geom['diameter'] * 10:.1f} mm", 25, GPS)
    for y in [top + pitch, top + 2*pitch]:
        ax.plot([right+8, 935], [y, y], lw=1, color=LINE)
    dimension((925, top+pitch), (925, top+2*pitch))
    text(ax, 940, top+pitch*1.5, f"S = {geom['pitch'] * 10:.1f} mm", 23, GPS, align='left')
    text(ax, 194, 600, 'Assembled antenna', 24)
    text(ax, 505, 600, 'Top view', 24)
    text(ax, cx, 600, 'Copper winding', 24)
    save(ax, folder / 'helix-dimensions.png')


if __name__ == '__main__':
    dimensions()
    installation()
    # The report uses photographs for the wiring. Label the optional
    # device renders only when the corresponding Blender outputs exist.
    if (EDGE / 'edge-device-clean.png').exists():
        components()
    if (EDGE / 'edge-device-wiring-clean.png').exists():
        wiring()
