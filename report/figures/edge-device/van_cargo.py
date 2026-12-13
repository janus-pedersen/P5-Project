"""The cargo area: van racking along the far wall and the tools and cases with RFID tags, run by
build_van.py inside its namespace after van_body.py (so FLOOR_Z, CARGO_X etc. exist).

Everything is modelled at real-world size and carries one white RFID tag of the same size, on a
face the camera sees (top faces, or fronts facing the open -y side). The small tools from build.py
(tool_groups) are removed here and replaced by full-size ones. See the contract in build_van.py.

Must define SHELF_Z (build_van.py points a label at the top shelf).
"""

CASE_RED = mat('case_red', (0.66, 0.07, 0.05), 0.45)
CASE_BLUE = mat('case_blue', (0.06, 0.24, 0.62), 0.45)
CASE_BLACK = mat('case_black', (0.06, 0.06, 0.065), 0.5)
RACK_DARK = mat('rack_dark', (0.11, 0.12, 0.13), 0.45, 0.3)
RACK_GREY = mat('rack_grey', (0.46, 0.48, 0.51), 0.4, 0.6)
DRAWER = mat('rack_drawer', (0.60, 0.62, 0.65), 0.4, 0.5)
BIN_BLUE = mat('bin_blue', (0.10, 0.38, 0.82), 0.55)
BIN_INSIDE = mat('bin_inside', (0.01, 0.02, 0.05), 0.8)
REEL = mat('reel', (0.92, 0.38, 0.03), 0.5)
ALU = mat('alu', (0.74, 0.75, 0.77), 0.35, 0.9)
RUBBER = mat('rubber', (0.03, 0.03, 0.03), 0.8)
TOOL_STEEL = mat('tool_steel', (0.30, 0.31, 0.33), 0.3, 1.0)

ALONG_X = (0, math.pi / 2, 0)
ALONG_Y = (math.pi / 2, 0, 0)

# ---------------------------------------------------------------- remove the small build.py tools


def _delete_tree(o):
    for c in list(o.children):
        _delete_tree(c)
    bpy.data.objects.remove(o, do_unlink=True)


for e in tool_groups.values():
    _delete_tree(e)
tool_groups.clear()

# ---------------------------------------------------------------- RFID tags

TAG_L, TAG_W, TAG_T = 8.0, 2.4, 0.15
tag_n = [0]


def rfid_tag(loc, face='top'):
    """One white tag with a printed antenna, lying on a top face or stuck on a -y facing front.
    loc is the point on the surface the tag sits on."""
    tag_n[0] += 1
    name = f'cargo_tag{tag_n[0]}'
    if face == 'top':
        normal, rot = Vector((0, 0, 1)), (0, 0, 0)
    else:
        normal, rot = Vector((0, -1, 0)), ALONG_Y
    loc = Vector(loc)
    box(name, (TAG_L, TAG_W, TAG_T), loc + normal * TAG_T / 2, TAG, bevel=0.05, rot=rot)
    box(name + '_ink', (TAG_L * 0.8, TAG_W * 0.22, 0.02), loc + normal * (TAG_T + 0.01), TAG_INK,
        rot=rot)
    box(name + '_chip', (TAG_W * 0.4, TAG_W * 0.4, 0.02), loc + normal * (TAG_T + 0.02), TAG_INK,
        rot=rot)


# ---------------------------------------------------------------- racking along the far wall
# Three bays between anthracite side panels. The first bay stands over the wheel arch; the other
# two have a drawer unit under the bottom shelf. Shelves are far enough apart that the camera,
# looking down at about 40 degrees, sees the tops of the things on them.

SHELF_Z = (85, 140, 195)  # top faces of the shelves
RACK_X = (12, 125, 238, 350)  # side panel centres; x > 350 stays clear for the antenna
RACK_Y0, RACK_Y1 = 54, 92  # front edge, back against the wall lining
RACK_MID = (RACK_Y0 + RACK_Y1) / 2
RACK_D = RACK_Y1 - RACK_Y0
BOARD = 1.5
PANEL_TOP = SHELF_Z[-1] + 5

for i, x in enumerate(RACK_X):
    box(f'rack_panel{i}', (2, RACK_D, PANEL_TOP - FLOOR_Z), (x, RACK_MID, (PANEL_TOP + FLOOR_Z) / 2),
        RACK_DARK, bevel=0.4)

BAYS = [(RACK_X[i] + 1, RACK_X[i + 1] - 1) for i in range(3)]
for b, (xa, xb) in enumerate(BAYS):
    w, cx = xb - xa, (xa + xb) / 2
    for s, z in enumerate(SHELF_Z):
        box(f'rack_shelf{b}{s}', (w, RACK_D, BOARD), (cx, RACK_MID, z - BOARD / 2), RACK_GREY,
            bevel=0.2)
        box(f'rack_lip{b}{s}', (w, 1.2, 5), (cx, RACK_Y0 + 0.6, z - BOARD + 2.5), RACK_DARK,
            bevel=0.3)
    if b == 0:
        continue  # the wheel arch is under this bay
    # drawer unit: 2 x 2 drawers under the bottom shelf
    top = SHELF_Z[0] - BOARD
    box(f'rack_drawers{b}', (w, RACK_D - 1.2, top - FLOOR_Z), (cx, RACK_MID + 0.6, (top + FLOOR_Z) / 2),
        RACK_DARK)
    gap, plinth = 1.0, 3.0
    fw, fh = (w - 3 * gap) / 2, (top - FLOOR_Z - plinth - 3 * gap) / 2
    for col in range(2):
        for row in range(2):
            fx = xa + gap + fw / 2 + col * (fw + gap)
            fz = FLOOR_Z + plinth + gap + fh / 2 + row * (fh + gap)
            box(f'rack_drawer{b}', (fw, 1.2, fh), (fx, RACK_Y0 + 0.6, fz), DRAWER, bevel=0.3)
            box(f'rack_handle{b}', (fw * 0.55, 1.4, 1.4), (fx, RACK_Y0 - 0.6, fz + fh / 2 - 2.6),
                RACK_DARK, bevel=0.4)

# ---------------------------------------------------------------- the things on it


def tool_case(name, cx, y0, z, size, colour, latch=CASE_BLACK):
    """A hard plastic power-tool case standing on z, its front at y0, tag on the lid."""
    w, d, h = size
    cy, top = y0 + d / 2, z + h
    box(name, (w, d, h), (cx, cy, z + h / 2), colour, bevel=1.6)
    box(name + '_seam', (w + 0.3, d + 0.3, 0.7), (cx, cy, z + h * 0.66), CASE_BLACK, bevel=0.2)
    for sx in (-1, 1):
        box(name + '_latch', (4.5, 1.2, 4), (cx + sx * w * 0.3, y0 - 0.3, z + h * 0.66), latch,
            bevel=0.4)
        box(name + '_handle_post', (2.4, 2.6, 3.0), (cx + sx * 6.5, cy + d * 0.15, top + 1.5),
            CASE_BLACK, bevel=0.5)
    box(name + '_handle', (16, 2.6, 2.4), (cx, cy + d * 0.15, top + 3.4), CASE_BLACK, bevel=0.8)
    rfid_tag((cx, y0 + 6, top))


def hammer(cx, cy, z):
    """Claw hammer lying flat, head at the -x end."""
    hx = cx - 16
    box('cargo_hammer_head', (3.2, 12.5, 3.2), (hx, cy, z + 1.6), TOOL_STEEL, bevel=0.5)
    cyl('cargo_hammer_face', 1.8, 2.6, (hx, cy - 7.3, z + 1.8), TOOL_STEEL, rot=ALONG_Y, verts=24)
    box('cargo_hammer_claw', (2.6, 5, 1.6), (hx, cy + 8.5, z + 0.8), TOOL_STEEL, bevel=0.3)
    box('cargo_hammer_handle', (30, 3.2, 2.6), (cx - 0.5, cy, z + 1.5), GRIP_YELLOW, bevel=0.6)
    box('cargo_hammer_grip', (12, 3.6, 3.0), (cx + 8.5, cy, z + 1.5), RUBBER, bevel=0.8)
    rfid_tag((hx + 9.5, cy, z + 2.8))


def screwdriver_set(cx, y0, z):
    """Five screwdrivers in a low tray, tag on the tray front."""
    w, d, h = 30, 23, 3.5
    box('cargo_sd_tray', (w, d, h), (cx, y0 + d / 2, z + h / 2), CASE_BLACK, bevel=0.6)
    for i in range(5):
        x = cx - 11 + i * 5.5
        az = z + h + 1.3
        cyl('cargo_sd_handle', 1.3, 9, (x, y0 + 6.5, az), GRIP_RED, rot=ALONG_Y, verts=16, bevel=0.4)
        cyl('cargo_sd_band', 1.33, 2.2, (x, y0 + 8.5, az), GRIP_YELLOW, rot=ALONG_Y, verts=16)
        cyl('cargo_sd_shaft', 0.3, 11 - (i % 2) * 2, (x, y0 + 16.5 - (i % 2), az), STEEL,
            rot=ALONG_Y, verts=12)
    rfid_tag((cx, y0, z + h / 2), 'front')


def drill(cx, cy, z):
    """Cordless drill standing on its battery, chuck pointing to -x."""
    box('cargo_drill_battery', (11, 8, 7), (cx, cy, z + 3.5), CASE_BLACK, bevel=0.8)
    box('cargo_drill_grip', (4.2, 3.6, 13), (cx + 1.5, cy, z + 7 + 6), RUBBER, bevel=1.0,
        rot=(0, math.radians(-8), 0))
    box('cargo_drill_trigger', (1.5, 1.6, 2.6), (cx - 1.3, cy, z + 17), CASE_BLACK, bevel=0.3)
    hz = z + 7 + 12 + 3.8
    box('cargo_drill_body', (19, 6.6, 7.6), (cx - 4, cy, hz), CASE_BLUE, bevel=1.6)
    cyl('cargo_drill_chuck', 2.1, 4.5, (cx - 15.7, cy, hz), CASE_BLACK, rot=ALONG_X, verts=24,
        bevel=0.4)
    cyl('cargo_drill_bit', 0.35, 6, (cx - 21, cy, hz), STEEL, rot=ALONG_X, verts=12)
    rfid_tag((cx - 4, cy, hz + 3.8))


def tape_measure(cx, y0, z):
    """Tape measure standing on its base, its round side facing the camera."""
    s, t = 10, 5
    cy = y0 + t / 2
    box('cargo_tape', (s, t, s), (cx, cy, z + s / 2), GRIP_YELLOW, bevel=1.2)
    cyl('cargo_tape_cover', 2.9, 0.4, (cx, y0 - 0.2, z + 6.9), CASE_BLACK, rot=ALONG_Y, verts=32)
    box('cargo_tape_blade', (1.4, 2.6, 0.8), (cx - s / 2 - 0.7, cy, z + 0.5), GRIP_YELLOW)
    box('cargo_tape_hook', (0.3, 2.8, 1.6), (cx - s / 2 - 1.5, cy, z + 0.8), STEEL)
    rfid_tag((cx, y0, z + 2.6), 'front')


def extrude_x(name, profile_yz, x0, x1, materials, face_mat):
    """Extrudes a profile (points in y, z) between x0 and x1; face_mat[i] is the material index of
    the face along profile edge i."""
    n = len(profile_yz)
    verts = [(x0, y, z) for y, z in profile_yz] + [(x1, y, z) for y, z in profile_yz]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + j, n + i])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in materials:
        me.materials.append(m)
    for i, mi in enumerate(face_mat):
        me.polygons[2 + i].material_index = mi
    me.update()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def parts_bin(cx, y0, z, w=16, d=24, h=13):
    """A blue open-fronted parts bin with a dark inside, tag on its low front wall."""
    sy, lz = y0 + d * 0.35, z + h * 0.5  # where the sloped opening meets the top, front wall top
    prof = [(y0, z), (y0 + d, z), (y0 + d, z + h), (sy, z + h), (y0, lz)]
    extrude_x('cargo_bin', prof, cx - w / 2, cx + w / 2, [BIN_BLUE], [0] * 5)
    # the opening: a dark block just inside the walls, showing through the top and the slope
    wall, up = 0.9, 0.03
    slope_z = lz + (z + h - lz) * wall / (sy - y0)
    inner = [(y0 + wall, z + 1), (y0 + d - wall, z + 1), (y0 + d - wall, z + h + up),
             (sy, z + h + up), (y0 + wall, slope_z + up)]
    extrude_x('cargo_bin_inside', inner, cx - w / 2 + wall, cx + w / 2 - wall, [BIN_INSIDE], [0] * 5)
    rfid_tag((cx, y0, z + h * 0.27), 'front')


def cable_reel(cx, y0, z, r=16):
    """An extension cable reel standing on its flanges, tag on the front flange."""
    cz = z + r
    for y in (y0 + 0.8, y0 + 20.8):
        cyl('cargo_reel_flange', r, 1.6, (cx, y, cz), REEL, rot=ALONG_Y, verts=48, bevel=0.5)
    cyl('cargo_reel_cable', r - 4.5, 18.4, (cx, y0 + 10.8, cz), CABLE, rot=ALONG_Y, verts=48)
    cyl('cargo_reel_hub', 4, 2, (cx, y0 - 1, cz), CASE_BLACK, rot=ALONG_Y, verts=32, bevel=0.4)
    box('cargo_reel_crank', (1.4, 1.4, 6), (cx, y0 - 2.4, cz - 3), CASE_BLACK, bevel=0.3)
    rfid_tag((cx, y0, cz + 10), 'front')


def ladder(x0, x1, y0, y1):
    """An aluminium ladder lying flat on the floor."""
    zc = FLOOR_Z + 3.5
    for y in (y0 + 1.5, y1 - 1.5):
        box('cargo_ladder_rail', (x1 - x0, 3, 7), ((x0 + x1) / 2, y, zc), ALU, bevel=0.3)
        for x in (x0 + 1.5, x1 - 1.5):
            box('cargo_ladder_foot', (3.2, 3.4, 7.4), (x, y, zc), RUBBER, bevel=0.4)
    n = int((x1 - x0) // 28)
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        cyl('cargo_ladder_rung', 1.5, y1 - y0 - 3, (x, (y0 + y1) / 2, zc), ALU, rot=ALONG_Y,
            verts=16)
    rfid_tag(((x0 + x1) / 2 - 14, y0 + 1.5, FLOOR_Z + 7))


FRONT = RACK_Y0 + 3  # things stand just behind the shelf lip, where the camera sees them

# Top shelf: two power-tool cases (the label points at the blue one)
tool_case('cargo_case_blue', 75, FRONT, SHELF_Z[2], (44, 32, 15), CASE_BLUE)
tool_case('cargo_case_red', 182, FRONT, SHELF_Z[2], (50, 34, 18), CASE_RED)

# Middle shelf: hand tools, the drill and a bigger case
hammer(62, FRONT + 7, SHELF_Z[1])
screwdriver_set(98, FRONT, SHELF_Z[1])
drill(172, FRONT + 5, SHELF_Z[1])
tape_measure(205, FRONT, SHELF_Z[1])
tool_case('cargo_case_black', 296, FRONT, SHELF_Z[1], (52, 34, 22), CASE_BLACK, latch=CASE_RED)

# Bottom shelf: parts bins over the wheel arch, the cable reel, a flat organiser case
for x in (58, 80, 102):
    parts_bin(x, FRONT, SHELF_Z[0])
cable_reel(180, FRONT + 1, SHELF_Z[0])
tool_case('cargo_case_organiser', 294, FRONT, SHELF_Z[0], (42, 30, 8), CASE_BLACK,
          latch=GRIP_YELLOW)

# Floor: a ladder along the racking, clear of the edge device (x 285+, y < 20)
ladder(100, 270, 8, 50)
