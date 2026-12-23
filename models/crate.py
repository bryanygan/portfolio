"""Pine record crate, baked to one texture. Run: blender -b -P models/crate.py -- [preview.png]"""
import bpy, math, os, random, sys
sys.path.append(os.path.dirname(__file__))
from common import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
reset()
random.seed(4)
along_x, along_y = material('WoodX', 'c99a63'), material('WoodY', 'c99a63')
steel, ink = material('Steel', '8f8c86', .4, .9), material('Stencil', '2b2019', .85)
W, D, H, T = 3.62, 4.7, 2.3, .13      # outer width, depth, height, board thickness
parts = []
def board(mat, size, at, hole=False):
    j = lambda: random.uniform(-.006, .006)
    o = box(mat, size, (at[0] + j(), at[1] + j(), at[2] + j()), 0 if hole else .022, 2, rot=(j() * .5, j() * .5, j() * .5))
    if hole:
        bpy.ops.mesh.primitive_cube_add(size=1, location=at)
        c = bpy.context.object; c.scale = (.95, 1, .3); bpy.ops.object.transform_apply(location=False, scale=True)
        b = c.modifiers.new('b', 'BEVEL'); b.width, b.segments = .149, 6
        b.limit_method, b.affect = 'NONE', 'EDGES'
        bpy.ops.object.modifier_apply(modifier='b')
        m = o.modifiers.new('hole', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
        finish(o, mat, .022, 2)
        bpy.data.objects.remove(c)
    parts.append(o)
# Floor, long sides, then the ends with grab handles.
for i in range(5):
    board(along_y, (W / 5 - .03, D - .1, .1), (-W / 2 + W / 10 + i * W / 5, 0, .05))
gap, slat = .07, (H - .1 - .07 * 2) / 3
for k in range(3):
    z = .1 + slat / 2 + k * (slat + gap)
    for x in (-1, 1):
        board(along_y, (T, D, slat), (x * (W / 2 - T / 2), 0, z))
    for y in (-1, 1):
        board(along_x, (W - 2 * T, T, slat), (0, y * (D / 2 - T / 2 - .02), z), hole=k == 2)
for x in (-1, 1):
    for y in (-1, 1):
        post = box(along_x, (.2, .2, H - .15), (x * (W / 2 - T - .1), y * (D / 2 - T - .12), .1 + (H - .15) / 2), .02, 2)
        parts.append(post)
crate = join(parts, 'Crate')
nails = [cyl(steel, .022, .012, (x * (W / 2 + .003), y * (D / 2 - .16) , .1 + slat * (.25 + .5 * n) + k * (slat + gap)), 12, .003, rot=(0, math.pi / 2, 0))
         for x in (-1, 1) for y in (-1, 1) for k in range(3) for n in (0, 1)]
nails = join(nails, 'Nails')
for name, label in (('StencilLive', 'SEEN LIVE'), ('StencilShelf', 'THE COLLECTION')):
    o = text(ink, label, .4 if len(label) < 12 else .3, (0, -D / 2 + .012, .1 + slat * 1.5 + gap), 'impact.ttf', rot=(math.pi / 2, 0, 0))
    o.name = name

def wood(t):
    N, L = t.nodes, t.links
    made = []
    def n(kind, **kw):
        x = N.new(kind); made.append(x)
        for k, v in kw.items(): x.inputs[k].default_value = v
        return x
    geo, isl = n('ShaderNodeNewGeometry'), n('ShaderNodeVectorMath')
    isl.operation = 'MULTIPLY_ADD'
    com = n('ShaderNodeCombineXYZ')
    for i in range(3): L.new(geo.outputs['Random Per Island'], com.inputs[i])
    L.new(com.outputs[0], isl.inputs[0]); isl.inputs[1].default_value = (37, 53, 19)
    L.new(geo.outputs['Position'], isl.inputs[2])
    mapping = n('ShaderNodeMapping')
    y = t.id_data.name == 'WoodY' if hasattr(t, 'id_data') and hasattr(t.id_data, 'name') else False
    y = any(m.name == 'WoodY' and m.node_tree == t for m in bpy.data.materials)
    mapping.inputs['Scale'].default_value = (4.6, .34, 4.6) if y else (.34, 4.6, 4.6)
    L.new(isl.outputs[0], mapping.inputs['Vector'])
    big = n('ShaderNodeTexNoise', Scale=.9, Detail=3., Distortion=.7); L.new(mapping.outputs[0], big.inputs['Vector'])
    ring = n('ShaderNodeMath'); ring.operation = 'MULTIPLY'; ring.inputs[1].default_value = 15; L.new(big.outputs[0], ring.inputs[0])
    sine = n('ShaderNodeMath'); sine.operation = 'PINGPONG'; sine.inputs[1].default_value = 1; L.new(ring.outputs[0], sine.inputs[0])
    fine = n('ShaderNodeTexNoise', Scale=16., Detail=5.); L.new(mapping.outputs[0], fine.inputs['Vector'])
    mix = n('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = .55
    L.new(sine.outputs[0], mix.inputs[0]); L.new(fine.outputs[0], mix.inputs[2])
    ramp = n('ShaderNodeValToRGB'); L.new(mix.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .3, (.63, .39, .185, 1)
    e[1].position, e[1].color = 1., (.36, .175, .066, 1)
    tone = n('ShaderNodeHueSaturation'); L.new(ramp.outputs[0], tone.inputs['Color'])
    mr = n('ShaderNodeMapRange'); mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = .82, 1.16
    L.new(geo.outputs['Random Per Island'], mr.inputs[0]); L.new(mr.outputs[0], tone.inputs['Value'])
    ao = n('ShaderNodeAmbientOcclusion', Distance=.7); ao.samples = 24
    pw = n('ShaderNodeGamma', Gamma=1.25); L.new(ao.outputs['Color'], pw.inputs[0])
    mul = n('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'
    L.new(tone.outputs[0], mul.inputs[0]); L.new(pw.outputs[0], mul.inputs[1])
    return mul.outputs[0], made

# Keep the lettering out of the occlusion bake.
for n in ('StencilLive', 'StencilShelf'): bpy.data.objects[n].hide_render = True
img = bake(crate, ROOT + '/.tmp/crate.png', 2048, wood, 64)
final = material('Crate', 'ffffff', .78)
t = final.node_tree
tex, uv = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeUVMap')
tex.image, uv.uv_map = img, 'bake'
t.links.new(uv.outputs[0], tex.inputs[0]); t.links.new(tex.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
crate.data.materials.clear(); crate.data.materials.append(final)
crate.data.polygons.foreach_set('material_index', [0] * len(crate.data.polygons))
for l in [l for l in crate.data.uv_layers if l.name != 'bake']: crate.data.uv_layers.remove(l)
bpy.data.objects['StencilLive'].hide_render = False
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/models/crate.blend')
export(ROOT + '/public/vinyl/models/crate.glb')
if '--' in sys.argv:
    render(sys.argv[-1], (2.6, -8.5, 5.4), (0, 0, .9))
