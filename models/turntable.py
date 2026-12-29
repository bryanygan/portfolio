"""BG-001 turntable. Run: blender -b -P models/turntable.py -- [preview.png]"""
import bpy, math, os, sys
sys.path.append(os.path.dirname(__file__))
from common import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
reset()

alu = material('Aluminium', 'c9c5bb', .36, .85)
champagne = material('Plate', 'd8d1c2', .42, .55)
dark = material('Base', '232326', .62, .1)
rubber = material('Rubber', '141416', .88)
chrome = material('Chrome', 'e9e8e4', .14, 1)
black = material('Black', '1a1a1c', .38, .4)
white = material('Ink', '2a2926', .7)
pale = material('Pale ink', 'f1ede2', .6)
red = material('Red', 'ee481b', .38, 0, .6)
brass = material('Brass', 'c69b57', .28, 1)
felt = material('Slipmat', '26262a', .97)
led = material('LED', 'ff4a1c', .4, 0, 0, 1.5)

# Geometry shared with src/components/vinyl/grooves.ts. Record plane z = .25.
CX, CY, PX, PY, PZ, LENGTH = -.5, .02, 1.17, 1.37, .53, 2.3
body = []
def B(o): body.append(o); return o

# Plinth: rubberised base, shadow gap and a machined top plate with a platter well.
B(box(dark, (4.6, 3.6, .46), (0, 0, -.33), .14, 5))
B(box(rubber, (4.5, 3.5, .06), (0, 0, -.1), .02))
plate = box(champagne, (4.6, 3.6, .13), (0, 0, -.035), .045, 4)
bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=1.7, depth=.2, location=(CX, CY, .07))
well = bpy.context.object
mod = plate.modifiers.new('well', 'BOOLEAN'); mod.object = well; mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'
finish(plate, champagne)
bpy.data.objects.remove(well)
B(plate)
B(lathe(black, [(1.7, -.03), (1.7, .036), (1.715, .04), (1.735, .034), (1.74, .028)], (CX, CY, 0)))
for x in (-1.9, 1.9):
    for y in (-1.45, 1.45):
        B(cyl(rubber, .25, .12, (x, y, -.72), 40, .02))
        B(cyl(alu, .29, .16, (x, y, -.6), 48, .025))

# Start/stop, speed keys and strobe tower along the front edge.
B(box(black, (.42, .42, .03), (-2.02, -1.52, .035), .02))
# The keys and the fader move, so each is its own part.
join([box(alu, (.36, .36, .05), (-2.02, -1.52, .06), .025, 4),
    text(white, 'START · STOP', .036, (-2.02, -1.52, .0865))], 'StartStop')
for i, s in enumerate(('33', '45')):
    x = -1.66 + .24 * i
    B(box(black, (.2, .13, .02), (x, -1.665, .035), .01))
    join([box(alu, (.17, .1, .035), (x, -1.665, .052), .014),
        text(white, s, .06, (x, -1.665, .0705))], 'Key' + s)
    B(cyl(black, .02, .014, (x, -1.54, .034), 24, .004))
    cyl(led, .013, .012, (x, -1.54, .038), 20, name='Led' + s)
B(cyl(alu, .13, .2, (-2.05, -1.02, .1), 48, .02))
B(cyl(black, .1, .03, (-2.05, -1.02, .21), 48, .01))

# Pitch fader and scale.
B(box(black, (.3, 1.5, .012), (1.93, -.5, .032), .005))
B(box(rubber, (.03, 1.32, .02), (1.93, -.5, .032)))
for i in range(-8, 9):
    w = .07 if i % 4 == 0 else .04
    B(box(pale, (w, .007, .003), (1.84 - w / 2 + .03, -.5 + i * .078, .0395)))
for i in (-8, -4, 0, 4, 8):
    B(text(pale, str(abs(i)), .045, (2.035, -.5 + i * .078, .0395)))
fader = join([box(black, (.2, .13, .09), (1.93, -.5, .08), .02),
    box(pale, (.2, .012, .004), (1.93, -.5, .1255))], 'Fader')

# Badge.
B(text(white, 'BG–001', .15, (1.62, -1.5, .0312), align='LEFT'))
B(text(white, 'DIRECT DRIVE STEREO', .045, (1.63, -1.62, .0312), align='LEFT'))

# Tonearm bearing assembly.
B(cyl(black, .43, .06, (PX, PY - .02, .05), 96, .015))
B(cyl(alu, .36, .1, (PX, PY - .02, .11), 96, .02))
for i in range(48):
    a = i * math.tau / 48
    B(box(rubber, (.03, .008, .07), (PX + .358 * math.cos(a), PY - .02 + .358 * math.sin(a), .11), rot=(0, 0, a)))
B(cyl(black, .23, .16, (PX, PY, .22), 72, .02))
B(cyl(chrome, .14, .09, (PX, PY, .33), 64, .01))
for x in (-.17, .17):
    B(box(alu, (.05, .2, .3), (PX + x, PY, .5), .02))
    B(cyl(chrome, .035, .03, (PX + x * 1.18, PY, PZ), 32, .006, rot=(0, math.pi / 2, 0)))
B(box(alu, (.39, .2, .05), (PX, PY, .365), .02))
# Anti-skate dial, cue lever and arm rest.
B(cyl(black, .11, .1, (PX + .52, PY + .06, .08), 48, .015))
B(cyl(chrome, .085, .02, (PX + .52, PY + .06, .14), 48, .006))
B(cyl(alu, .05, .1, (PX + .42, PY - .42, .08), 32, .01))
B(cyl(chrome, .014, .3, (PX + .5, PY - .5, .19), 20, 0, rot=(math.radians(38), math.radians(28), 0)))
B(cyl(black, .032, .1, (PX + .565, PY - .588, .3), 24, .012, rot=(math.radians(38), math.radians(28), 0)))
B(cyl(alu, .06, .3, (PX + .035, PY - 1.12, .17), 32, .01))
B(box(black, (.18, .09, .06), (PX + .035, PY - 1.12, .35), .02))
for x in (-.07, .07):
    B(box(black, (.035, .09, .16), (PX + .035 + x, PY - 1.12, .43), .012))

static = join(body, 'Body')
light = cyl(led, .05, .012, (-2.05, -1.02, .228), 32, name='Lamp')

# Platter. Origin on the spindle.
platter = bpy.data.objects.new('Platter', None)
bpy.context.collection.objects.link(platter)
platter.location = (CX, CY, 0)
parts = [lathe(alu, [(.0, .0), (1.5, 0), (1.655, .015), (1.66, .03), (1.635, .15), (1.632, .165),
    (1.64, .175), (1.64, .195), (1.625, .205), (1.55, .205), (1.54, .198), (0, .198)], verts=200)]
for row in range(4):
    n, z = (150, 144, 138, 132)[row], .042 + row * .028
    r = 1.662 - (z - .03) * .21
    for i in range(n):
        a = i * math.tau / n
        parts.append(None)
        me = bpy.data.meshes.get('dot')
        if not me:
            bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.0092, radius2=.006, depth=.005)
            me = bpy.context.object.data; me.name = 'dot'; me.materials.append(chrome)
            bpy.data.objects.remove(bpy.context.object)
        d = bpy.data.objects.new('dot', me.copy())
        d.location = (r * math.cos(a), r * math.sin(a), z)
        d.rotation_euler = (0, math.radians(78), a)
        bpy.context.collection.objects.link(d)
        parts[-1] = d
rim = join(parts, 'Rim'); rim.parent = platter
mat = lathe(felt, [(.0, .222), (1.485, .222), (1.495, .216), (1.495, .198)], verts=128, name='Mat'); mat.parent = platter
# A quiet concentric mark, visible between records.
mark = [lathe(red, [(r, .2226), (r + .018, .2226)], verts=128) for r in (1.33, 1.25)]
mark.append(text(pale, 'OFF THE CLOCK', .15, (0, .72, .2228), 'georgiaz.ttf'))
m = join(mark, 'Mark'); m.parent = platter
pin = lathe(chrome, [(.036, .2), (.036, .32), (.03, .345), (.014, .36), (0, .362)], verts=32, name='Spindle'); pin.parent = platter

# Tonearm: yaw on the outer empty, lift on the inner. Rest pose points to -Y.
yaw = bpy.data.objects.new('ArmYaw', None); yaw.location = (PX, PY, PZ)
lift = bpy.data.objects.new('ArmLift', None); lift.parent = yaw
for e in (yaw, lift): bpy.context.collection.objects.link(e)
curve = bpy.data.curves.new('tube', 'CURVE')
curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = '3D', .036, 5, 14
sp = curve.splines.new('BEZIER')
O = math.radians(22)
neck = (.42 * math.sin(O), -LENGTH + .42 * math.cos(O))
pts = [((0, .3, 0), (0, .2, 0), (0, .1, 0)), ((0, -.62, 0), (0, -.4, 0), (0, -.92, 0)),
       ((.2, -1.5, 0), (.12, -1.2, 0), (.255, -1.7, 0)), ((neck[0], neck[1], 0), (neck[0] + .06, neck[1] + .15, 0), (neck[0], neck[1], 0))]
sp.bezier_points.add(len(pts) - 1)
for q, (co, l, r) in zip(sp.bezier_points, pts):
    q.co, q.handle_left, q.handle_right = co, l, r
    q.handle_left_type = q.handle_right_type = 'FREE'
sp.bezier_points[0].handle_left, sp.bezier_points[0].handle_right = (0, .4, 0), (0, .1, 0)
tube = bpy.data.objects.new('tube', curve)
bpy.context.collection.objects.link(tube)
bpy.context.view_layer.objects.active = tube
bpy.ops.object.select_all(action='DESELECT'); tube.select_set(True)
bpy.ops.object.convert(target='MESH')
arm = [finish(bpy.context.object, chrome)]
Y = (math.pi / 2, 0, 0)
arm.append(cyl(chrome, .085, .24, (0, 0, 0), 48, .02, rot=Y))
arm.append(cyl(black, .03, .32, (0, 0, 0), 24, .004, rot=(0, math.pi / 2, 0)))
arm.append(cyl(chrome, .05, .3, (0, .3, 0), 40, .008, rot=Y))
arm.append(cyl(alu, .165, .24, (0, .42, 0), 96, .018, rot=Y))
arm.append(cyl(black, .168, .07, (0, .29, 0), 96, .01, rot=Y))
for i in range(40):
    a = i * math.tau / 40
    arm.append(box(pale if i % 4 == 0 else alu, (.004, .05 if i % 4 == 0 else .025, .004),
        (.1685 * math.sin(a), .285, .1685 * math.cos(a)), rot=(0, a, 0)))
# Headshell, cartridge and stylus, turned to the offset angle.
def H(d, side, z):
    return (neck[0] - d * math.sin(O) + side * math.cos(O), neck[1] - d * math.cos(O) - side * math.sin(O), z)
R = (0, 0, -O)
arm.append(cyl(black, .052, .12, H(-.01, 0, 0), 40, .01, rot=(math.pi / 2, 0, -O)))
arm.append(cyl(brass, .054, .02, H(.055, 0, 0), 40, .004, rot=(math.pi / 2, 0, -O)))
arm.append(box(black, (.17, .4, .028), H(.27, 0, .005), .012, 3, rot=R))
arm.append(box(chrome, (.13, .03, .012), H(.36, .14, .005), .005, 2, rot=R))
arm.append(box(chrome, (.03, .06, .012), H(.36, .2, .012), .005, 2, rot=(math.radians(18), 0, -O)))
arm.append(box(red, (.14, .27, .12), H(.33, 0, -.075), .02, 3, rot=R))
arm.append(box(black, (.12, .12, .07), H(.43, 0, -.15), .015, 3, rot=R))
arm.append(text(pale, 'BG', .07, H(.3, 0, .0205), rot=(0, 0, -O)))
for s in (-.045, .045):
    arm.append(cyl(chrome, .013, .02, H(.2, s, .022), 16, .003))
arm.append(cyl(brass, .007, .15, H(.4, 0, -.215), 12, 0, rot=(math.pi / 2 - .5, 0, -O)))
arm.append(cyl(chrome, .012, .055, (0, -LENGTH, -.2525), 12, 0, r2=.012))
a = join(arm, 'Arm'); a.parent = lift
# Sharpen the tip so contact reads as a point.
for v in a.data.vertices:
    if abs(v.co.x) < .02 and abs(v.co.y + LENGTH) < .02 and v.co.z < -.27:
        v.co.x *= .15; v.co.y = -LENGTH + (v.co.y + LENGTH) * .15

# Ambient occlusion is baked with the platter in place, the arm and fader hidden.
def ao(t):
    n = t.nodes.new('ShaderNodeAmbientOcclusion'); n.samples = 24; n.inputs['Distance'].default_value = .9
    return n.outputs['Color'], [n]
a.hide_render = fader.hide_render = True
bake(static, ROOT + '/.tmp/turntable-ao.png', 1024, ao, 48)
a.hide_render = fader.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/models/turntable.blend')
export(ROOT + '/models/turntable.glb')
print('TRIS', sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons))
if '--' in sys.argv:
    yaw.rotation_euler.z = -.42
    render(sys.argv[-1], (1.2, -6.6, 5.6), (0, -.1, 0))
