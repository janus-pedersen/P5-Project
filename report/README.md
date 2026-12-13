# Building the project report

Run the following command at the repository root with a full TeX Live installation, including Biber, minted and latexmk. The build reads the shared packet definition from the code directory and writes `main.pdf` in the repository root.

```sh
latexmk -pdf -file-line-error -halt-on-error -interaction=nonstopmode report/main.tex
```

## Reproducing the figures

The report includes the rendered figures. To redraw the diagrams and plots, run these scripts from the repository root with Python 3, Matplotlib and NumPy.

```sh
python3 report/figures/architecture/draw.py
python3 report/figures/edge-device/inventory.py
python3 report/data/rfid-range/plot.py
python3 report/figures/gps-antenna/plot_pattern.py
python3 report/figures/gps-comparison/plot.py
python3 report/data/gps-comparison-2026-12-11/other_passes.py
```

The [architecture notes](figures/architecture/) identify the source files behind each diagram. The [RFID procedure](data/rfid-range/method.md), [antenna comparison](data/gps-antenna/) and [road comparison](data/gps-comparison-2026-12-11/) explain the measurements. The published road data contain distances and times. Repeating the projection from original coordinates requires the private exports.

To regenerate the two 3D illustrations, run Blender in background mode with each Python script below, then use Pillow and Matplotlib to add the dimensions and labels.

```sh
blender -b -P report/figures/system-overview/render_van.py
blender -b -P report/figures/gps-antenna/render_helix.py
python3 report/figures/system-overview/compose.py
```
