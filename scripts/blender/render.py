# Imágenes finales con fondo transparente. Uso: python render.py <slug> tresc,frente,lado,bajo|sombra|giro b|m|a [cuadros] [carpeta]
import sys,time,json,math,numpy as np,bpy
from estudio import *
if 'trazo' in geo.CFG: from piezas import build
from PIL import Image
OUT=os.environ.get('SALIDA',os.path.join(os.getcwd(),'salida',sys.argv[1])); os.makedirs(OUT,exist_ok=True)
def ground(root):
    # inclinación con que descansa sobre una mesa: aro inferior y puntas de varilla
    P=np.concatenate([np.array([o.matrix_local@v.co for v in o.data.vertices]) for o in root.children]); A=P[P[:,1]<1.5]; y0=A[A[:,2]<A[:,2].min()+.02].mean(0)
    Q=P[P[:,1]>8]; a=np.degrees(np.arctan2(Q[:,2]-y0[2],Q[:,1]-y0[1]).min()); return a,y0
def rgba(beauty,cover):
    """fondo blanco a transparente: lo macizo queda opaco, la mica deja ver el fondo y se borran las motas sueltas"""
    from scipy.ndimage import binary_dilation,label
    b=np.asarray(Image.open(beauty).convert('RGB')).astype(float)/255; c=np.asarray(Image.open(cover).convert('RGBA')).astype(float)[...,3]/255
    a=np.maximum(1-b.min(2),c*geo.CFG.get('cubre',1.)); a[a<.012]=0
    t=np.clip((a-.012)/.06,0,1); a=np.where(c<.02,a*t*t*(3-2*t),a)          # el velo de la mica clara se apaga para que no quede manchada
    m,_=label(binary_dilation(a>.02,iterations=6)); s=np.bincount(m.ravel()); s[0]=0; a=np.where(m==s.argmax(),a,0)
    rgb=np.where(a[...,None]>0,(b-(1-a[...,None]))/np.maximum(a[...,None],1e-3),0).clip(0,1)
    return Image.fromarray((np.dstack([rgb,a])*255).round().astype('uint8'))
def cover(root,path,w,h):
    # máscara de lo que tapa de verdad: acetato, metal y varillas, sin mica ni cristal
    s=bpy.context.scene; hid=[o for o in root.children if o.name.startswith(('Mica','Frente cristal','Plaqueta'))]
    for o in hid: o.hide_render=True
    m=bpy.data.materials.get('masc') or principled('masc',(0,0,0),1); s.view_layers[0].material_override=m
    render(path,w,h,24,True); s.view_layers[0].material_override=None
    for o in hid: o.hide_render=False
def sombra(root,tilt,y0,path,w,h,vista='bajo'):
    # sombra sola sobre una mesa, con luz de ventana desde la derecha y atrás; va en otra capa, multiplicada bajo el marco
    from mathutils import Quaternion as Q
    a,e,wd,r,u=VIEWS[vista]; pose(root,a,e,tilt); cam(wd,r,u); giro=Q((1,0,0),math.radians(e)); bpy.context.view_layer.update()
    P=np.array([root.matrix_world@o.matrix_local@v.co for o in root.children for v in o.data.vertices]); n=np.array(giro@Vector((0,0,1))); z=(P@n).min()
    bpy.ops.mesh.primitive_plane_add(size=80); p=bpy.context.object; p.rotation_mode='QUATERNION'; p.rotation_quaternion=giro; p.location=Vector(n*(z-.004)); p.is_shadow_catcher=True; m=bpy.data.materials.new('mesa'); m.use_nodes=True; p.data.materials.append(m)
    wd_=bpy.data.worlds.new('luz'); wd_.use_nodes=True; [q for q in wd_.node_tree.nodes if q.type=='BACKGROUND'][0].inputs[0].default_value=(1,1,1,1); [q for q in wd_.node_tree.nodes if q.type=='BACKGROUND'][0].inputs[1].default_value=.9; bpy.context.scene.world=wd_
    l=bpy.data.lights.new('ventana','SUN'); l.energy=2.2; l.angle=math.radians(16); o=bpy.data.objects.new('ventana',l); bpy.context.collection.objects.link(o); d=giro@Vector((-.42,-.2,-.88)); o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('-Z','Y')
    for c in root.children: c.visible_camera=False
    render(path+'_s.png',w,h,96,True); im=Image.open(path+'_s.png').convert('RGBA'); al=im.getchannel('A'); g=np.minimum(1,np.minimum(np.arange(w),np.arange(w)[::-1])/(w*.07)); al=Image.fromarray((np.array(al)*(g*g*(3-2*g))).astype('uint8')); s=Image.new('RGBA',im.size,(0,0,0,0)); s.putalpha(al); s.save(path+'.webp',quality=80,method=6)
if __name__=='__main__':
    what=sys.argv[2]; q=sys.argv[3]; w,h,sp,res=dict(b=(900,675,48,.3),m=(1400,1050,96,.15),a=(2400,1500,128,.14))[q]
    reset(); root,M=build(res); studio(); tilt,y0=ground(root); print('inclinación',round(tilt,2))
    if what=='sombra': sombra(root,tilt,y0,f'{OUT}/bajo_sombra',w//2,h//2)
    elif what=='giro':
        n=int(sys.argv[4]); w,h=(1280,800) if q!='b' else (640,400)
        for k in range(n):
            f=f'{OUT}/giro_{k:02d}'
            if os.path.exists(f+'.webp'): continue
            pose(root,-360*k/n,12,0); c=cam(22.4,0,-.45,56)
            root.location=root.rotation_quaternion@Vector((0,-6.2,0))
            t=time.time(); render(f+'_b.png',w,h,64); cover(root,f+'_c.png',w,h); rgba(f+'_b.png',f+'_c.png').save(f+'.webp',quality=90,method=6); print(k,round(time.time()-t),'s',flush=True)
    else:
        for v in what.split(','):
            a,e,wd,r,u=VIEWS[v]; pose(root,a,e,0 if v=='frente' else tilt); cam(wd,r,u); t=time.time(); f=f'{OUT}/{v}'
            render(f+'_b.png',w,h,sp); cover(root,f+'_c.png',w,h); im=rgba(f+'_b.png',f+'_c.png'); im.save(f+'.png'); print(v,round(time.time()-t),'s',flush=True)
