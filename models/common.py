"""Shared helpers for the vinyl models. 1 Blender unit = 10 cm, Z up."""
import bpy, math
from mathutils import Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, color, rough=.5, metal=0., coat=0., emit=None, aniso=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = [((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92
         for v in (int(color[i:i + 2], 16) / 255 for i in (0, 2, 4))]
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*c, 1)
    return m

def finish(o, mat, bevel=0., seg=3, parent=None, name=None, angle=35):
    if name:
        o.name = name
    o.data.materials.clear()
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg, 'ANGLE', math.radians(30)
        b.harden_normals = False
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    if o.type == 'MESH':
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        # Booleans can append an empty slot for the cutter.
        while len(o.data.materials) > 1:
            o.data.materials.pop()
        o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    if parent:
        o.parent = parent
    return o

def box(mat, size, at, bevel=0., seg=3, parent=None, name=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, bevel, seg, parent, name)

def cyl(mat, r, h, at, verts=64, bevel=0., seg=3, parent=None, name=None, rot=(0, 0, 0), r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r if r2 is None else r2, depth=h, location=at, rotation=rot)
    return finish(bpy.context.object, mat, bevel, seg, parent, name)

def lathe(mat, profile, at=(0, 0, 0), verts=160, parent=None, name=None):
    pts, faces, n = [], [], len(profile)
    for i in range(verts):
        a = 2 * math.pi * i / verts
        pts += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(verts):
        j = (i + 1) % verts
        faces += [(i * n + k, j * n + k, j * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    me = bpy.data.meshes.new(name or 'lathe')
    me.from_pydata(pts, [], faces)
    me.validate()
    o = bpy.data.objects.new(name or 'lathe', me)
    o.location = at
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return finish(o, mat, parent=parent)

def text(mat, body, size, at, font='arialbd.ttf', parent=None, rot=(0, 0, 0), align='CENTER'):
    bpy.ops.object.text_add(location=at, rotation=rot)
    o = bpy.context.object
    o.data.body, o.data.size, o.data.align_x, o.data.align_y = body, size, align, 'CENTER'
    o.data.font = bpy.data.fonts.load('C:/Windows/Fonts/' + font, check_existing=True)
    o.data.resolution_u = 3
    bpy.ops.object.convert(target='MESH')
    return finish(bpy.context.object, mat, parent=parent)

def join(objects, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o

def bake(o, path, size, nodes, samples=96, uv='bake'):
    """Bake emission from `nodes(tree) -> color socket` for every slot into one image."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    p = bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type = 'HIP'
        p.get_devices()
        for d in p.devices:
            d.use = d.type == 'HIP'
        s.cycles.device = 'GPU'
    except TypeError:
        pass
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    layer = o.data.uv_layers.get(uv) or o.data.uv_layers.new(name=uv)
    o.data.uv_layers.active = layer
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, area_weight=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    image = bpy.data.images.new('bake', size, size)
    undo = []
    for slot in o.material_slots:
        t = slot.material.node_tree
        out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        old = out.inputs['Surface'].links[0].from_socket
        em = t.nodes.new('ShaderNodeEmission')
        sock, made = nodes(t)
        t.links.new(sock, em.inputs['Color'])
        t.links.new(em.outputs[0], out.inputs['Surface'])
        img = t.nodes.new('ShaderNodeTexImage')
        img.image = image
        t.nodes.active = img
        undo.append((t, out, old, [em, img, *made]))
    bpy.ops.object.bake(type='EMIT', margin=6)
    for t, out, old, made in undo:
        t.links.new(old, out.inputs['Surface'])
        for n in made:
            t.nodes.remove(n)
    image.filepath_raw = path
    image.file_format = 'PNG'
    image.save()
    return image

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
        export_cameras=False, export_lights=False, export_image_format='WEBP', export_image_quality=88)

def render(path, eye, target, size=(1200, 850), lens=50):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising = 48, True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .78, .74, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .5
    bpy.ops.object.light_add(type='AREA', location=(-4, 3, 6)); l = bpy.context.object
    l.data.energy, l.data.size = 500, 3
    l.rotation_euler = (-l.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.object.camera_add(location=eye); c = bpy.context.object
    c.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    c.data.lens = lens
    s.camera = c
    s.render.resolution_x, s.render.resolution_y = size
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
