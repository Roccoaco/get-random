"""Blender layer: models the props of the culture and food zones and bakes their ambient occlusion.

    python3 -m pip install bpy        (Blender as a module), then
    python3 openworld/blender/build_props.py     ->  openworld/web/assets/bl/props.json
    (or inside Blender: blender -b -P openworld/blender/build_props.py)

The output uses Painted Front's own Blender format (see foundation/src/core.js, blGeo): one entry per
"<prop>.<material>" with base64 little-endian arrays
    p  float32 positions      n  int8 normals      a  uint8 ambient occlusion      i  uint16/uint32 indices
so the world loads these props and the foundation's 48 (trees, benches, lamps, crates...) the same way.
Every prop is modelled with modifiers (bevel, subdivision, array, screw), then each material is split off,
triangulated and given per-vertex AO from 24 hemisphere rays against the whole prop.
"""
import base64, json, math, random, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / 'web' / 'assets' / 'bl' / 'props.json'
random.seed(7)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = size; bpy.ops.object.transform_apply(scale=True)
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = 2
    o['mat'] = mat; return o


def cyl(name, r, h, loc, mat, verts=16, rot=(0, 0, 0), r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, vertices=verts, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, location=loc, vertices=verts, rotation=rot)
    o = bpy.context.active_object; o.name = name; o['mat'] = mat; return o


def ball(name, r, loc, mat, scale=(1, 1, 1), sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=sub, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = scale; o['mat'] = mat; return o


def lathe(name, profile, loc, mat, steps=20):
    """A turned shape (bottle, cup, plate, bowl) from a 2D profile [(r, z), ...] with a screw modifier."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.location = loc
    s = o.modifiers.new('screw', 'SCREW'); s.steps = steps; s.render_steps = steps; s.use_merge_vertices = True
    o['mat'] = mat; return o


# ---------------------------------------------------------------- the props (metres, z up in Blender)
def table():
    box('top', (1.2, .8, .05), (0, 0, .75), 'wood', .01)
    for x in (-.52, .52):
        for y in (-.32, .32): box('leg', (.05, .05, .73), (x, y, .365), 'wood')
    box('cloth', (1.26, .5, .012), (0, 0, .782), 'cloth')


def chair():
    box('seat', (.44, .44, .04), (0, 0, .45), 'wood', .008)
    for x in (-.19, .19):
        for y in (-.19, .19): box('leg', (.035, .035, .45), (x, y, .225), 'wood')
    for x in (-.19, .19): box('post', (.035, .035, .48), (x, .19, .69), 'wood')
    box('back', (.42, .025, .16), (0, .19, .84), 'wood', .006)


def stall():
    """A market stall: trestle counter, posts, a striped awning (array modifier), three crates of produce."""
    box('counter', (2.4, .9, .06), (0, 0, .9), 'wood', .01)
    for x in (-1.1, 1.1):
        for y in (-.4, .4): box('leg', (.06, .06, .9), (x, y, .45), 'wood')
    for x in (-1.15, 1.15): box('post', (.05, .05, 2.4), (x, .45, 1.2), 'iron')
    stripe = box('stripe', (.3, 1.3, .02), (-1.05, -.05, 2.3), 'awningA', rot=(math.radians(-14), 0, 0))
    arr = stripe.modifiers.new('arr', 'ARRAY'); arr.count = 4; arr.relative_offset_displace = (2, 0, 0)
    stripe2 = box('stripe', (.3, 1.3, .02), (-.75, -.05, 2.3), 'awningB', rot=(math.radians(-14), 0, 0))
    arr2 = stripe2.modifiers.new('arr', 'ARRAY'); arr2.count = 4; arr2.relative_offset_displace = (2, 0, 0)
    for i, (x, fruit) in enumerate(((-.75, 'red'), (0, 'orange'), (.75, 'yellow'))):
        box('crate', (.6, .45, .18), (x, -.1, 1.02), 'crate', .008)
        for k in range(14):
            ball('fruit', .055, (x - .22 + (k % 5) * .11 + random.uniform(-.02, .02), -.26 + (k // 5) * .13, 1.14 + random.uniform(0, .03)), fruit, sub=1)


def shelf():
    """A supermarket gondola: two-sided shelves with packets and bottles on them."""
    box('base', (2.0, .9, .12), (0, 0, .06), 'iron')
    box('spine', (2.0, .06, 1.8), (0, 0, .95), 'iron')
    for z in (.45, .85, 1.25, 1.65):
        for s in (-1, 1): box('board', (2.0, .38, .025), (0, s * .22, z), 'shelf')
    for z in (.45, .85, 1.25, 1.65):
        for s in (-1, 1):
            x = -.92
            while x < .9:
                w = random.choice((.12, .16, .2)); h = random.choice((.18, .24, .28))
                box('pack', (w * .9, .14, h), (x + w / 2, s * .3, z + .0125 + h / 2), random.choice(('packA', 'packB', 'packC', 'packD')))
                x += w


def bottle():
    lathe('bottle', [(0, 0), (.036, 0), (.038, .02), (.038, .19), (.03, .22), (.013, .25), (.013, .3), (.015, .305), (0, .305)], (0, 0, 0), 'glass')


def dishes():
    lathe('plate', [(0, .005), (.09, .005), (.12, .02), (.125, .025), (.118, .026), (.088, .012), (0, .012)], (0, 0, 0), 'ceramic')
    lathe('cup', [(0, 0), (.03, 0), (.04, .07), (.042, .075), (.036, .075), (.028, .01), (0, .01)], (.2, 0, 0), 'ceramic')
    lathe('bowl', [(0, 0), (.045, 0), (.09, .05), (.092, .055), (.084, .055), (.04, .008), (0, .008)], (-.22, 0, 0), 'ceramic')


def bread():
    o = ball('loaf', .1, (0, 0, .07), 'crust', scale=(2.2, 1, .8), sub=3)
    m = o.modifiers.new('sub', 'SUBSURF'); m.levels = 1
    for k in range(3): box('cut', (.02, .16, .02), (-.1 + k * .1, 0, .145), 'crumb', rot=(0, 0, math.radians(30)))


def easel():
    for x, tilt in ((-.35, 8), (.35, -8)): box('leg', (.05, .05, 1.9), (x, 0, .95), 'wood', rot=(0, math.radians(tilt), 0))
    box('back', (.05, .05, 1.8), (0, .45, .85), 'wood', rot=(math.radians(-15), 0, 0))
    box('rail', (.9, .08, .05), (0, -.04, .85), 'wood')
    box('canvas', (.8, .03, .6), (0, -.06, 1.2), 'canvas')


def umbrella():
    cyl('pole', .025, 2.4, (0, 0, 1.2), 'iron')
    cyl('canopy', 1.2, .45, (0, 0, 2.3), 'awningA', verts=8, r2=0.02)
    cyl('base', .2, .08, (0, 0, .04), 'iron')


def deckchair():
    box('frame', (.6, 1.2, .04), (0, 0, .35), 'wood', rot=(math.radians(30), 0, 0))
    box('cloth', (.52, 1.1, .01), (0, 0, .37), 'awningB', rot=(math.radians(30), 0, 0))
    for y in (-.45, .45): box('leg', (.6, .04, .04), (0, y, .2), 'wood')


def boat():
    o = ball('hull', 1, (0, 0, .35), 'hull', scale=(2.4, .8, .45), sub=3)
    bpy.ops.object.select_all(action='DESELECT')
    m = o.modifiers.new('cut', 'BOOLEAN'); cutter = box('cutter', (6, 3, 2), (0, 0, 1.35), 'hull'); m.object = cutter; m.operation = 'DIFFERENCE'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='cut'); bpy.data.objects.remove(cutter)
    box('bench', (.2, 1.3, .05), (0, 0, .5), 'wood')
    box('bench', (.2, 1.3, .05), (1.1, 0, .5), 'wood')


def ticket_machine():
    box('body', (.6, .45, 1.6), (0, 0, .8), 'packB', .03)
    box('screen', (.42, .02, .3), (0, -.23, 1.25), 'glass')
    box('slot', (.2, .03, .03), (0, -.23, .95), 'iron')


def telescope():
    for k in range(3):
        a = k * 2 * math.pi / 3
        box('leg', (.04, .04, 1.3), (.25 * math.cos(a), .25 * math.sin(a), .6), 'iron', rot=(.25 * math.sin(a), -.25 * math.cos(a), 0))
    cyl('tube', .07, 1.1, (0, 0, 1.35), 'packD', rot=(0, math.radians(60), 0))
    cyl('lens', .08, .05, (.47, 0, 1.62), 'glass', rot=(0, math.radians(60), 0))


PROPS = {'table': table, 'chair': chair, 'stall': stall, 'shelf': shelf, 'bottle': bottle, 'dishes': dishes, 'bread': bread,
         'easel': easel, 'umbrella': umbrella, 'deckchair': deckchair, 'boat': boat, 'ticket': ticket_machine, 'telescope': telescope}


# ---------------------------------------------------------------- export in Painted Front's format
def b64(arr, code):
    import array
    a = array.array(code, arr)
    if sys.byteorder != 'little': a.byteswap()
    return base64.b64encode(a.tobytes()).decode()


def evaluated_triangles(o, dg):
    ev = o.evaluated_get(dg); me = ev.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); ev.to_mesh_clear(); return bm


def export(name):
    dg = bpy.context.evaluated_depsgraph_get()
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    whole = bmesh.new()
    parts = {}
    for o in objs:
        bm = evaluated_triangles(o, dg)
        parts.setdefault(o['mat'], []).append(bm)
        tmp = bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); whole.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    tree = BVHTree.FromBMesh(whole)
    dirs = []
    for k in range(24):   # a fixed cosine-ish set of hemisphere directions
        u, v = (k + .5) / 24, (k * 0.618034) % 1
        r = math.sqrt(u); dirs.append((r * math.cos(6.2832 * v), r * math.sin(6.2832 * v), math.sqrt(1 - u)))
    out = {}
    for mat, bms in parts.items():
        P, N, A, I = [], [], [], []
        for bm in bms:
            for f in bm.faces:
                n = f.normal
                t = n.orthogonal().normalized(); b = n.cross(t)
                for v in f.verts:
                    hit = 0
                    for dx, dy, dz in dirs:
                        d = (t * dx + b * dy + n * dz).normalized()
                        if tree.ray_cast(v.co + n * .004, d, .6)[0] is not None: hit += 1
                    ao = 1 - .75 * hit / len(dirs)
                    # Blender z-up -> three.js y-up (x, z, -y)
                    P += [v.co.x, v.co.z, -v.co.y]; N += [max(-127, min(127, round(c * 127))) for c in (n.x, n.z, -n.y)]
                    A.append(max(0, min(255, round(ao * 255)))); I.append(len(I))
        big = len(P) // 3 > 65535
        out[f'{name}.{mat}'] = {'v': len(P) // 3, 'p': b64(P, 'f'), 'n': b64(N, 'b'), 'a': b64(A, 'B'), 'i': b64(I, 'I' if big else 'H'), 'i32': big}
    whole.free()
    return out


def main():
    models = {}
    for name, build in PROPS.items():
        reset(); build(); m = export(name); models.update(m)
        print(f'{name:10s} {sum(v["v"] for v in m.values()):6d} vertices in {len(m)} materials')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(models, separators=(',', ':')))
    print('wrote', OUT, OUT.stat().st_size, 'bytes; Blender', bpy.app.version_string)


main()
