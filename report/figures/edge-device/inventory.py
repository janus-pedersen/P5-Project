"""Generate the ordinary tag transitions described in the implementation."""
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

plt.rcParams.update({'font.family': 'DejaVu Sans', 'pdf.fonttype': 42})
fig, ax = plt.subplots(figsize=(6, 1.94))
fig.subplots_adjust(0, 0, 1, 1)
ax.set(xlim=(0, 600), ylim=(0, 194))
ax.axis('off')
ink, line = '#211a52', '#3c5064'


def text(x, y, label, colour=ink, bold=False):
    ax.text(x, y, label, fontsize=10 if bold else 9, color=colour,
            weight='bold' if bold else 'normal', ha='center', va='center')


def state(x, name, colour, fill):
    ax.add_patch(FancyBboxPatch((x-60, 75), 120, 45, boxstyle='round,pad=0,rounding_size=6',
                                edgecolor=colour, facecolor=fill, lw=0.9))
    text(x, 97.5, name, colour, True)


def arrow(*points):
    if len(points) > 2:
        ax.plot(*zip(*points[:-1]), lw=1, color=line)
    ax.annotate('', xy=points[-1], xytext=points[-2],
                arrowprops=dict(arrowstyle='-|>', color=line, lw=1,
                                shrinkA=0, shrinkB=0, mutation_scale=10))


state(63, 'Unlisted', line, '#f4f6f7')
state(290, 'Candidate', '#335886', '#f1f5fb')
state(537, 'Confirmed', '#08665f', '#eff8f5')
arrow((124, 97), (228, 97))
text(176, 113, 'First reply')
arrow((351, 97), (475, 97))
text(413, 121, 'Reply ≥ 10 s')
text(413, 105, 'after first')
arrow((290, 121), (290, 156), (63, 156), (63, 122))
text(176, 173, 'No reply for 60 s')
arrow((537, 74), (537, 39), (63, 39), (63, 73))
text(300, 18, 'No reply for 3 min and ≥ 100 m from last detection')
fig.savefig(Path(__file__).with_name('inventory.pdf'))
