"""Summarise the two contextual passes from the reduced offsets."""
import csv
from collections import defaultdict
from pathlib import Path

passes = defaultdict(list)
with Path(__file__).with_name('other-passes.csv').open() as source:
    for row in csv.DictReader(source):
        passes[row['pass']].append((float(row['distance_m']), float(row['along_m'])))

for name, points in passes.items():
    gaps, offsets = zip(*points)
    print(f'{name}: {len(points)} fixes, largest distance {max(gaps):.1f} m, '
          f'from {offsets[0]:.0f} to {offsets[-1]:.0f} m along the section')
