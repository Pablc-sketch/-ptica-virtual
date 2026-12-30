# Imágenes finales con fondo transparente. Uso: python render.py <slug> tresc,frente,lado|giro b|m|a [cuadros] [carpeta]
import sys,time,json,math,numpy as np,bpy
from estudio import *
from PIL import Image
OUT=os.environ.get('SALIDA',os.path.join(os.getcwd(),'salida',sys.argv[1])); os.makedirs(OUT,exist_ok=True)
def ground(root):
    # inclinación con que descansa sobre una mesa: aro inferior y puntas de varilla
    P=np.concatenate([np.array([o.matrix_local@v.co for v in o.data.vertices]) for o in root.children]); y0=P[P[:,2]<P[:,2].min()+.02].mean(0); best=None
    Q=P[P[:,1]>8]; a=np.degrees(np.arctan2(Q[:,2]-y0[2],Q[:,1]-y0[1]).min()); return a,y0
def rgba(beauty,cover):
    b=np.asarray(Image.open(beauty).convert('RGB')).astype(float)/255; c=np.asarray(Image.open(cover).convert('RGBA')).astype(float)[...,3]/255
    a=np.maximum(1-b.min(2),c); a=np.where(a<.012,0,a); rgb=np.where(a[...,None]>0,(b-(1-a[...,None]))/np.maximum(a[...,None],1e-3),0).clip(0,1)
    return Image.fromarray((np.dstack([rgb,a])*255).round().astype('uint8'))
def cover(root,path,w,h):
    # máscara de lo que tapa de verdad: acetato, metal y varillas, sin mica ni cristal
    s=bpy.context.scene; hid=[o for o in root.children if o.name.startswith(('Mica','Frente cristal'))]
    for o in hid: o.hide_render=True
    m=bpy.data.materials.get('masc') or principled('masc',(0,0,0),1); s.view_layers[0].material_override=m
    render(path,w,h,24,True); s.view_layers[0].material_override=None
    for o in hid: o.hide_render=False
if __name__=='__main__':
    what=sys.argv[2]; q=sys.argv[3]; w,h,sp,res=dict(b=(900,675,48,.3),m=(1400,1050,96,.15),a=(2400,1500,192,.14))[q]
    reset(); root,M=build(res); studio(); tilt,y0=ground(root); print('inclinación',round(tilt,2))
    if what=='giro':
        n=int(sys.argv[4]); w,h=(1600,1000) if q!='b' else (640,400)
        for k in range(n):
            f=f'{OUT}/giro_{k:02d}'
            if os.path.exists(f+'.webp'): continue
            pose(root,-360*k/n,12,0); c=cam(22.4,0,-.45,56)
            root.location=root.rotation_quaternion@Vector((0,-6.2,0))
            t=time.time(); render(f+'_b.png',w,h,sp if q!='a' else 160); cover(root,f+'_c.png',w,h); rgba(f+'_b.png',f+'_c.png').save(f+'.webp',quality=90,method=6); print(k,round(time.time()-t),'s',flush=True)
    else:
        for v in what.split(','):
            a,e,wd,r,u=VIEWS[v]; pose(root,a,e,0 if v=='frente' else tilt); cam(wd,r,u); t=time.time(); f=f'{OUT}/{v}'
            render(f+'_b.png',w,h,sp); cover(root,f+'_c.png',w,h); im=rgba(f+'_b.png',f+'_c.png'); im.save(f+'.png'); print(v,round(time.time()-t),'s',flush=True)
