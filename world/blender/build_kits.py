"""Blender layer of the Open World pipeline (Blender 3.6+ / 4.x).

Builds the same low-poly models the browser builds, from the same data/kits.json recipes,
so artists can refine them in Blender and send them back to the game.

  blender -b -P world/blender/build_kits.py -- --kits            # one .glb per word: fox.glb, bench.glb …
  blender -b -P world/blender/build_kits.py -- --world           # whole map: terrain + every object → world.glb
  blender -b -P world/blender/build_kits.py -- --tag my_map.blend # tag YOUR objects with vocabulary ids
  blender -b -P world/blender/build_kits.py -- --earth           # the Atlas globe → world/assets/earth.glb

Output goes to world/assets/blender/. Zip that folder (or your own export) and run
  python3 world/tools/worldsmith.py ingest-zip my_world.zip
to load it in the browser as the foundation layer: every tagged object becomes a clickable word.

Every exported object carries a custom property `vocab` (exported as glTF extras) and is named
`<vocab id>_<n>`, which is what worldsmith's zip importer matches on.
"""
import json
import math
import os
import sys

import bpy  # type: ignore
from mathutils import Matrix  # type: ignore

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.dirname(HERE)
DATA = os.path.join(WORLD, 'data')
OUT = os.environ.get('OPENWORLD_OUT') or os.path.join(WORLD, 'assets', 'blender')
sys.path.insert(0, os.path.join(WORLD, 'tools'))
import worldsmith  # noqa: E402  (shared height function and article stripping)


def load(name):
    with open(os.path.join(DATA, name), encoding='utf-8') as f:
        return json.load(f)


_mats = {}


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials):
        for item in list(block):
            if item.users == 0:
                block.remove(item)
    _mats.clear()


def material(hex_colour, mode=None):
    key = (hex_colour, mode)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('mat_%s_%s' % (hex_colour.strip('#'), mode or 'solid'))
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    h = hex_colour.lstrip('#')
    rgb = [((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)]  # sRGB → linear
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = 0.8
    if mode in ('glass', 'water'):
        bsdf.inputs['Alpha'].default_value = 0.45 if mode == 'glass' else 0.8
        m.blend_method = 'BLEND'
    if mode == 'emit':
        name = 'Emission Color' if 'Emission Color' in bsdf.inputs else 'Emission'
        bsdf.inputs[name].default_value = (*rgb, 1)
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = 1.5
    _mats[key] = m
    return m


Y_UP = Matrix.Rotation(math.pi / 2, 4, 'X')        # recipes are written Y-up like Three.js
AXIS_Y = Matrix.Rotation(-math.pi / 2, 4, 'X')     # Blender cylinders/cones point along Z; recipes along Y


def part(shape, dims, pos, colour, opts, tint):
    seg = opts.get('seg', 14)
    if shape == 'box':
        bpy.ops.mesh.primitive_cube_add(size=1)
        ob = bpy.context.object
        ob.data.transform(Matrix.Diagonal((dims[0], dims[1], dims[2], 1)))
    elif shape == 'cyl':
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=dims[1], radius2=dims[0], depth=dims[2])
        ob = bpy.context.object
        ob.data.transform(AXIS_Y)
    elif shape == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=dims[0], radius2=0, depth=dims[1])
        ob = bpy.context.object
        ob.data.transform(AXIS_Y)
    elif shape == 'sph':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=dims[0])
        ob = bpy.context.object
    else:
        bpy.ops.mesh.primitive_torus_add(major_radius=dims[0], minor_radius=dims[1], major_segments=24, minor_segments=8)
        ob = bpy.context.object
        ob.data.transform(AXIS_Y.inverted())  # Blender torus lies in XY with axis Z: same as Three.js once Y-up
    ob.location = pos
    if 'r' in opts:
        ob.rotation_mode = 'ZYX'                    # = Three.js Euler order 'XYZ'
        ob.rotation_euler = [math.radians(a) for a in opts['r']]
    if 'k' in opts:
        ob.scale = opts['k']
    ob.data.materials.append(material(tint if colour == 't' else colour, opts.get('m')))
    if 'a' in opts:
        ob['anim'] = opts['a']
    return ob


def build(kits, kind, tint, name):
    """One joined mesh per object, already converted from the Y-up recipe to Blender's Z-up."""
    k = kits['kinds'][kind]
    parts = k['parts'] if isinstance(k, dict) else k
    obs = [part(p[0], p[1], p[2], p[3], p[4] if len(p) > 4 else {}, tint or '#c0c0c0') for p in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.data.transform(Y_UP)
    ob.name = ob.data.name = name
    return ob


def export(path, selected=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=selected, export_extras=True, export_yup=True)


def cmd_kits():
    kits, cur = load('kits.json'), load('curriculum.json')
    for v in cur['vocab']:
        clear_scene()
        ob = build(kits, v['kind'], v.get('tint'), v['id'])
        ob['vocab'] = v['id']
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        export(os.path.join(OUT, v['id'] + '.glb'))
        print('kit', v['id'])


def cmd_earth(segments=192, rings=96):
    """A unit sphere whose UVs match the Atlas' equirectangular map texture (u = lon, v = lat),
    oriented like js/atlas.js expects: glTF +Y is north, lon 0 faces +X, lon 90°E faces -Z."""
    import bmesh  # type: ignore
    clear_scene()
    me = bpy.data.meshes.new('earth')
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    grid = []
    for j in range(rings + 1):
        lat = math.pi / 2 - math.pi * j / rings
        row = []
        for i in range(segments + 1):          # duplicate seam column so the texture wraps cleanly
            lon = -math.pi + 2 * math.pi * i / segments
            # glTF (x, y, z) = (cos lat cos lon, sin lat, -cos lat sin lon); Blender is Z-up: (x, -z_gltf, y_gltf)
            row.append(bm.verts.new((math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))))
        grid.append(row)
    for j in range(rings):
        for i in range(segments):
            # pole rows keep one vertex per column (like three.js), so every face is a quad with its own UVs
            corners = [(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)]
            f = bm.faces.new([grid[a][b] for a, b in corners])
            for loop, (a, b) in zip(f.loops, corners):
                loop[uv].uv = (b / segments, 1 - a / rings)   # Blender v is bottom-up
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new('earth', me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(material('#a9d6ef'))
    path = os.path.join(WORLD, 'assets', 'earth.glb')
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    export(path)
    print('earth', path)


def terrain(T, step=4):
    flats = T.get('flats', [])
    n = int(T['size'] / step) + 1
    half = T['size'] / 2
    verts, faces = [], []
    for j in range(n):
        for i in range(n):
            x, z = -half + i * step, -half + j * step
            # Three.js (x, y, z) → Blender (x, -z, y)
            verts.append((x, -z, worldsmith.height_at(x, z, T, flats)))
    for j in range(n - 1):
        for i in range(n - 1):
            a = j * n + i
            faces.append((a, a + n, a + n + 1, a + 1))
    me = bpy.data.meshes.new('terrain')
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new('terrain', me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(material('#6fa04e'))
    ob['vocab'] = 'grass'
    return ob


def cmd_world():
    kits, world = load('kits.json'), load('world.json')
    clear_scene()
    terrain(world['terrain'])
    protos, count = {}, {}
    for o in world['objects']:
        key = (o['k'], o.get('t'))
        if key not in protos:
            protos[key] = build(kits, o['k'], o.get('t'), 'proto_%s' % o['k'])
            protos[key].hide_set(True)
        src = protos[key]
        ob = bpy.data.objects.new('tmp', src.data)        # linked duplicate: shared mesh, own transform
        bpy.context.collection.objects.link(ob)
        x, y, z = o['p']
        ob.location = (x, -z, y)
        ob.rotation_euler = (0, 0, o['yaw'])
        ob.scale = (o.get('s', 1),) * 3
        vid = o['v'].replace('zone:', 'zone_')
        count[vid] = count.get(vid, 0) + 1
        ob.name = '%s_%d' % (vid, count[vid])
        ob['vocab'] = o['v']
        ob['zone'] = o.get('zone') or ''
    bpy.ops.object.select_all(action='DESELECT')
    for ob in bpy.context.collection.objects:
        if not ob.name.startswith('proto_'):
            ob.select_set(True)
    export(os.path.join(OUT, 'world.glb'))
    print('world.glb with %d objects' % len(world['objects']))


def cmd_tag(blend):
    """Give your own models vocabulary ids from their names, in any of the six languages."""
    bpy.ops.wm.open_mainfile(filepath=blend)
    cur = load('curriculum.json')
    lookup = {}
    for v in cur['vocab'] + cur['surfaces']:
        for lang, w in zip(cur['order'], v['w']):
            for k in (w, worldsmith.strip_article(w, cur['articles'][lang]), v['id'], v.get('kind', '')):
                if k:
                    lookup.setdefault(worldsmith.norm(k), v['id'])
    tagged, missing = 0, []
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        n = worldsmith.norm(ob.name.split('.')[0])
        vid = lookup.get(n) or next((lookup[t] for t in n.split() if t in lookup and len(t) > 2), None)
        if vid:
            ob['vocab'] = vid
            tagged += 1
        else:
            missing.append(ob.name)
    bpy.ops.wm.save_mainfile()
    print('tagged %d objects; untagged: %s' % (tagged, ', '.join(missing[:40]) or 'none'))
    export(os.path.join(OUT, os.path.splitext(os.path.basename(blend))[0] + '.glb'), selected=False)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if '--kits' in argv:
        cmd_kits()
    if '--world' in argv:
        cmd_world()
    if '--earth' in argv:
        cmd_earth()
    if '--tag' in argv:
        cmd_tag(argv[argv.index('--tag') + 1])
    if not argv:
        print(__doc__)
