"""The van body and cab, run by build_van.py inside its namespace (helpers like box, cyl, mat and
the device's materials are already defined there).

Must define: FLOOR_Z, ROOF_Z, CUT_Z, CARGO_X, CAB_X, DASH_TOP, WHEEL_X, WHEEL_R and the materials
PAINT, LINING, CUT, PLY, UNDER, TYRE, SEAT, DASH, SHELF, HEADLIGHT, TAILLIGHT. Units are
centimetres, the front points along +x and the cut-open side faces -y. See the contract in
build_van.py.

How the body is made: the outer skin is one closed shape (a side profile pushed out across the
width, its edges rounded), given a wall thickness, and then cut open by a set of cutter shapes:
the roof, the near half above CUT_Z, the window openings and the wheel arches. Every face a cutter
makes takes the cutter's material, so all section faces share the one dark CUT colour and the
arches get dark liners. Things that cross the cut (lining panels, bulkhead, floor, tail light) go
through the same cutters, so their cut faces match.
"""

import bmesh

# ---------------------------------------------------------------- van materials

PAINT = mat('van_paint', (0.92, 0.92, 0.93), 0.3)
INNER = mat('van_inner', (0.80, 0.81, 0.82), 0.45)  # bare painted metal inside
LINING = mat('van_lining', (0.66, 0.68, 0.70), 0.6)
CUT = mat('van_cut', (0.20, 0.21, 0.23), 0.7)
PLY = mat('plywood', (0.62, 0.48, 0.32), 0.7)
UNDER = mat('underbody', (0.10, 0.10, 0.11), 0.7)  # bumpers, cladding, arch liners
TRIM = mat('van_trim', (0.30, 0.31, 0.33), 0.6)  # door cards, grille bars
TYRE = mat('tyre', (0.03, 0.03, 0.03), 0.8)
RIM = mat('van_rim', (0.42, 0.43, 0.45), 0.4, 0.5)
HUBCAP = mat('van_hubcap', (0.78, 0.79, 0.80), 0.3, 0.6)
SEAT = mat('seat', (0.13, 0.13, 0.15), 0.8)
DASH = mat('dash', (0.16, 0.16, 0.18), 0.6)
SCREEN = mat('van_screen', (0.03, 0.04, 0.06), 0.15)
MIRROR = mat('van_mirror', (0.30, 0.33, 0.37), 0.12, 0.8)
SHELF = mat('shelf', (0.55, 0.57, 0.60), 0.4, 0.6)
HEADLIGHT = mat('headlight', (0.86, 0.88, 0.90), 0.08, emit=0.15)
TAILLIGHT = mat('taillight', (0.80, 0.04, 0.03), 0.3, emit=0.6)
REVERSE = mat('van_reverse', (0.90, 0.90, 0.90), 0.2)
SIDE_GLASS = mat('van_side_glass', (0.55, 0.63, 0.70), 0.1)  # opaque: nothing to see through it
glass = bpy.data.materials.new('glass')
bsdf = next(n for n in glass.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.6, 0.75, 0.85, 1)
bsdf.inputs['Roughness'].default_value = 0.05
bsdf.inputs['Alpha'].default_value = 0.18
glass.diffuse_color = (0.6, 0.75, 0.85, 0.2)

# ---------------------------------------------------------------- key sizes

FLOOR_Z, ROOF_Z, CUT_Z = 55, 245, 95
CARGO_X, CAB_X = 385, 505
WHEEL_X, WHEEL_R = (80, 470), 34
DASH_TOP = 128

W = 98  # half width of the body
BODY_Z0 = 38  # underside of the body
SKIN = 4  # wall thickness
ARCH_R = 40  # wheel arch opening radius
IN_Y = W - SKIN  # inner face of the side walls
LINE_Y = IN_Y - 1.0  # face of the lining panels (cargo space is y -93..93)


def ws_x(z):
    """x of the outside of the windscreen at height z."""
    return 507 - 0.62 * (z - 127)


def pillar_x(z):
    """x of the back edge of the A-pillars; the near side is cut away behind it."""
    return ws_x(z) - 12


# ---------------------------------------------------------------- helpers

_smooth = []  # objects that get smooth shading (added last, after the cuts)


def solid(name, profile, a0, a1, material, axis='Y', corner_r=0.0, side_r=0.0, segments=4,
          smooth=True):
    """Pushes a 2D profile out from a0 to a1 along axis and rounds its edges.

    axis 'Y': profile in (x, z); 'X': profile in (y, z); 'Z': profile in (x, y).
    corner_r rounds the edges along the axis (one radius, or one per profile point);
    side_r rounds the outline edges of the two end faces (one, or one per profile edge)."""
    n = len(profile)

    def p3(u, v, w):
        return {'Y': (u, w, v), 'X': (w, u, v), 'Z': (u, v, w)}[axis]

    bm = bmesh.new()
    lo = [bm.verts.new(p3(u, v, a0)) for u, v in profile]
    hi = [bm.verts.new(p3(u, v, a1)) for u, v in profile]
    bm.faces.new(lo)
    bm.faces.new(hi[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cr = list(corner_r) if isinstance(corner_r, (list, tuple)) else [corner_r] * n
    sr = list(side_r) if isinstance(side_r, (list, tuple)) else [side_r] * n
    rmax = max(cr + sr)
    if rmax > 0:
        layer = bm.edges.layers.float.new('bevel_weight_edge')
        for i in range(n):
            j = (i + 1) % n
            bm.edges.get((lo[i], hi[i]))[layer] = cr[i] / rmax
            bm.edges.get((lo[i], lo[j]))[layer] = sr[i] / rmax
            bm.edges.get((hi[i], hi[j]))[layer] = sr[i] / rmax
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(material)
    if rmax > 0:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.limit_method = 'WEIGHT'
        mod.width = rmax
        mod.segments = segments
    if smooth:
        _smooth.append(o)
    return o


def rbox(name, size, loc, material, r=0.0, rot=(0, 0, 0), segments=3):
    """A box with rounded edges; r is one radius or (rx, ry, rz) for edges along x, y, z."""
    rx, ry, rz = r if isinstance(r, (list, tuple)) else (r, r, r)
    sx, sy, sz = size
    prof = [(-sx / 2, -sz / 2), (sx / 2, -sz / 2), (sx / 2, sz / 2), (-sx / 2, sz / 2)]
    o = solid(name, prof, -sy / 2, sy / 2, material, 'Y', ry, (rx, rz, rx, rz), segments)
    o.location = loc
    o.rotation_euler = rot
    return o


def arc_pts(cx, cz, r, a0, a1, n=24):
    """Points on a circle around (cx, cz) from angle a0 to a1 (degrees)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def strip(name, a, b, width, depth, normal, material):
    """A thin dark line on a surface from point a to point b (panel gaps, door shut lines)."""
    a, b, normal = Vector(a), Vector(b), Vector(normal)
    d = b - a
    normal = (normal - d.normalized() * normal.dot(d.normalized())).normalized()
    o = rbox(name, (d.length, width, depth), (a + b) / 2 + normal * (depth / 2 - 0.25), material)
    side = normal.cross(d.normalized())
    o.rotation_euler = Matrix((d.normalized(), side, normal)).transposed().to_euler()
    return o


def prism(name, profile_xz, y0, y1, material):
    """Extrudes a side profile (points in x, z) between y0 and y1 (kept for other parts)."""
    return solid(name, profile_xz, y0, y1, material, smooth=False)


# ---------------------------------------------------------------- cutters

cut_coll = bpy.data.collections.new('van_cutters')
arch_coll = bpy.data.collections.new('van_arch_cutters')
for c in (cut_coll, arch_coll):
    scene.collection.children.link(c)


def cutter(o, arch=False):
    scene.collection.objects.unlink(o)
    cut_coll.objects.link(o)
    if arch:
        arch_coll.objects.link(o)
    o.hide_render = True
    o.hide_viewport = True
    if o in _smooth:
        _smooth.remove(o)
    return o


def _boolean(o, coll):
    mod = o.modifiers.new('cutaway', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.operand_type = 'COLLECTION'
    mod.collection = coll
    mod.solver = 'MANIFOLD'
    mod.material_mode = 'TRANSFER'
    return o


def cutaway(o):
    """Cuts o open like the rest of the van (roof, near half, windows, arches)."""
    return _boolean(o, cut_coll)


def cut_wheel_arches(o):
    """Cuts only the wheel arches out of o (kept for other parts)."""
    return _boolean(o, arch_coll)


BIG = 1000
# the roof
cutter(rbox('cut_roof', (BIG, BIG, BIG), (200, 0, ROOF_Z + BIG / 2), CUT))
# the near half, down to CUT_Z, up to the back of the near A-pillar
# (straight up in front of the dashboard first, so the space under the bonnet stays closed)
NEAR_X = CAB_X - 8
near_z = 127 + (507 - 12 - NEAR_X) / 0.62
cutter(solid('cut_near', [(-BIG, CUT_Z), (NEAR_X, CUT_Z), (NEAR_X, near_z), (pillar_x(BIG), BIG),
                          (-BIG, BIG)], -BIG, 0, CUT))
# windscreen opening, its bottom corners rounded
cutter(solid('cut_windscreen', [(ws_x(133) - 25, 133), (ws_x(133) + 25, 133),
                                (ws_x(400) + 25, 400), (ws_x(400) - 25, 400)],
             -W + 16, W - 16, DASH, side_r=9))
# far cab door window
cutter(solid('cut_window', [(396, 146), (pillar_x(146) - 3, 146), (pillar_x(226) - 3, 226),
                            (396, 226)], W - 20, W + 20, DASH, corner_r=7))
# wheel arches: only the outer parts, so the floor between them stays whole
for x in WHEEL_X:
    for s in (-1, 1):
        cutter(cyl('cut_arch', ARCH_R, 130, (x, s * (W - 26 + 65), WHEEL_R), UNDER,
                   rot=(math.pi / 2, 0, 0), verts=64), arch=True)

# ---------------------------------------------------------------- outer skin

# side profile (x, z) from the rear bottom round to the roof, with the radius of each corner
NOSE_X = 568  # front face of the nose
SHELL = [((0, BODY_Z0), 4), ((NOSE_X - 11, BODY_Z0), 4), ((NOSE_X, 60), 8), ((NOSE_X - 1, 94), 10),
         ((551, 113), 16), ((507, 127), 3), ((ws_x(262), 262), 12), ((0, 262), 12)]
# and the radius of each side edge (the edge between this point and the next)
SHELL_SIDE = [4, 20, 20, 16, 12, 4, 14, 6]
shell = solid('van_shell', [p for p, _ in SHELL], -W, W, PAINT,
              corner_r=[r for _, r in SHELL], side_r=SHELL_SIDE, segments=6)
shell.data.materials.append(INNER)
sol = shell.modifiers.new('wall', 'SOLIDIFY')
sol.thickness = SKIN
sol.offset = -1
sol.use_even_offset = False  # even offset makes spikes at the rounded corners
sol.material_offset = 1
cutaway(shell)

# underbody, so the van does not look hollow from low angles
rbox('van_underbody', (520, 140, 14), (280, 0, 32), UNDER, 2)

# dark cladding along the bottom of the sides
for s in (-1, 1):
    cutaway(rbox('van_cladding', (548, 3.2, 15), (279, s * (W + 0.6), BODY_Z0 + 6.5), UNDER,
                 (1.2, 1.2, 1.2)))

# ---------------------------------------------------------------- wheel arches and wheels

for x in WHEEL_X:
    for s in (-1, 1):
        # flare round the opening
        flare = arc_pts(x, WHEEL_R, ARCH_R + 6, -2, 182, 40)
        flare += arc_pts(x, WHEEL_R, ARCH_R - 0.5, 182, -2, 40)
        y0, y1 = s * (W - 1.5), s * (W + 2.8)
        solid('van_arch_flare', flare, min(y0, y1), max(y0, y1), UNDER, side_r=1.2)
        # housing inside the van: a dark liner seen from outside, lining-coloured inside
        a0 = math.degrees(math.asin((BODY_Z0 + SKIN - WHEEL_R) / (ARCH_R + 4)))
        y0, y1 = s * (W - 26), s * (W - 1)
        liner = arc_pts(x, WHEEL_R, ARCH_R + 1, a0, 180 - a0, 32)
        liner += arc_pts(x, WHEEL_R, ARCH_R, 180 - a0, a0, 32)
        solid('van_arch_liner', liner, min(y0, y1), max(y0, y1), UNDER, smooth=True)
        house = arc_pts(x, WHEEL_R, ARCH_R + 4, a0, 180 - a0, 32)
        house += arc_pts(x, WHEEL_R, ARCH_R + 1, 180 - a0, a0, 32)
        solid('van_arch_house', house, min(y0, y1), max(y0, y1), LINING)
        cap = arc_pts(x, WHEEL_R, ARCH_R + 4, a0, 180 - a0, 32)
        y0, y1 = s * (W - 28.5), s * (W - 25.5)
        solid('van_arch_cap', cap, min(y0, y1), max(y0, y1), LINING, side_r=1.5)

        # wheel: rounded tyre, steel rim and a hub cap
        wy = s * (W - 13)
        tyre = [(x + WHEEL_R * math.cos(a), WHEEL_R + WHEEL_R * math.sin(a))
                for a in (2 * math.pi * i / 64 for i in range(64))]
        solid('van_tyre', tyre, wy - 11, wy + 11, TYRE, side_r=7, segments=5)
        cyl('van_rim', 22, 21.2, (x, wy, WHEEL_R), RIM, rot=(math.pi / 2, 0, 0), verts=48)
        cyl('van_rim_face', 20, 21.8, (x, wy, WHEEL_R), RIM, rot=(math.pi / 2, 0, 0), verts=48)
        cyl('van_hubcap', 13, 23, (x, wy, WHEEL_R), HUBCAP, rot=(math.pi / 2, 0, 0), verts=48,
            bevel=1.5)
        for k in range(5):
            a = 2 * math.pi * k / 5 + 0.3
            cyl('van_wheel_nut', 1.3, 23.6, (x + 8 * math.cos(a), wy, WHEEL_R + 8 * math.sin(a)),
                RIM, rot=(math.pi / 2, 0, 0), verts=12)

# ---------------------------------------------------------------- front

# wrap-round bumper, following the rounded nose
F = NOSE_X + 10  # bumper front
bump = [(F - 38, -W - 3), (F - 26, -W - 3), (F, -W + 22), (F, W - 22), (F - 26, W + 3),
        (F - 38, W + 3)]
solid('van_bumper_front', bump, 30, 61, UNDER, axis='Z', corner_r=[2, 16, 18, 18, 16, 2],
      side_r=4)
rbox('van_bumper_intake', (3, 110, 9), (F - 0.4, 0, 43), DASH, 2)
# grille between the headlights
rbox('van_grille', (3, 100, 20), (NOSE_X - 0.8, 0, 76), DASH, 3)
for z in (71, 76, 81):
    rbox('van_grille_bar', (1.5, 94, 1.5), (NOSE_X + 0.6, 0, z), TRIM, 0.6)
# headlights that wrap round the front corners: a dark bezel with a clear lens
for s in (-1, 1):
    cx, cy, r = NOSE_X - 20, s * (W - 20), 20

    def band(r0, r1, a1, y_in):
        out = [(NOSE_X + r1 - r, s * y_in)] + [
            (cx + r1 * math.cos(math.radians(a)), cy + s * r1 * math.sin(math.radians(a)))
            for a in range(0, a1 + 1, 5)]
        inn = [(cx + r0 * math.cos(math.radians(a)), cy + s * r0 * math.sin(math.radians(a)))
               for a in range(a1, -1, -5)] + [(NOSE_X + r0 - r, s * y_in)]
        return out + inn

    solid('van_headlight_bezel', band(r - 3, r + 0.5, 75, W - 46), 79, 95, DASH, axis='Z',
          side_r=1.5, segments=2)
    solid('van_headlight', band(r - 3, r + 0.9, 70, W - 44), 81, 93, HEADLIGHT, axis='Z',
          side_r=1.2, segments=2)
# wipers at the bottom of the windscreen
for y in (-30, 40):
    strip('van_wiper', (ws_x(131) - 1, y - 32, 131), (ws_x(131) - 1, y + 32, 131.5), 1.6, 1.6,
          (1, 0, 0.45), DASH)

# windscreen glass, set into the opening
ws_glass = solid('van_windscreen', [(ws_x(131) - 1.0, 131), (ws_x(131) - 2.0, 131),
                         (ws_x(ROOF_Z) - 2.0, ROOF_Z), (ws_x(ROOF_Z) - 1.0, ROOF_Z)],
      -W + 14, W - 14, glass, smooth=False)

# mirrors on arms from the A-pillar bases, the glass facing back
for s in (-1, 1):
    rbox('van_mirror_arm', (5, 18, 4), (499, s * (W + 8), 132), UNDER, 1.5)
    rbox('van_mirror_housing', (9, 17, 27), (496, s * (W + 21), 140), UNDER, 3)
    rbox('van_mirror_glass', (1, 14.5, 23.5), (491.4, s * (W + 21), 140), MIRROR, 0.6)

# ---------------------------------------------------------------- sides: shut lines, window

o_n, o_f = (0, -1, 0), (0, 1, 0)
# near side: sliding door and front door shut lines below the cut
for x in (255, 384, 390):
    strip('van_shutline', (x, -W, BODY_Z0 + 15), (x, -W, CUT_Z - 0.3), 0.7, 0.5, o_n, UNDER)
# far side: front door outline, handle and window glass
for a, b in (((390, BODY_Z0 + 15), (390, 234)),
             ((390, 234), (pillar_x(234) + 2, 234)),
             ((pillar_x(234) + 2, 234), (pillar_x(122) + 2, 122)),
             ((pillar_x(122) + 2, 122), (506, 66))):
    strip('van_shutline', (a[0], W, a[1]), (b[0], W, b[1]), 0.7, 0.5, o_f, UNDER)
rbox('van_door_pull', (30, 4, 3), (440, IN_Y - 3, 118), DASH, 1)
rbox('van_door_handle', (13, 2.5, 3.5), (404, W + 0.9, 138), DASH, 1)
side_glass = solid('van_side_window', [(396.5, 144.5), (pillar_x(144.5) - 1.5, 144.5),
                          (pillar_x(227.5) - 1.5, 227.5), (396.5, 227.5)],
      W - 2.3, W - 1.7, SIDE_GLASS, smooth=False)

# ---------------------------------------------------------------- rear

rbox('van_bumper_rear', (16, 2 * W + 4, 17), (-1.5, 0, BODY_Z0 + 2), UNDER, (3, 3, 6))
rbox('van_rear_step', (10, 60, 1.2), (-4, 0, BODY_Z0 + 10.6), TRIM, 0.5)
o_r = (-1, 0, 0)
strip('van_rear_seam', (0, 0, 52), (0, 0, CUT_Z - 0.3), 0.8, 0.5, o_r, UNDER)
DOOR_Y = 82  # the rear doors' outer edges; the tail lights sit outside them
strip('van_rear_seam', (0, DOOR_Y, 52), (0, DOOR_Y, 238), 0.8, 0.5, o_r, UNDER)
strip('van_rear_seam', (0, -DOOR_Y, 52), (0, -DOOR_Y, CUT_Z - 0.3), 0.8, 0.5, o_r, UNDER)
strip('van_rear_seam', (0, 0.3, 238), (0, DOOR_Y, 238), 0.8, 0.5, o_r, UNDER)
strip('van_rear_seam', (0, -DOOR_Y, 51.5), (0, DOOR_Y, 51.5), 0.8, 0.5, o_r, UNDER)
rbox('van_rear_handle', (2.5, 15, 3.5), (-1.0, 11, 125), DASH, 1)
# tall tail lights at the back corners, cut like the body on the near side
for s in (-1, 1):
    cutaway(rbox('van_taillight', (2.4, 8, 52), (-0.9, s * (W - 9.5), 92), TAILLIGHT, 1))
    cutaway(rbox('van_reverse_light', (2.4, 8, 13), (-0.9, s * (W - 9.5), 125), REVERSE, 1))

# ---------------------------------------------------------------- inside: floor, lining, bulkhead

cutaway(rbox('van_floor', (CARGO_X - 4 - 2 + 0.5, 2 * IN_Y + 1, FLOOR_Z - BODY_Z0 - SKIN),
             ((4 + CARGO_X - 2) / 2, 0, (FLOOR_Z + BODY_Z0 + SKIN) / 2), PLY))
for x in (125, 250):  # joints between the plywood sheets
    rbox('van_floor_joint', (0.5, 2 * LINE_Y, 0.1), (x, 0, FLOOR_Z + 0.03), CUT)
cutaway(rbox('van_cab_floor', (CAB_X - CARGO_X - 4, 2 * IN_Y + 1, FLOOR_Z - BODY_Z0 - SKIN),
             ((CARGO_X + CAB_X) / 2, 0, (FLOOR_Z + BODY_Z0 + SKIN) / 2), DASH))
# lining panels on the side walls and the rear doors, with small gaps between them
PANEL_TOP = 205
edges = [4.5, 99, 193.5, 288.5, CARGO_X - 1.5]
for i in range(4):
    xa, xb = edges[i] + (0.6 if i else 0), edges[i + 1] - (0.6 if i < 3 else 0)
    for s in (-1, 1):
        cutaway(rbox('van_lining_panel', (xb - xa, 1.1, PANEL_TOP - FLOOR_Z + 1),
                     ((xa + xb) / 2, s * (IN_Y - 0.5), (PANEL_TOP + FLOOR_Z - 1) / 2), LINING,
                     (0.3, 0.3, 0.3)))
for s in (-1, 1):
    cutaway(rbox('van_lining_rear', (1.1, W - 9, 236 - FLOOR_Z), (SKIN + 0.5, s * (W - 4.5) / 2,
                 (236 + FLOOR_Z) / 2), LINING, 0.3))
# bulkhead: full height on the far half, cut down with the near half
cutaway(rbox('van_bulkhead', (4, 2 * IN_Y + 1, 255 - BODY_Z0 - SKIN),
             (CARGO_X, 0, (255 + BODY_Z0 + SKIN) / 2), LINING))
for z in (150, 200):  # stiffening ribs on the cab side
    rbox('van_bulkhead_rib', (2, IN_Y - 4, 4), (CARGO_X + 3, IN_Y / 2, z), LINING, 0.8)

# ---------------------------------------------------------------- cab interior

# wall behind the dashboard, so the space under the bonnet does not show
cut_wheel_arches(rbox('van_firewall', (4, 2 * IN_Y + 1, 80), (CAB_X - 3, 0, BODY_Z0 + SKIN + 40),
                      DASH))
# door cards
for s in (-1, 1):
    cutaway(rbox('van_door_card', (106, 1.6, 92), (444, s * (IN_Y - 0.7), 98), TRIM, 0.8))

# dashboard: flat top at DASH_TOP (the near end holds the GPS antenna), rounded towards the seats
DASH_PROF = [((CAB_X - 2, 111), 1), ((CAB_X - 2, DASH_TOP), 1), ((472, DASH_TOP), 6),
             ((464, 121), 4), ((463, 111), 1)]
solid('van_dash', [p for p, _ in DASH_PROF], -IN_Y + 2.5, IN_Y - 2.5, DASH,
      corner_r=[r for _, r in DASH_PROF], side_r=3)
LOW_PROF = [((CAB_X - 4, 92), 1), ((CAB_X - 4, 112), 1), ((466, 112), 2), ((468, 100), 4),
            ((480, 93), 3), ((495, 92), 1)]
solid('van_dash_lower', [p for p, _ in LOW_PROF], -IN_Y + 3, IN_Y - 3, TRIM,
      corner_r=[r for _, r in LOW_PROF], side_r=2.5)
DRIVER_Y, PASS_Y = 50, -54
rbox('van_binnacle', (18, 42, 9), (479, DRIVER_Y, DASH_TOP + 3), DASH, (4, 4, 4))
rbox('van_screen', (2, 24, 14), (477, 4, DASH_TOP + 7), SCREEN, 1.5,
     rot=(0, math.radians(-15), 0))
for y in (-30, 20, 82):
    rbox('van_vent', (1.2, 12, 5), (463.4, y, 117), SCREEN, 1)
rbox('van_glovebox', (1.2, 32, 9), (466.6, -50, 106), DASH, 1)
# gear lever coming out of the dashboard
strip('van_gear_stick', (472, 14, 104), (455, 14, 110), 1.4, 1.4, (0, 0, 1), DASH)
bpy.ops.mesh.primitive_uv_sphere_add(radius=3, location=(453, 14, 111))
knob = bpy.context.object
knob.name = 'van_gear_knob'
knob.data.materials.append(SCREEN)
bpy.ops.object.shade_smooth()

# steering wheel and column in front of the driver (left-hand drive, far side)
tilt = math.radians(-52)
hub = Vector((449, DRIVER_Y, 136))
normal = Vector((math.sin(tilt), 0, math.cos(tilt)))
bpy.ops.mesh.primitive_torus_add(major_radius=19, minor_radius=2.0, location=hub,
                                 rotation=(0, tilt, 0), major_segments=64, minor_segments=12)
sw = bpy.context.object
sw.name = 'van_steering_wheel'
sw.data.materials.append(DASH)
bpy.ops.object.shade_smooth()
cyl('van_steering_hub', 6, 4, hub, DASH, rot=(0, tilt, 0), verts=32, bevel=1.5)
for k, a in enumerate((90, 210, 330)):
    a = math.radians(a)
    tip = hub + Matrix.Rotation(tilt, 3, 'Y') @ Vector((math.cos(a), math.sin(a), 0)) * 18
    strip('van_steering_spoke', hub, tip, 3, 1.4, normal, DASH)
col_end = hub - normal * 26
strip('van_steering_column', hub - normal * 2, col_end, 5, 5, Vector((0, 1, 0)).cross(normal),
      DASH)


def seat(y, w=46):
    """A van seat: pedestal, cushion, backrest with side bolsters and a headrest."""
    rbox('van_seat_base', (30, 28, 22), (436, y, FLOOR_Z + 11), UNDER, 2)
    rbox('van_seat_cushion', (48, w, 13), (436, y, FLOOR_Z + 29), SEAT, (5, 5, 5),
         rot=(0, math.radians(-4), 0))
    back = math.radians(-10)
    bz = FLOOR_Z + 70
    bx = 410 - (bz - FLOOR_Z - 34) * math.tan(-back)
    rbox('van_seat_back', (11, w - 2, 70), (bx, y, bz), SEAT, (5, 5, 5), rot=(0, back, 0))
    for sy in (-1, 1):
        rbox('van_seat_bolster', (9, 6, 52), (bx + 4, y + sy * (w / 2 - 3), bz - 6), SEAT, 3,
             rot=(0, back, 0))
    hz = bz + 46
    hx = bx - 46 * math.tan(-back)
    for sy in (-6, 6):
        cyl('van_headrest_post', 0.6, 10, (hx, y + sy, hz - 8), RIM, rot=(0, back, 0), verts=12)
    rbox('van_headrest', (9, 26, 16), (hx, y, hz), SEAT, 4, rot=(0, back, 0))


seat(DRIVER_Y)
seat(PASS_Y)

# glass casts no shadow (keeps the cab light and the render free of speckles)
for o in (ws_glass, side_glass):
    o.visible_shadow = False

# ---------------------------------------------------------------- smooth shading, last

for o in bpy.context.selected_objects:
    o.select_set(False)
for o in _smooth:
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    o.select_set(False)
