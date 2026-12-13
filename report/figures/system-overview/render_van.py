"""Renders the van for the system overview figure (step 1 of 2; compose.py is step 2).

Run from this folder:
    /Applications/Blender.app/Contents/MacOS/Blender -b -P render_van.py

Reuses the van scene from ../edge-device/build_van.py, mirrored so the picture reads
left to right: GPS at the front, tools in the middle, the Pi at the back.
Writes van.png (transparent background) and van.json (where the labelled things are in the picture).
PREVIEW=1 renders small and fast.
"""

import json
import math
import os

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get('OVERVIEW_OUT', HERE)
EDGE = os.path.join(HERE, '..', 'edge-device')
os.environ['VAN_NO_RENDER'] = '1'
g = {'__file__': os.path.join(EDGE, 'build_van.py'), '__name__': 'build_van'}
exec(open(os.path.join(EDGE, 'build_van.py')).read(), g)
scene = g['scene']

# The labels, the upload symbol and the satellite are drawn in compose.py instead.
for o in list(scene.objects):
    if o.name.startswith(('label_', 'leader', 'net_', 'sat_', 'gps_wave')):
        bpy.data.objects.remove(o, do_unlink=True)

# The finished picture is mirrored (see the end), which would put the steering wheel on the wrong
# side. So the driver's things move to the near side here, and the GPS antenna (the homemade
# helix, shown 1.4 times its real size so it reads at this distance) to the dashboard corner
# beside them, with its cable laid again.
MIRROR = Matrix.Scale(-1, 4, (0, 1, 0))
for o in scene.objects:
    if o.name.startswith(('van_binnacle', 'van_screen', 'van_vent', 'van_glovebox', 'van_gear_',
                          'van_steering_', 'van_seat', 'van_headrest')):
        o.matrix_world = MIRROR @ o.matrix_world
for o in list(scene.objects):
    if o.name.startswith('gps_long_cable'):
        bpy.data.objects.remove(o, do_unlink=True)
helix = g['helix']
# Cancel the final image reflection for the helix, preserving its winding.
helix.scale = (-1.4, 1.4, 1.4)
helix.location = (g['CAB_X'] - 27, -81, g['DASH_TOP'])
bpy.context.view_layer.update()
gps_target = helix.matrix_world @ Vector((0, 0, g['REFL_T'] + g['HELIX_H'] * 0.6))
helix_end = helix.matrix_world @ Vector((-g['HELIX_CABLE'].x, g['HELIX_CABLE'].y, 0.1))
ufl, tz, rz = g['ufl'], g['tz'], g['rz']
RAIL_Y, CARGO_X, CAB_X, FLOOR_Z, DASH_TOP = (g[k] for k in ('RAIL_Y', 'CARGO_X', 'CAB_X', 'FLOOR_Z',
                                                           'DASH_TOP'))
top = DASH_TOP + 0.6
g['cable']('gps_long_cable', [
    ufl,
    Vector((ufl.x - 3, ufl.y, tz)),
    Vector((63 - 1.5, ufl.y, tz)),
    Vector((63 - 1.5, RAIL_Y + 1, tz)),
    Vector((63 - 1.5, RAIL_Y + 1, rz - 0.8)),
    Vector((CARGO_X + 4, RAIL_Y + 1, rz - 0.8)),
    Vector((CARGO_X + 4, RAIL_Y + 1, FLOOR_Z + 2)),
    Vector((CARGO_X + 4, -88, FLOOR_Z + 2)),
    Vector((CAB_X - 40, -88, FLOOR_Z + 2)),
    Vector((CAB_X - 40, -88, top)),
    Vector((helix_end.x + 4, -88, top)),
    Vector((helix_end.x + 4, helix_end.y, top)),
    helix_end,
], 0.3, g['CABLE'], bend=2.5, clips=[(4, 5)])

cam, target = g['cam'], g['target']
target.location = (285, 0, 115)
cam.location = target.location + Vector((-0.42, -1.0, 0.9)).normalized() * 3000
cam.data.ortho_scale = 742
# room for the shadow, which falls towards the front and the near side
cam.data.shift_x, cam.data.shift_y = 100 / 2400, -50 / 2400
scene.render.resolution_x = 2400
scene.render.resolution_y = 1500

preview = os.environ.get('PREVIEW') == '1'
scene.render.resolution_percentage = 40 if preview else 100
scene.cycles.samples = 16 if preview else 64
bpy.context.view_layer.update()


def spot(p):
    """Where a point in the van lands in the picture, as fractions from the top left."""
    v = world_to_camera_view(scene, cam, Vector(p))
    return [round(1 - v.x, 4), round(1 - v.y, 4)]  # mirrored, like the picture


SHELF_Z = g['SHELF_Z']
spots = {
    'pi': spot(g['dev']((4.5, 3.5, 2))),
    'rfid_antenna': spot(g['PANEL_C']),
    'gps_antenna': spot(gps_target),
    'tools': spot((172, 69, SHELF_Z[1] + 12)),
}
json.dump(spots, open(os.path.join(OUT_DIR, 'van.json'), 'w'), indent=1)

scene.render.filepath = os.path.join(OUT_DIR, 'van.png')
bpy.ops.render.render(write_still=True)

# mirror the picture, so the cab is on the left and the Pi on the right, above the tools
import numpy as np
img = bpy.data.images.load(scene.render.filepath)
w, h = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, ::-1]
img.pixels[:] = px.ravel()
img.filepath_raw = scene.render.filepath
img.file_format = 'PNG'
img.save()
