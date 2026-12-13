"""Blender -b -P render_helix.py, then run ../system-overview/compose.py.

The left view uses the same assembled model as the device view. On the right
only the winding remains, projected orthographically for dimensioning.
"""
import json
import os
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

here = Path(__file__).resolve().parent
source = here.parent / 'edge-device' / 'build.py'
os.environ.update(NO_RENDER='1', NO_SAVE='1')
model = {'__file__': str(source)}
exec(compile(source.read_text(), str(source), 'exec'), model)
scene, cam, target, centre = (model[k] for k in ('scene', 'cam', 'target', 'ANT'))
for obj in scene.objects:
    if obj.type in ('MESH', 'CURVE') and not obj.name.startswith('gps_helix'):
        obj.hide_render = True

scene.render.resolution_x = 1400
scene.render.resolution_y = 1500
scene.render.resolution_percentage = 100
scene.cycles.samples = 32
target.location = centre + Vector((0, 0, 9.5))
cam.location = target.location + Vector((1, -0.29, 0.42)).normalized() * 200
cam.data.ortho_scale = 26
model['render'](str(here / 'assembly.png'), False)

cam.location = target.location + Vector((0, -0.0001, 200))
cam.data.ortho_scale = 18
model['render'](str(here / 'plan.png'), False)

# Start and finish on the right silhouette of the dimensioned view.
wire = scene.objects['gps_helix_wire']
wire.matrix_world = (Matrix.Translation(centre) @ Matrix.Rotation(-model['HELIX_PHASE'], 4, 'Z')
                     @ Matrix.Translation(-centre) @ wire.matrix_world)
for obj in scene.objects:
    if obj.name.startswith('gps_helix') and obj.name != 'gps_helix_wire':
        obj.hide_render = True
radius, pitch, turns = (model[k] for k in ('HELIX_R', 'HELIX_PITCH', 'HELIX_TURNS'))
target.location = centre + Vector((0, 0, model['REFL_T'] + model['HELIX_START'] + pitch * turns / 2))
cam.location = target.location + Vector((0, -200, 0))
cam.data.ortho_scale = 23
model['render'](str(here / 'winding.png'), False)
(here / 'winding.json').write_text(json.dumps(dict(diameter=2 * radius, pitch=pitch,
    turns=turns, height=cam.data.ortho_scale), indent=2))
