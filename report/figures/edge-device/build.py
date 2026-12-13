"""Builds a 3D overview of the edge device and renders it for the report.

Run from this folder:
    /Applications/Blender.app/Contents/MacOS/Blender -b -P build.py

Render the boards and header first, then run ../system-overview/compose.py to
add print labels and the pin key. Units are centimetres. The tool models and
signal helpers are shared with build_van.py.
"""

import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- scene reset

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 0.01

# ---------------------------------------------------------------- materials

_materials = {}


def mat(name, color, rough=0.5, metal=0.0, emit=0.0):
    if name in _materials:
        return _materials[name]
    m = bpy.data.materials.new(name)
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*color, 1)
        bsdf.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*color, 1)
    _materials[name] = m
    return m


PCB_GREEN = mat('pcb_green', (0.03, 0.30, 0.10), 0.45)
PCB_BLUE = mat('pcb_blue', (0.02, 0.10, 0.45), 0.45)
SILVER = mat('silver', (0.80, 0.80, 0.82), 0.25, 1.0)
GOLD = mat('gold', (0.95, 0.70, 0.30), 0.3, 1.0)
BLACK = mat('black', (0.02, 0.02, 0.02), 0.5)
DARK = mat('dark', (0.06, 0.06, 0.07), 0.6)
USB_BLUE = mat('usb_blue', (0.05, 0.25, 0.85), 0.4)
CERAMIC = mat('ceramic', (0.75, 0.62, 0.42), 0.6)
WHITE = mat('white', (0.85, 0.85, 0.85), 0.5)
ANTENNA = mat('antenna', (0.80, 0.80, 0.78), 0.55)
RED = mat('wire_red', (0.75, 0.04, 0.03), 0.45)
WIRE_BLACK = mat('wire_black', (0.03, 0.03, 0.03), 0.45)
YELLOW = mat('wire_yellow', (0.95, 0.70, 0.02), 0.45)
GREEN = mat('wire_green', (0.05, 0.55, 0.10), 0.45)
CABLE = mat('cable', (0.12, 0.12, 0.13), 0.55)
LED = mat('led', (0.1, 1.0, 0.2), 0.3, emit=6)
LED_RED = mat('led_red', (1.0, 0.1, 0.05), 0.3, emit=6)
WOOD = mat('wood', (0.45, 0.25, 0.10), 0.6)
STEEL = mat('steel', (0.55, 0.56, 0.58), 0.35, 1.0)
GRIP_RED = mat('grip_red', (0.80, 0.08, 0.03), 0.5)
GRIP_YELLOW = mat('grip_yellow', (0.95, 0.65, 0.02), 0.5)
TAG = mat('tag', (0.95, 0.95, 0.93), 0.6)
TAG_INK = mat('tag_ink', (0.35, 0.30, 0.25), 0.4, 0.8)
SIGNAL = mat('signal', (0.10, 0.45, 0.95), 0.4, emit=0.5)
SIGNAL_GPS = mat('signal_gps', (0.95, 0.45, 0.05), 0.4, emit=0.5)
SIGNAL_NET = mat('signal_net', (0.10, 0.65, 0.35), 0.4, emit=0.5)
FOIL = mat('foil', (0.85, 0.65, 0.20), 0.3, 1.0)
PANEL = mat('solar_panel', (0.05, 0.10, 0.35), 0.25, 0.3)
TEXT = mat('text', (0.08, 0.08, 0.10), 0.8)
LEADER = mat('leader', (0.35, 0.35, 0.38), 0.8)

# ---------------------------------------------------------------- helpers


def box(name, size, loc, material, bevel=0.0, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
    o.data.materials.append(material)
    if parent:
        o.parent = parent
    return o


def cyl(name, radius, depth, loc, material, rot=(0, 0, 0), verts=32, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, rotation=rot,
                                        vertices=verts)
    o = bpy.context.object
    o.name = name
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
    bpy.ops.object.shade_smooth()
    o.data.materials.append(material)
    return o


def wire(name, points, radius, material):
    """A smooth cable through the given points."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.resolution_u = 24
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    cu.materials.append(material)
    return o


def line(name, points, radius, material):
    """A straight polyline (for leader lines)."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 2
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for pt, p in zip(sp.points, points):
        pt.co = (*p, 1)
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    cu.materials.append(material)
    return o


def arc(name, center, radius, start_deg, end_deg, material, plane='XZ', thick=0.12):
    """A circular arc, used for the signal waves."""
    n = 32
    pts = []
    for i in range(n + 1):
        a = math.radians(start_deg + (end_deg - start_deg) * i / n)
        u, v = math.cos(a) * radius, math.sin(a) * radius
        c = Vector(center)
        pts.append(c + (Vector((u, 0, v)) if plane == 'XZ' else Vector((u, v, 0))))
    o = line(name, pts, thick, material)
    o.data.bevel_resolution = 4
    o.data.use_fill_caps = True
    return o


# ---------------------------------------------------------------- ground

bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
ground = bpy.context.object
ground.name = 'ground'
ground.is_shadow_catcher = True

# ---------------------------------------------------------------- Raspberry Pi 5 in its case
# Laid out from a photo of the real device: GPIO header along the +y edge with pin 1 at the -x end,
# USB 2, USB 3 and Ethernet on the +x edge, micro HDMI and USB-C power on the -y edge.

PI_W, PI_D, PCB_T = 8.5, 5.6, 0.14
PI_Z = 0.5  # the board sits on stand-offs in the case
pi_top = PI_Z + PCB_T
box('pi_pcb', (PI_W, PI_D, PCB_T), (0, 0, PI_Z + PCB_T / 2), PCB_GREEN, bevel=0.04)
for x in (-PI_W / 2 + 0.35, PI_W / 2 - 2.65):
    for y in (-PI_D / 2 + 0.35, PI_D / 2 - 0.35):
        cyl('pi_hole', 0.17, 0.02, (x, y, pi_top + 0.005), GOLD, verts=16)

# Chips: SoC with heat spreader, RAM, RP1, wifi shield
box('pi_soc', (1.8, 1.7, 0.2), (-0.5, -0.5, pi_top + 0.1), SILVER, bevel=0.05)
box('pi_ram', (1.5, 1.4, 0.12), (-0.4, 1.25, pi_top + 0.06), BLACK, bevel=0.02)
box('pi_rp1', (1.3, 1.3, 0.12), (2.45, 0.7, pi_top + 0.06), BLACK, bevel=0.02)
box('pi_chip', (0.6, 0.6, 0.08), (2.9, -0.5, pi_top + 0.04), BLACK)
box('pi_wifi', (1.3, 1.1, 0.12), (-2.9, 1.6, pi_top + 0.06), SILVER, bevel=0.02)
FFC = mat('ffc', (0.75, 0.62, 0.45), 0.5)
for i, x in enumerate((2.0, 1.4)):
    box(f'pi_camera{i}', (0.35, 1.5, 0.2), (x, -1.9, pi_top + 0.1), FFC)
box('pi_pcie', (1.5, 0.35, 0.2), (-3.95, 0.3, pi_top + 0.1), FFC)
box('pi_fan', (0.3, 0.6, 0.25), (3.45, 2.3, pi_top + 0.125), WHITE)

# USB and Ethernet ports on the short edge
px = PI_W / 2 - 1.0
box('pi_ethernet', (2.1, 1.6, 1.35), (px + 0.15, -1.85, pi_top + 0.675), SILVER, bevel=0.03)
box('pi_ethernet_hole', (0.05, 1.1, 0.8), (px + 1.21, -1.85, pi_top + 0.6), BLACK)
USB_Y = {'usb2': 1.95, 'usb3': 0.1}
for name, y in USB_Y.items():
    box(f'pi_{name}', (1.75, 1.5, 1.6), (px + 0.0, y, pi_top + 0.8), SILVER, bevel=0.03)
    for z in (0.45, 1.15):
        box(f'pi_{name}_slot', (0.05, 1.2, 0.5), (px + 0.88, y, pi_top + z),
            USB_BLUE if name == 'usb3' else BLACK)

# Power and video on the long edge
ey = -PI_D / 2 + 0.35
USBC_X, HDMI_X = -2.9, (-1.25, 0.0)
box('pi_usbc', (0.9, 0.75, 0.33), (USBC_X, ey, pi_top + 0.17), SILVER, bevel=0.1)
for i, x in enumerate(HDMI_X):
    box(f'pi_hdmi{i}', (0.75, 0.75, 0.3), (x, ey, pi_top + 0.15), SILVER, bevel=0.05)

# 40-pin GPIO header along the other long edge. Odd pins are on the inner row.
PITCH = 0.254
GX0 = -PI_W / 2 + 0.35 + 0.4  # pin 1 end, away from the USB ports
GY_OUT, GY_IN = PI_D / 2 - 0.35, PI_D / 2 - 0.35 - PITCH
box('gpio_base', (20 * PITCH, 2 * PITCH, 0.25),
    (GX0 + 9.5 * PITCH, (GY_OUT + GY_IN) / 2, pi_top + 0.125), BLACK)
gpio = {}
for n in range(1, 41):
    col = (n - 1) // 2
    y = GY_IN if n % 2 else GY_OUT
    x = GX0 + col * PITCH
    gpio[n] = Vector((x, y, pi_top + 0.25))
    box(f'gpio_pin{n}', (0.064, 0.064, 0.6), (x, y, pi_top + 0.3), GOLD)

# Status LED and power button on the short edge by pin 1
box('pi_led_act', (0.15, 0.1, 0.06), (-PI_W / 2 + 0.3, -0.6, pi_top + 0.03), LED)
box('pi_button', (0.3, 0.4, 0.2), (-PI_W / 2 + 0.25, -1.2, pi_top + 0.1), BLACK)

# Black case, open on top, with gaps for the ports
CASE = mat('case', (0.025, 0.025, 0.028), 0.55)
CX, CY, CT, CH = 4.625, 3.125, 0.25, PI_Z + 2.0
box('case_base', (2 * CX + CT, 2 * CY + CT, 0.3), (0, 0, 0.15), CASE, bevel=0.08)


def case_wall(name, axis, fixed, lo, hi, gaps):
    """Wall pieces along x or y from lo to hi, leaving the (centre, half width) gaps open."""
    edges = [lo]
    for c, h in sorted(gaps):
        edges += [c - h, c + h]
    edges.append(hi)
    for i in range(0, len(edges), 2):
        a, b = edges[i], edges[i + 1]
        if b - a < 0.05:
            continue
        mid, length = (a + b) / 2, b - a
        if axis == 'x':
            box(f'{name}{i}', (length, CT, CH), (mid, fixed, CH / 2), CASE, bevel=0.05)
        else:
            box(f'{name}{i}', (CT, length, CH), (fixed, mid, CH / 2), CASE, bevel=0.05)


case_wall('case_back', 'x', CY, -CX - CT / 2, CX + CT / 2, [])
case_wall('case_left', 'y', -CX, -CY, CY, [])
case_wall('case_ports', 'y', CX, -CY, CY,
          [(USB_Y['usb2'], 0.85), (USB_Y['usb3'], 0.85), (-1.85, 0.9)])
case_wall('case_front', 'x', -CY, -CX - CT / 2, CX + CT / 2,
          [(USBC_X, 0.65), (HDMI_X[0], 0.5), (HDMI_X[1], 0.5)])

# ---------------------------------------------------------------- GPS module (GY-NEO6MV2)
# Behind the Pi, on the GPIO side, where its wires leave the case

GPS = Vector((-4.0, 9.5, 0))
gps_top = 0.12
box('gps_pcb', (2.5, 3.6, 0.12), GPS + Vector((0, 0, 0.06)), PCB_BLUE, bevel=0.03)
box('gps_chip', (1.6, 1.2, 0.25), GPS + Vector((0, 0.3, gps_top + 0.125)), SILVER, bevel=0.03)
box('gps_chip_label', (1.0, 0.5, 0.01), GPS + Vector((0, 0.3, gps_top + 0.255)), DARK)
cyl('gps_battery', 0.35, 0.25, GPS + Vector((-0.6, -1.0, gps_top + 0.125)), SILVER, verts=24)
box('gps_led', (0.15, 0.1, 0.06), GPS + Vector((0.8, -1.0, gps_top + 0.03)), LED)
box('gps_ufl', (0.25, 0.25, 0.15), GPS + Vector((-0.9, 1.4, gps_top + 0.075)), GOLD)
# 4-pin header on the edge facing the Pi: VCC, RX, TX, GND
box('gps_header_base', (4 * PITCH, PITCH, 0.25), GPS + Vector((0, -1.55, gps_top + 0.125)), BLACK)
gps_pin = {}
for i, label in enumerate(('VCC', 'RX', 'TX', 'GND')):
    x = GPS.x + (i - 1.5) * PITCH
    gps_pin[label] = Vector((x, GPS.y - 1.55, gps_top + 0.25))
    box(f'gps_pin_{label}', (0.064, 0.064, 0.6), (x, GPS.y - 1.55, gps_top + 0.3), GOLD)

# GPS L1 scaffold based on the group's revised OpenSCAD parameters
# (dereksgc v5 and https://github.com/afiskon/helical-antenna-scaffold).
# Reflector, conductor thickness and feed hardware are illustrative.
# All its objects are named 'gps_helix*' so build_van.py can move them as one.
ANT = Vector((-17, -6, 0))  # centre of the reflector, in front of the Pi on the left
GREY_CABLE = mat('grey_cable', (0.45, 0.45, 0.47), 0.5)
ALU = mat('aluminium', (0.78, 0.79, 0.80), 0.38, 1.0)
COPPER = mat('copper', (0.76, 0.21, 0.055), 0.35, 0.78)
PRINT_WHITE = mat('print_white', (0.61, 0.65, 0.69), 0.6)
REFL_R, REFL_T = 7.75, 0.15
L1_WAVELENGTH_CM = 100 * 299792458 / 1_575_420_000
HELIX_R, HELIX_PITCH, HELIX_TURNS = 7.39 / 2, 0.23 * L1_WAVELENGTH_CM, 4
BORE, BOTTOM_OFFSET = 0.25, 0.5
HELIX_START = BOTTOM_OFFSET + BORE / 2
HELIX_H = BOTTOM_OFFSET + HELIX_TURNS * HELIX_PITCH + 2.5 * BORE
HELIX_PHASE = math.pi / 3
HELIX_CABLE = Vector((REFL_R * 0.8, REFL_R * 0.6, 0.1))  # where the cable leaves, from ANT


def plate(name, pts, thick, material):
    """A flat plate through the given corner points (in order), thick in its normal direction."""
    pts = [Vector(p) for p in pts]
    nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized() * thick / 2
    n = len(pts)
    verts = [tuple(p + nrm) for p in pts] + [tuple(p - nrm) for p in pts]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    return o


def helix_antenna():
    z0 = REFL_T
    cyl('gps_helix_reflector', REFL_R, REFL_T, ANT + Vector((0, 0, REFL_T / 2)), ALU, verts=96,
        bevel=0.03)
    origin = ANT + Vector((0, 0, z0))
    up = Vector((0, 0, 1))

    def bore(part, radius, length, point, axis):
        tool = cyl('temporary_drill', radius, length, point, PRINT_WHITE,
                   rot=axis.to_track_quat('Z', 'Y').to_euler())
        cut = part.modifiers.new('bore', 'BOOLEAN')
        cut.operation = 'DIFFERENCE'
        cut.object = tool
        bpy.context.view_layer.objects.active = part
        bpy.ops.object.modifier_apply(modifier=cut.name)
        bpy.data.objects.remove(tool, do_unlink=True)

    # Interrupted base ring and two fixing lugs on 104 mm centres.
    inner = HELIX_R + 0.75 * BORE
    base = origin + up * 0.2
    rim = cyl('gps_helix_ring', inner + 0.5, 0.4, base, PRINT_WHITE, verts=128)
    bore(rim, inner, 1, base, up)
    notch = box('temporary_cutout', (9, 9, 1), base + Vector((9 / math.sqrt(2), 0, 0)),
                PRINT_WHITE, rot=(0, 0, math.pi / 4))
    cut = rim.modifiers.new('feed opening', 'BOOLEAN')
    cut.operation = 'DIFFERENCE'
    cut.object = notch
    bpy.context.view_layer.objects.active = rim
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(notch, do_unlink=True)
    for face in rim.data.polygons:
        face.use_smooth = False
    for side in (-1, 1):
        direction = Vector((0, side, 0))
        centre = base + direction * 5.2
        lug = cyl('gps_helix_lug', 0.85, 0.4, centre, PRINT_WHITE, verts=64)
        bore(lug, 0.35, 1, centre, up)
        for face in lug.data.polygons:
            face.use_smooth = False
        box('gps_helix_spar', (1.7, 0.85, 0.398), base + direction * 4.40, PRINT_WHITE)
        cyl('gps_helix_washer', 0.61, 0.08, centre + up * 0.24, SILVER, bevel=0.015)
        cyl('gps_helix_bolt', 0.43, 0.23, centre + up * 0.395, SILVER, verts=6, bevel=0.025)

    # Three T sections. Each 120-degree step raises the guide hole by S/3.
    span = HELIX_R - 0.6
    drop = span / math.tan(math.radians(50))
    levels = (0, (HELIX_H - 0.3) / 2, HELIX_H - 0.3)
    for z in levels:
        cyl('gps_helix_hub', 0.3, 0.3, origin + up * (z + 0.15), PRINT_WHITE, bevel=0.015)
    for k in range(3):
        a = HELIX_PHASE + math.tau * k / 3
        d = Vector((math.cos(a), math.sin(a), 0))
        mid = origin + d * HELIX_R + up * (HELIX_H / 2)
        box(f'gps_helix_flange{k}', (0.3, 1.3, HELIX_H), mid + d * 0.45,
            PRINT_WHITE, bevel=0.025, rot=(0, 0, a))
        web = box(f'gps_helix_web{k}', (0.9, 0.3, HELIX_H), mid - d * 0.15,
                  PRINT_WHITE, rot=(0, 0, a))
        tangent = up.cross(d) + up * (HELIX_PITCH / (math.tau * HELIX_R))
        for i in range(k, 3 * HELIX_TURNS + 1, 3):
            point = origin + d * HELIX_R + up * (HELIX_START + i * HELIX_PITCH / 3)
            bore(web, BORE / 2, 1, point, tangent)
        for i, z in enumerate(levels):
            hub = origin + up * z
            # Recess mating faces slightly to avoid coincident surfaces in plan view.
            end = hub + d * (span + 0.02)
            hub += d * 0.2
            plate(f'gps_helix_strut{k}_{i}', (hub, end - up * min(z, drop),
                  end + up * 0.294, hub + up * 0.294), 0.3, PRINT_WHITE)

    cyl('gps_helix_feed', 0.51, 0.12, origin + up * 0.36, SILVER, verts=6, bevel=0.02)
    cyl('gps_helix_feed_pin', 0.16, 0.22, origin + up * 0.52, GOLD, verts=24)
    start = origin + up * HELIX_START
    pts = [start, start + Vector((HELIX_R * 0.75, HELIX_R * 0.28, 0))]
    n = HELIX_TURNS * 96
    for i in range(n + 1):
        t = math.tau * HELIX_TURNS * i / n
        a = HELIX_PHASE + t
        pts.append(start + Vector((HELIX_R * math.cos(a), HELIX_R * math.sin(a),
                                   HELIX_PITCH * t / math.tau)))
    w = line('gps_helix_wire', pts, 0.09, COPPER)
    w.data.bevel_resolution = 4
    w.data.use_fill_caps = True


helix_antenna()
cable_start = ANT + HELIX_CABLE
wire('gps_ant_cable', [
    cable_start,
    cable_start + Vector((1.5, 1.5, 0)),
    GPS + Vector((-3.0, -0.5, 0.1)),
    GPS + Vector((-1.8, 1.9, 0.15)),
    GPS + Vector((-0.9, 1.4, gps_top + 0.15)),
], 0.06, GREY_CABLE)

# ---------------------------------------------------------------- jumper wires GPS -> GPIO
# As on the real device: VCC -> pin 4 (5 V, red) and GND -> pin 6 (black) at the pin-1 end;
# GPS RX -> pin 32 (GPIO12, the Pi's TXD4, white) and GPS TX -> pin 33 (GPIO13, the Pi's RXD4,
# yellow) near the middle of the header (pin 8 is damaged, so UART4 is used instead of UART0).
# Pins 4, 6 and 32 are on the outer row, pin 33 on the inner row. The two UART wires arch a little
# higher, so they cross over the power wires.

HOUSING_H = 1.4
WIRE_WHITE = mat('wire_white', (0.85, 0.85, 0.85), 0.45)


def dupont(name, pin_top):
    box(name, (0.25, 0.25, HOUSING_H), pin_top + Vector((0, 0, HOUSING_H / 2 - 0.15)), BLACK,
        bevel=0.02)
    return pin_top + Vector((0, 0, HOUSING_H - 0.15))


over_wall = CH + 0.6
for label, pin, colour, lift in (('VCC', 4, RED, 0.0), ('GND', 6, WIRE_BLACK, 0.0),
                                 ('RX', 32, WIRE_WHITE, 0.7), ('TX', 33, YELLOW, 0.9)):
    a = dupont(f'dupont_gps_{label}', gps_pin[label])
    b = dupont(f'dupont_pi_{pin}', gpio[pin])
    wire(f'jumper_{label}', [
        b,
        b + Vector((0, 0.15, 0.5 + lift / 2)),
        Vector((b.x, CY + 0.6, over_wall + lift)),
        Vector(((a.x + b.x) / 2, (a.y + CY) / 2 + 0.3, over_wall - 0.3 + lift)),
        a + Vector((0, -0.6, 1.0 + lift / 2)),
        a,
    ], 0.07, colour)

# ---------------------------------------------------------------- RFID reader + antenna
# A bare YPD-R200 board: USB port at one end, the RF module with its ETSI sticker, a buzzer and
# the gold SMA plug for the antenna at the other end.

RDR = Vector((12.0, -2.0, 0))
WHITE_CABLE = mat('white_cable', (0.88, 0.88, 0.88), 0.5)
COAX = mat('coax', (0.80, 0.56, 0.46), 0.5)
STICKER = mat('sticker', (0.90, 0.42, 0.32), 0.5)
R_Z = 0.25  # the board rests on small feet
r_top = R_Z + 0.16
for dx in (-2.7, 2.7):
    for dy in (-1.55, 1.55):
        cyl('reader_foot', 0.2, R_Z, RDR + Vector((dx, dy, R_Z / 2)), BLACK, verts=12)
        cyl('reader_ring', 0.25, 0.02, RDR + Vector((dx, dy, r_top + 0.005)), GOLD, verts=16)
box('reader_pcb', (6.0, 3.7, 0.16), RDR + Vector((0, 0, R_Z + 0.08)), BLACK, bevel=0.04)
box('reader_usb_port', (0.6, 0.9, 0.3), RDR + Vector((-2.75, 0, r_top + 0.15)), SILVER, bevel=0.05)
for dx, dy, w, d in ((-1.9, 0.9, 0.7, 0.5), (-1.9, -0.3, 0.5, 0.5), (-1.2, 0.9, 0.4, 0.3)):
    box('reader_chip', (w, d, 0.1), RDR + Vector((dx, dy, r_top + 0.05)), DARK)
box('reader_led', (0.18, 0.12, 0.08), RDR + Vector((-1.5, -1.25, r_top + 0.04)), LED)
box('reader_module', (2.6, 2.6, 0.3), RDR + Vector((0.4, 0.25, r_top + 0.15)), SILVER, bevel=0.04)
cyl('reader_sticker', 0.6, 0.02, RDR + Vector((0.3, 0.3, r_top + 0.31)), STICKER, verts=32)
cyl('reader_buzzer', 0.6, 0.8, RDR + Vector((1.9, -1.15, r_top + 0.4)), BLACK, verts=32, bevel=0.05)
for i in range(6):
    cyl('reader_pinhole', 0.07, 0.02, RDR + Vector((-1.0 + i * PITCH, 1.65, r_top + 0.005)), GOLD,
        verts=10)
cyl('reader_sma_nut', 0.42, 0.4, RDR + Vector((3.15, -1.05, r_top + 0.25)), GOLD, verts=6,
    rot=(0, math.pi / 2, 0))
cyl('reader_sma', 0.3, 0.9, RDR + Vector((3.7, -1.05, r_top + 0.25)), GOLD, rot=(0, math.pi / 2, 0))
SMA_TIP = RDR + Vector((4.1, -1.05, r_top + 0.25))
box('reader_usb_plug', (0.9, 1.1, 0.55), RDR + Vector((-3.45, 0, r_top + 0.15)), WHITE_CABLE,
    bevel=0.12)

# White USB cable from the reader into the USB 3 port of the Pi, as on the real device
usb_port = Vector((px + 0.88, USB_Y['usb3'], pi_top + 1.15))
box('pi_usb_plug_body', (1.8, 1.6, 0.9), usb_port + Vector((1.3, 0, 0)), WHITE_CABLE, bevel=0.1)
box('pi_usb_plug_metal', (0.6, 1.2, 0.45), usb_port + Vector((0.2, 0, 0)), SILVER)
wire('usb_cable', [
    usb_port + Vector((2.2, 0, 0)),
    usb_port + Vector((3.25, -0.4, -0.6)),
    RDR + Vector((-4.95, 0.45, 0.7)),
    RDR + Vector((-3.9, 0, r_top + 0.15)),
], 0.18, WHITE_CABLE)


def rfid_antenna(name):
    """The 10 cm square UHF antenna: a black board with a white ceramic patch, facing +x.

    Returns the empty that holds it and the local point where its cable comes out.
    """
    e = bpy.data.objects.new(name + '_group', None)
    scene.collection.objects.link(e)
    parts = [
        box(name + '_board', (0.2, 10.0, 10.0), (0, 0, 0), BLACK, bevel=0.05),
        box(name + '_copper', (0.1, 7.9, 7.9), (0.15, 0, 0), COAX, bevel=0.05),
        box(name + '_patch', (0.45, 7.5, 7.5), (0.35, 0, 0), WHITE, bevel=0.2),
    ]
    for y in (-4.4, 4.4):
        for z in (-4.4, 4.4):
            parts.append(cyl(name + '_hole', 0.22, 0.25, (0, y, z), CASE,
                             rot=(0, math.pi / 2, 0), verts=16))
    for o in parts:
        o.parent = e
    return e, Vector((-0.15, -3.2, -4.6))


# Overview: the antenna stands on a small foot, facing the tools (+x)
PAN = Vector((20.5, 4.0, 0))
tilt = math.radians(-12)
box('antenna_foot', (3.5, 6.0, 0.6), PAN + Vector((-0.5, 0, 0.3)), DARK, bevel=0.15)
box('antenna_post', (0.8, 0.8, 2.6), PAN + Vector((-0.6, 0, 1.6)), DARK, bevel=0.1)
ant, coax_in = rfid_antenna('antenna')
ant.location = PAN + Vector((0, 0, 7.8))
ant.rotation_euler = (0, tilt, math.radians(-38))
bpy.context.view_layer.update()
coax_end = ant.matrix_world @ coax_in
wire('antenna_coax', [
    SMA_TIP,
    SMA_TIP + Vector((1.6, 0.2, -0.25)),
    PAN + Vector((-3.1, -5.2, 0.25)),
    coax_end + Vector((-0.6, 0.3, -1.15)),
    coax_end,
], 0.1, COAX)

# ---------------------------------------------------------------- tools with RFID tags

def tag(name, loc, rot_z, length=3.6, width=1.1, z_rot_extra=(0, 0)):
    t = box(name, (length, width, 0.04), loc, TAG, bevel=0.02, rot=(*z_rot_extra, rot_z))
    # printed dipole antenna on the tag
    ink = box(name + '_ink', (length * 0.85, width * 0.45, 0.01),
              Vector(loc) + Vector((0, 0, 0.025)), TAG_INK, rot=(*z_rot_extra, rot_z))
    return t


# Hammer
HAM = Vector((25.5, 5.0, 0))
hr = math.radians(70)
d = Vector((math.cos(hr), math.sin(hr), 0))
n = Vector((-d.y, d.x, 0))
cyl('hammer_handle', 0.7, 13.0, HAM + Vector((0, 0, 0.7)), WOOD, rot=(0, math.pi / 2, hr))
cyl('hammer_grip', 0.8, 5.0, HAM - d * 4.2 + Vector((0, 0, 0.8)), BLACK,
    rot=(0, math.pi / 2, hr))
box('hammer_head', (1.6, 7.0, 1.6), HAM + d * 6.6 + Vector((0, 0, 1.0)), STEEL, bevel=0.2,
    rot=(0, 0, hr))
tag('hammer_tag', HAM + d * 0.5 + Vector((0, 0, 1.43)), hr)

# Screwdriver
SD = Vector((26.5, -3.5, 0))
sr = math.radians(-20)
sd = Vector((math.cos(sr), math.sin(sr), 0))
cyl('screwdriver_handle', 1.0, 5.5, SD + Vector((0, 0, 1.0)), GRIP_RED, rot=(0, math.pi / 2, sr),
    bevel=0.3)
cyl('screwdriver_band', 1.02, 1.6, SD + sd * 0.8 + Vector((0, 0, 1.0)), GRIP_YELLOW,
    rot=(0, math.pi / 2, sr))
cyl('screwdriver_shaft', 0.25, 9.0, SD + sd * 7.2 + Vector((0, 0, 1.0)), STEEL,
    rot=(0, math.pi / 2, sr))
tag('screwdriver_tag', SD + sd * -1.0 + Vector((0, 0, 2.03)), sr, length=2.6, width=0.9)

# Tape measure
TM = Vector((22.0, -7.0, 0))
cyl('tape_case', 3.0, 2.6, TM + Vector((0, 0, 1.3)), GRIP_YELLOW, bevel=0.4, verts=48)
cyl('tape_cap', 1.6, 0.05, TM + Vector((0, 0, 2.62)), BLACK, verts=48)
box('tape_blade', (2.0, 1.9, 0.6), TM + Vector((-3.4, 0.0, 0.5)), GRIP_YELLOW, bevel=0.1)
tag('tape_tag', TM + Vector((0, 0, 2.66)), math.radians(15), length=2.6, width=0.9)

# ---------------------------------------------------------------- power from the van

pwr_port = Vector((USBC_X, ey - 0.4, pi_top + 0.17))
box('pi_usbc_plug', (0.9, 1.6, 0.6), pwr_port + Vector((0, -0.9, 0.05)), BLACK, bevel=0.1)
# Direct USB-C lead. Show the vehicle end unplugged in the component view.
lead_end = Vector((-5.7, -10.0, 0.34))
angle = math.radians(26)
along = Vector((math.cos(angle), math.sin(angle), 0))
wire('power_cable', [
    pwr_port + Vector((0, -1.7, 0.05)),
    Vector((USBC_X, -6.7, 0.49)),
    Vector((-3.75, -8.8, 0.29)),
    lead_end + along * 0.96,
], 0.17, CABLE)
box('power_cable_grip', (1.92, 1.18, 0.68), lead_end, BLACK, bevel=0.16, rot=(0, 0, angle))
cyl('power_cable_sleeve', 0.24, 0.57, lead_end + along * 1.17, DARK,
    rot=(0, math.pi / 2, angle), bevel=0.045)
box('power_cable_shell', (0.74, 0.84, 0.28), lead_end - along * 1.30, SILVER,
    bevel=0.105, rot=(0, 0, angle))
box('power_cable_insert', (0.02, 0.68, 0.16), lead_end - along * 1.67, BLACK,
    bevel=0.008, rot=(0, 0, angle))

# Only the installation view uses the tools. Keep this drawing about the connections.
for obj in scene.objects:
    if obj.name.startswith(('hammer_', 'screwdriver_', 'tape_')):
        obj.hide_render = True

# ---------------------------------------------------------------- camera and lights

target = bpy.data.objects.new('camera_target', None)
target.location = (0, -0.5, 4.0)
scene.collection.objects.link(target)

cam_data = bpy.data.cameras.new('camera')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 56
cam_data.clip_end = 1000
cam = bpy.data.objects.new('camera', cam_data)
scene.collection.objects.link(cam)
cam.location = target.location + Vector((0.10, -1.0, 0.86)).normalized() * 200
c = cam.constraints.new('TRACK_TO')
c.target = target
c.track_axis = 'TRACK_NEGATIVE_Z'
c.up_axis = 'UP_Y'
scene.camera = cam

sun_data = bpy.data.lights.new('sun', 'SUN')
sun_data.energy = 1.95
sun_data.angle = math.radians(23)
sun = bpy.data.objects.new('sun', sun_data)
sun.rotation_euler = (math.radians(26), math.radians(8), math.radians(-32))
scene.collection.objects.link(sun)

world = bpy.data.worlds.new('world')
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (1, 1, 1, 1)
bg.inputs['Strength'].default_value = 0.55
scene.world = world

# ---------------------------------------------------------------- labels

# Legacy van view uses Blender text. The report uses projected, flat labels.
def label(text, pos, size=1.25):
    cu = bpy.data.curves.new('label', 'FONT')
    cu.body = text
    cu.size = size
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    o = bpy.data.objects.new('label_' + text.split('\n')[0], cu)
    scene.collection.objects.link(o)
    cu.materials.append(TEXT)
    o.location = pos
    rot = o.constraints.new('COPY_ROTATION')
    rot.target = cam
    o.visible_shadow = False
    return o


label_objects = []

# ---------------------------------------------------------------- render settings

scene.render.engine = 'CYCLES'
cycles = scene.cycles
cycles.samples = 64
cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = True
    cycles.device = 'GPU'
except Exception as e:  # falls back to the CPU
    print('GPU not available:', e)

scene.render.resolution_x = 2800
scene.render.resolution_y = 1450
if os.environ.get('PREVIEW') == '1':
    cycles.samples = 16
    scene.render.resolution_percentage = 40
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'

if os.environ.get('NO_SAVE') != '1':
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'edge-device.blend'), compress=True)
    if os.path.exists(os.path.join(HERE, 'edge-device.blend1')):
        os.remove(os.path.join(HERE, 'edge-device.blend1'))


def render(path, with_labels):
    for o in label_objects:
        o.hide_render = not with_labels
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    # put the transparent render (with its shadows) on a white background
    import numpy as np
    img = bpy.data.images.load(path)
    px_ = np.array(img.pixels[:]).reshape(-1, 4)
    a = px_[:, 3:4]
    px_[:, :3] = px_[:, :3] * a + (1 - a)
    px_[:, 3] = 1
    img.pixels[:] = px_.ravel()
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()


def render_wiring(path):
    """Look along the two pin rows, with pin 1 at the lower left and USB at right."""
    for o in scene.objects:
        if o.name.startswith(('gps_helix', 'antenna_', 'power_cable')):
            o.hide_render = True
    target.location = (0, 4.1, 0.9)
    cam.location = target.location + Vector((0, -0.38, 1)).normalized() * 200
    cam_data.ortho_scale = 23
    scene.render.resolution_y = 1900
    render(path, False)


if os.environ.get('NO_RENDER') != '1':
    out = os.environ.get('EDGE_OUT', HERE)
    render(os.path.join(out, 'edge-device-clean.png'), False)
    if os.environ.get('SKIP_WIRING') != '1':
        render_wiring(os.path.join(out, 'edge-device-wiring-clean.png'))
