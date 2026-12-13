"""Rebuild the system diagrams with Python and Matplotlib. All dimensions in layout units."""
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Polygon, Rectangle

OUT = Path(__file__).parent
INK, LINE, BLUE, TEAL = '#211a52', '#3c5064', '#335886', '#08665f'
ICE, MINT, CLOUD = '#f1f5fb', '#eff8f5', '#f5f6f8'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'pdf.fonttype': 42, 'svg.fonttype': 'path'})


def canvas(height):
    global fig, ax
    fig, ax = plt.subplots(figsize=(6.6, height/100))
    fig.subplots_adjust(0, 0, 1, 1)
    ax.set(xlim=(0, 660), ylim=(height, 0))
    ax.axis('off')


def save(name):
    for suffix in ['pdf', 'png']:
        fig.savefig(OUT / (name+'.'+suffix), dpi=220, facecolor='white')
    plt.close(fig)


def text(x, y, label, size=10, colour=INK, bold=False, align='center'):
    ax.text(x, y, label, ha=align, va='center', color=colour, fontsize=size,
            weight='bold' if bold else 'normal', linespacing=1.2)


def line(*pts, colour=LINE, dashed=False, width=1):
    ax.plot(*zip(*pts), c=colour, lw=width, linestyle=(0, (4, 3)) if dashed else '-',
            solid_capstyle='butt', dash_capstyle='butt')


def arrow(*pts, dashed=False, filled=True):
    # UML replies and dependencies have open arrowheads.
    if len(pts) > 2:
        line(*pts[:-1], dashed=dashed)
    ax.annotate('', xy=pts[-1], xytext=pts[-2],
                arrowprops=dict(arrowstyle='-|>' if filled else '->', color=LINE,
                                lw=1.05, mutation_scale=11, shrinkA=0, shrinkB=0,
                                linestyle=(0, (4, 3)) if dashed else '-'))


def process(x, y, n, title, w=166):
    ax.add_patch(FancyBboxPatch((x-w/2, y-41), w, 82,
                 boxstyle='round,pad=0,rounding_size=9', lw=1, ec=BLUE, fc=ICE))
    line((x-w/2, y-16), (x+w/2, y-16), colour=BLUE, width=.85)
    text(x, y-28, str(n)+'.0', 10, BLUE, True)
    text(x, y+12, title, 10.1, INK, True)


def store(x, y, w, num, name):
    left, right = x-w/2, x+w/2
    ax.add_patch(Rectangle((left, y-23), w, 46, fc=MINT, ec='none'))
    line((right, y-23), (left, y-23), (left, y+23), (right, y+23), colour=TEAL)
    line((left+39, y-23), (left+39, y+23), colour=TEAL)
    text(left+19, y, num, 10, TEAL, True)
    text(x+19, y, name, 10, TEAL, True)


def entity(x, y, title, w=130):
    ax.add_patch(Rectangle((x-w/2, y-27), w, 54, fc=CLOUD, ec=LINE, lw=1))
    text(x, y, title, 10, INK, True)


def flow():
    canvas(447)
    entity(69, 54, 'RFID reader')
    entity(591, 54, 'GPS receiver')
    process(330, 54, 1, 'Update inventory\nand route', 172)
    arrow((135, 54), (242, 54))
    text(189, 39, 'Tag replies', 9.5)
    arrow((525, 54), (418, 54))
    text(472, 39, 'Time, fixes', 9.5)
    store(114, 157, 212, 'D01', 'Local packets')
    arrow((193, 133), (193, 86), (242, 86))
    text(95, 107, 'Last snapshot, later events\nand last saved position', 9.25)
    arrow((330, 96), (330, 157), (222, 157))
    text(345, 128, 'Events, snapshots\nand positions', 9.7, align='left')
    process(114, 270, 2, 'Send pending\npackets')
    arrow((64, 181), (64, 227))
    text(54, 204, 'Unsent\npackets', 9.3, align='right')
    arrow((148, 228), (148, 182))
    text(158, 204, 'Delivery flag', 9.3, align='left')
    process(546, 270, 3, 'Validate and\nstore batch')
    arrow((198, 250), (461, 250))
    text(330, 235, 'Packet batch')
    arrow((462, 290), (199, 290))
    text(330, 306, 'Acknowledgement')
    store(554, 395, 202, 'D02', 'Server records')
    arrow((546, 312), (546, 370))
    text(554, 342, 'Packets,\ntag references', 9.25, align='left')
    process(306, 395, 4, 'Retrieve tool\nand route data', 151)
    arrow((452, 395), (383, 395))
    text(417, 379, 'Records', 9.25)
    entity(56, 395, 'Web client', 106)
    arrow((110, 380), (229, 380))
    text(169, 365, 'Query', 9.5)
    arrow((229, 411), (111, 411))
    text(169, 427, 'History', 9.5)
    save('data-flow')


def package(x, y, w, name, shared=False):
    fg, bg = (TEAL, MINT) if shared else (BLUE, ICE)
    l, r = x-w/2, x+w/2
    ax.add_patch(Polygon([(l, y), (l+w*.34, y), (l+w*.34, y+14), (r, y+14),
                          (r, y+62), (l, y+62)], closed=True, fc=bg, ec=fg, lw=1))
    line((l, y+14), (l+w*.34, y+14), colour=fg)
    text(x, y+38, name, 10.25, fg, True)


def packages():
    canvas(216)
    for x, w, name in [(76, 146, 'edge/sensors'), (238, 128, 'edge/sync'),
                       (382, 99, 'web'), (596, 116, 'server')]:
        package(x, 6, w, name)
    package(235, 148, 180, 'contract', True)
    package(569, 148, 163, 'database', True)
    for start, end in [((76, 69), (177, 146)), ((238, 69), (238, 160)),
                       ((382, 69), (286, 160)), ((548, 69), (317, 160)),
                       ((596, 69), (596, 160)), ((433, 44), (536, 44))]:
        arrow(start, end, dashed=True, filled=False)
    save('packages')


def sequence():
    canvas(438)
    ax.add_patch(Rectangle((2, 2), 656, 434, fc='white', ec=LINE, lw=.9))
    ax.add_patch(Polygon([(2, 2), (237, 2), (237, 21), (226, 32), (2, 32)],
                         closed=True, fc=CLOUD, ec=LINE, lw=.9))
    text(21, 17, 'sd', 10.2, INK, True)
    text(131, 17, 'Deliver a tool registration', 10)
    xs = [65, 212, 355, 502, 611]
    for x, name, w in zip(xs, ['sensors', 'sync', 'SQLite', 'Server API', 'D1'], [96, 93, 93, 109, 65]):
        ax.add_patch(Rectangle((x-w/2, 48), w, 38, fc=ICE, ec=BLUE, lw=.9))
        text(x, 67, name, 10.3, INK, True)
        line((x, 87), (x, 423), dashed=True, width=.8, colour='#768493')

    def message(i, j, y, label, reply=False):
        a, b = xs[i], xs[j]
        arrow((a, y), (b, y), dashed=reply, filled=not reply)
        # Keep long labels readable across intermediate lifelines.
        ax.text((a+b)/2, y-13, label, ha='center', va='center', fontsize=9.35, color=INK,
                bbox=dict(fc='white', ec='none', pad=.5))
    message(0, 1, 118, 'POST /readings')
    message(1, 2, 150, 'Insert event')
    message(2, 1, 180, 'Row saved', True)
    message(1, 0, 210, '204 No Content', True)
    # A UML comment on the sync lifeline separates the two tasks.
    line((212, 220), (366, 220), dashed=True, width=.85)
    ax.add_patch(Polygon([(366, 191), (478, 191), (491, 204), (491, 246), (366, 246)],
                         closed=True, fc=MINT, ec=TEAL, lw=.9))
    line((478, 191), (478, 204), (491, 204), colour=TEAL, width=.9)
    text(428, 220, 'Independent\nupload task', 9.5, TEAL)
    message(1, 2, 248, 'Read queue')
    message(2, 1, 278, 'Unsent packets', True)
    message(1, 3, 312, 'POST /api/device/data')
    message(3, 4, 338, 'Write batch')
    message(4, 3, 365, 'Saved', True)
    message(3, 1, 391, '200 OK, success = true', True)
    message(1, 2, 420, 'Mark as sent')
    save('sequence')


if __name__ == '__main__':
    flow()
    packages()
    sequence()
