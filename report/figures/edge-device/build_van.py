"""Puts the edge device inside a cut-open van and renders it for the report.

Run from this folder:
    /Applications/Blender.app/Contents/MacOS/Blender -b -P build_van.py

Reuses the device from build.py, shown 2.5 times larger than life so it can be seen in the van
(except the GPS helix antenna on the dashboard, which is shown at its real size).
Writes edge-device-van.blend, edge-device-van.png (with labels) and edge-device-van-clean.png.
Units are centimetres; the van's front points along +x and the cut-open side faces -y.
"""

import math
import os

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ['NO_RENDER'] = '1'
os.environ['NO_SAVE'] = '1'
g = {'__file__': os.path.join(HERE, 'build.py'), '__name__': 'build'}
exec(open(os.path.join(HERE, 'build.py')).read(), g)
globals().update({k: v for k, v in g.items() if not k.startswith('__')})

DEVICE_SCALE = 2.5
TOOL_SCALE = 2.5

# ---------------------------------------------------------------- sort the device scene

DELETE = ('ground', 'sat_', 'gps_wave', 'rfid_wave', 'net_', 'label_', 'leader_', 'antenna_',
          'gps_ant_cable', 'power_cable', 'camera', 'sun')
TOOLS = {'hammer_': (HAM, hr), 'screwdriver_': (SD, sr), 'tape_': (TM, 0.0)}
HELIX = ('gps_helix',)

for o in list(scene.objects):
    if o.name.startswith(DELETE):
        bpy.data.objects.remove(o, do_unlink=True)


def group(name, members, pivot, rot_z=0.0):
    """Parents the members to an empty at the pivot, so they can be moved together."""
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.location = pivot
    bpy.context.view_layer.update()
    for o in members:
        mw = o.matrix_world.copy()
        o.parent = e
        o.matrix_parent_inverse = e.matrix_world.inverted()
        o.matrix_world = mw
    # undo the tool's own turn so it lies straight before placing it
    e.rotation_euler.z = -rot_z
    return e


tool_groups = {}
for prefix, (pivot, rz) in TOOLS.items():
    members = [o for o in scene.objects if o.name.startswith(prefix)]
    for member in members:
        member.hide_render = False
    tool_groups[prefix] = group(prefix + 'group', members, pivot, rz)

helix = group('gps_helix_group', [o for o in scene.objects if o.name.startswith(HELIX)], ANT)

device_members = [o for o in scene.objects
                  if o.parent is None and o.type != 'EMPTY' and o.name not in ('ground',)]
device = group('device', device_members, Vector((0, 0, 0)))

# ---------------------------------------------------------------- van body and cargo
# Contract between the parts (keep it when changing them):
#   - van_body.py defines FLOOR_Z (cargo floor top), ROOF_Z, CUT_Z (height of the cut-down near
#     side), CARGO_X (bulkhead x), CAB_X (cab front), DASH_TOP (dashboard top), WHEEL_X, WHEEL_R.
#     Cargo space: x 4..CARGO_X-2, y -93..93. The bulkhead's far half (y > 0) is full height.
#     Its near half is cut down to CUT_Z.
#     The dashboard's near end (around x CAB_X-14, y -78, z DASH_TOP) holds the GPS antenna.
#   - van_cargo.py keeps the floor zone x 285..CARGO_X, y -65..20 clear for the edge device and
#     the bulkhead face clear for the antenna (x > CARGO_X-30, y 0..93, z 150..240).

for part in ('van_body.py', 'van_cargo.py'):
    exec(open(os.path.join(HERE, part)).read(), globals())

# ---------------------------------------------------------------- edge device in the van
# Everything except the GPS antenna hangs under the roof at the back: roof ribs carry a mounting
# rail along the van; a tray under the rail holds the Pi, the GPS module and the RFID reader, and the
# RFID antenna hangs from the rail further forward, aimed down at the cargo.

RIB_Z0 = ROOF_Z - 4 - 6  # underside of the roof ribs (the roof skin is 4 cm)
RAIL_Y, RAIL_Z0 = 30, RIB_Z0 - 5  # mounting rail centre line and underside
for x in (30, 110, 190, 270, 350):
    box('van_roof_rib', (4, 93, 5), (x, 46.5 + 0.25, RIB_Z0 + 3.5), TRIM, bevel=0.5)
    box('van_roof_rib_cut', (4, 0.5, 5), (x, 0.25, RIB_Z0 + 3.5), CUT)
box('van_rail', (CARGO_X - 2.2 - 20, 4, 5), ((CARGO_X - 2.2 + 20) / 2, RAIL_Y, RAIL_Z0 + 2.5), DARK,
    bevel=0.4)

TRAY_TOP = 214.6
box('van_tray', (78, 46, 1.2), (100, RAIL_Y, TRAY_TOP - 0.6), DARK, bevel=0.4)
for x in (63, 137):
    box('van_tray_strap', (3, 2, RAIL_Z0 - TRAY_TOP + 1), (x, RAIL_Y, (RAIL_Z0 + TRAY_TOP) / 2),
        DARK, bevel=0.3)

device.scale = (DEVICE_SCALE,) * 3
device.location = (88.25, 20, TRAY_TOP)
bpy.context.view_layer.update()
D = device.matrix_world


def dev(local):
    return D @ Vector(local)


def cable(name, points, radius, material, bend=4.0, clips=()):
    """A tidy cable: straight runs between the points with small rounded bends.

    clips: (start, end) index pairs of runs that get small clips every 35 cm.
    """
    pts = [Vector(p) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, p, b = pts[i - 1], pts[i], pts[i + 1]
        r = min(bend, (a - p).length / 2, (b - p).length / 2)
        p0, p1 = p + (a - p).normalized() * r, p + (b - p).normalized() * r
        for k in range(7):
            t = k / 6
            out.append(p0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + p1 * t * t)
    out.append(pts[-1])
    o = line(name, out, radius, material)
    o.data.bevel_resolution = 4
    for i0, i1 in clips:
        a, b = pts[i0], pts[i1]
        n = int((b - a).length // 35)
        for k in range(1, n + 1):
            c = a + (b - a) * (k / (n + 1))
            box(name + '_clip', (radius * 3, radius * 3, radius * 3), c, DARK, bevel=0.2)
    return o


tz = TRAY_TOP + 0.3  # cables lying on the tray
rz = RAIL_Z0 - 0.4  # cables clipped under the rail

# RFID antenna hanging from the rail, aimed down and a little towards the racking
tilt = math.radians(70)
ANT_X = 225
PANEL_C = Vector((ANT_X, RAIL_Y, RAIL_Z0 - 9))
box('van_antenna_hanger', (3, 3, 6), (ANT_X, RAIL_Y, RAIL_Z0 - 3), DARK, bevel=0.3)
van_ant, coax_in = rfid_antenna('van_antenna')
van_ant.scale = (DEVICE_SCALE,) * 3
van_ant.location = PANEL_C
van_ant.rotation_euler = (0, tilt, math.radians(90))  # face points down and towards +y
bpy.context.view_layer.update()
coax_end = van_ant.matrix_world @ coax_in
sma = dev(SMA_TIP)
cable('van_antenna_coax', [
    sma,
    Vector((137 - 1.5, sma.y, tz)),
    Vector((137 - 1.5, RAIL_Y + 2.5, tz)),
    Vector((137 - 1.5, RAIL_Y + 2.5, rz)),
    Vector((ANT_X - 8, RAIL_Y + 2.5, rz)),
    coax_end + Vector((-4, 0, 3)),
    coax_end,
], 0.3, COAX, bend=2.5, clips=[(3, 4)])

# Power and the GPS cable leave the tray up the rear strap and run along the rail to the bulkhead
usbc_end = dev(pwr_port + Vector((0, -1.7, 0.05)))
# The lead continues out of sight into the cab. The port location is unspecified.
power_exit = Vector((CARGO_X, RAIL_Y - 2.5, rz))
cable('van_power_cable', [
    usbc_end,
    Vector((usbc_end.x, usbc_end.y - 2, tz)),
    Vector((63 + 1.5, usbc_end.y - 2, tz)),
    Vector((63 + 1.5, RAIL_Y - 2.5, tz)),
    Vector((63 + 1.5, RAIL_Y - 2.5, rz)),
    power_exit,
], 0.3, CABLE, bend=2.5, clips=[(4, 5)])

# GPS antenna (the homemade helix) standing on the dashboard, at its real size: it is big enough to
# see without enlarging it. Its long cable runs along the rail, through the bulkhead, down the cab
# side of the bulkhead behind the seats and along the cab floor (hidden by the near side) to the
# dashboard.
HELIX_SCALE = 1.0
helix.scale = (HELIX_SCALE,) * 3
helix.location = (CAB_X - 26, -60, DASH_TOP)
bpy.context.view_layer.update()
ufl = dev(GPS + Vector((-0.9, 1.4, gps_top + 0.15)))
helix_end = helix.matrix_world @ HELIX_CABLE  # local to the group, whose pivot is ANT
cable('gps_long_cable', [
    ufl,
    Vector((ufl.x - 3, ufl.y, tz)),
    Vector((63 - 1.5, ufl.y, tz)),
    Vector((63 - 1.5, RAIL_Y + 1, tz)),
    Vector((63 - 1.5, RAIL_Y + 1, rz - 0.8)),
    Vector((CARGO_X + 4, RAIL_Y + 1, rz - 0.8)),
    Vector((CARGO_X + 4, RAIL_Y + 1, FLOOR_Z + 2)),
    Vector((CARGO_X + 4, -88, FLOOR_Z + 2)),
    Vector((CAB_X - 40, -88, FLOOR_Z + 2)),
    Vector((CAB_X - 40, -88, DASH_TOP + 0.6)),
    Vector((helix_end.x + 4, -88, DASH_TOP + 0.6)),
    Vector((helix_end.x + 4, helix_end.y, DASH_TOP + 0.6)),
    helix_end,
], 0.3, CABLE, bend=2.5, clips=[(4, 5)])
cyl('gps_grommet', 1.2, 4.6, (CARGO_X, RAIL_Y + 1, rz - 0.8), DARK, rot=(0, math.pi / 2, 0),
    verts=16)

# ---------------------------------------------------------------- signals and satellite

SIG_T = 1.4

# RFID waves spread from the antenna face along its aim, drawn in the plane that faces the camera
cam_dir = Vector((-0.42, -1.0, 0.9)).normalized()
aim = van_ant.matrix_world.to_3x3() @ Vector((1, 0, 0))
aim.normalize()
side_ = cam_dir.cross(aim).normalized()
face = van_ant.matrix_world @ Vector((0.6, 0, 0))
for i, r in enumerate((24, 44, 64)):
    pts = []
    for k in range(33):
        a = math.radians(-32 + 64 * k / 32)
        pts.append(face + (aim * math.cos(a) + side_ * math.sin(a)) * r)
    w = line(f'rfid_wave{i}', pts, SIG_T, SIGNAL)
    w.data.bevel_resolution = 4
    w.data.use_fill_caps = True

SAT = Vector((440, 30, 470))
sat_rot = (math.radians(15), math.radians(-25), math.radians(20))
S = 6.0
box('sat_body', (2.4 * S, 2.4 * S, 2.8 * S), SAT, FOIL, bevel=0.6, rot=sat_rot)
for sd_ in (-1, 1):
    box(f'sat_arm{sd_}', (2.2 * S, 0.2 * S, 0.2 * S), SAT + Vector((sd_ * 2.3 * S, 0, 0)), SILVER,
        rot=sat_rot)
    box(f'sat_panel{sd_}', (4.5 * S, 2.2 * S, 0.1 * S), SAT + Vector((sd_ * 5.4 * S, 0, 0)), PANEL,
        rot=sat_rot)
cyl('sat_dish', 0.9 * S, 0.3 * S, SAT + Vector((0.5 * S, 0, -1.8 * S)), SILVER, rot=sat_rot)
gps_target = helix.matrix_world @ Vector((0, 0, REFL_T + HELIX_H))
down = (gps_target - SAT).normalized()
ang = math.degrees(math.atan2(down.z, down.x))
for i, r in enumerate((60, 110, 160)):
    arc(f'gps_wave{i}', SAT, r, ang - 18, ang + 18, SIGNAL_GPS, thick=SIG_T)

NET = dev((0, 0, 5)) + Vector((0, 0, 40))  # right above the Pi, which does the uploading
for i, r in enumerate((10, 20, 30)):
    arc(f'net_wave{i}', NET, r, 50, 130, SIGNAL_NET, thick=SIG_T)
cyl('net_dot', 3, 3, NET, SIGNAL_NET, rot=(math.pi / 2, 0, 0), verts=24)

for o in scene.objects:
    if o.name.startswith(('sat_', 'gps_wave', 'rfid_wave', 'net_')):
        o.visible_shadow = False

# ---------------------------------------------------------------- ground, camera, lights

bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, 0))
ground = bpy.context.object
ground.name = 'ground'
ground.is_shadow_catcher = True

target = bpy.data.objects.new('camera_target', None)
target.location = (285, 0, 200)
scene.collection.objects.link(target)
cam_data = bpy.data.cameras.new('camera')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 960
cam_data.clip_end = 10000
cam = bpy.data.objects.new('camera', cam_data)
scene.collection.objects.link(cam)
cam.location = target.location + Vector((-0.42, -1.0, 0.9)).normalized() * 3000
c = cam.constraints.new('TRACK_TO')
c.target = target
c.track_axis = 'TRACK_NEGATIVE_Z'
c.up_axis = 'UP_Y'
scene.camera = cam
g['cam'] = cam  # build.py's label() faces the labels to this camera

sun_data = bpy.data.lights.new('sun', 'SUN')
sun_data.energy = 3.0
sun_data.angle = math.radians(10)
sun = bpy.data.objects.new('sun', sun_data)
sun.rotation_euler = (math.radians(30), math.radians(-15), math.radians(-60))
scene.collection.objects.link(sun)

# ---------------------------------------------------------------- labels

TEXT_SIZE = 15
dev_centre = dev((4.5, 3.5, 2))
LABELS = [
    ('GPS satellites', SAT + Vector((0, 0, 70)), None),
    ('GPS antenna (homemade\nhelix, on the dashboard)', (600, -150, 230), gps_target),
    ('RFID antenna', (225, 45, 345), PANEL_C + Vector((0, 0, 4))),
    ('Edge device (enlarged) under the roof:\nRaspberry Pi 5, GPS module and RFID reader.\nThe Pi uploads the readings when online',
     (-10, 0, 520), dev_centre),
    ('USB-C power from the van', (560, -100, 340), power_exit + Vector((-12, 0, 0))),
    ('Tools and cases with RFID tags', (-95, 40, -40), (60, 72, SHELF_Z[1] + 10)),
]

view = (target.location - cam.location).normalized()
cam_up = view.cross(Vector((0, 0, 1))).normalized().cross(view)
label_objects = []
# Labels and leader lines are moved towards the (orthographic) camera, which keeps them in the same
# place in the picture but in front of the van, so no wall hides the end of a line.
towards_cam = -view * 400
for text, pos, to in LABELS:
    pos = Vector(pos) + towards_cam
    label_objects.append(label(text, pos, TEXT_SIZE))
    if to:
        to = Vector(to) + towards_cam
        side = 1 if (to - pos).dot(cam_up) > 0 else -1
        half = (text.count('\n') + 1) * TEXT_SIZE * 1.2 / 2
        ln = line('leader', [pos + cam_up * side * (half + 4), to], 0.5, LEADER)
        ln.visible_shadow = False
        label_objects.append(ln)

# ---------------------------------------------------------------- render

g['label_objects'] = label_objects  # build.py's render() hides these for the clean version

scene.render.resolution_x = 2800
scene.render.resolution_y = 1800
scene.render.resolution_percentage = 40 if os.environ.get('PREVIEW') == '1' else 100
scene.cycles.samples = 16 if os.environ.get('PREVIEW') == '1' else 64


OUT = os.environ.get('VAN_OUT', 'edge-device-van')
if os.environ.get('VAN_NO_RENDER') != '1':
    if os.environ.get('PREVIEW') != '1':
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, OUT + '.blend'), compress=True)
        if os.path.exists(os.path.join(HERE, OUT + '.blend1')):
            os.remove(os.path.join(HERE, OUT + '.blend1'))
    render(os.path.join(HERE, OUT + '.png'), True)
    if os.environ.get('LABELS_ONLY') != '1':
        render(os.path.join(HERE, OUT + '-clean.png'), False)
