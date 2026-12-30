# GLB liviano para la web y su ficha .json (medidas, anclajes, partes supuestas). Uso: python exportar.py <slug>
import sys,json,math,numpy as np,bpy,os,tempfile
import forma as geo,estudio as scene
from estudio import mkmesh,relax,smoothn,principled,temples,reset
from scipy.spatial import cKDTree
from PIL import Image
SC=.01  # 1 unidad de la escena = 1 cm
def ramp(p,stops):
    k=[s[0] for s in stops]; return np.stack([np.interp(p,k,[s[1][c] for s in stops]) for c in range(3)],-1)
def noise(sh,sc,seed):
    from scipy.ndimage import gaussian_filter
    r=np.random.default_rng(seed).normal(size=sh); g=gaussian_filter(r,sc,mode='wrap'); return (g-g.mean())/g.std()
def lin2srgb(c): c=c.clip(0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def texture(path,w=1024,h=512):
    # color que deja pasar el acetato en 3,2 mm de espesor; vetas horizontales suaves
    z=np.linspace(24,-24,h)[:,None]+.9*noise((h,w),(9,40),1)
    C=geo.CFG['color']
    if C['tipo']=='foto':
        T=np.asarray(Image.open(scene.dibujo(path)).convert('RGB').resize((w,h),Image.LANCZOS)).astype(float)/255; T=np.where(T<=.04045,T/12.92,((T+.055)/1.055)**2.4); a=1-.12*T.mean(-1)
    else:
        p=((z-C['desde'])/(C['hasta']-C['desde'])).clip(0,1); st=C['paradas']
        d=np.exp(.33*noise((h,w),(6,26),2))[...,None]; T=np.exp(-ramp(p,st)*60*.32*d*.62)
        T=T*np.array([.84,.50,.8]); a=1-.18*(T[...,:1].max(-1)*(1-p))         # el ámbar deja ver un poco a través
    Image.fromarray((np.dstack([lin2srgb(T),a])*255).round().astype('uint8')).save(path)
    Image.fromarray((lin2srgb(T*.10)*255).round().astype('uint8')).save(path.replace('.png','_luz.jpg'),quality=88)
def low(name,v,f,N,ratio,mat,uv=False):
    b=geo.bend(v); p,q,r=b[f[:,0]],b[f[:,1]],b[f[:,2]]
    if (np.cross(q-p,r-p)*N[f[:,0]]).sum()<0: f=f[:,::-1]
    o=mkmesh(name,b,f,mat); m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False)
    P=np.array([x.co for x in o.data.vertices]); i=cKDTree(b*scene.S).query(P)[1]
    if uv:
        u=o.data.uv_layers.new(name='UVMap'); co=P/scene.S
        for l in o.data.loops: c=co[l.vertex_index]; u.data[l.index].uv=((c[0]+72)/144,(c[2]+24)/48)
    o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); o.data.normals_split_custom_set_from_vertices(N[i].tolist()); return o
def main(out,h=.2,ratio=.05):
    os.makedirs(os.path.dirname(out),exist_ok=True); reset()
    tmp=os.path.join(tempfile.mkdtemp(),'acetato.png'); texture(tmp)
    def tex(m,file,sock,alpha=False,strength=None):
        n,l=m.node_tree.nodes,m.node_tree.links; t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(file); b=[x for x in n if x.type=='BSDF_PRINCIPLED'][0]; l.new(t.outputs[0],b.inputs[sock]); 
        if alpha: l.new(t.outputs[1],b.inputs['Alpha'])
        if strength: b.inputs['Emission Strength'].default_value=strength
    fr=principled('frame',(1,1,1),.07); tex(fr,tmp,'Base Color',True); tex(fr,tmp.replace('.png','_luz.jpg'),'Emission Color',strength=1.)
    cr=principled('frame_cristal',(.80,.82,.85),.04); le=principled('lens',(.93,.97,1.),.02); ne=principled('frame_negro',(.008,.008,.009),.10); la=principled('frame_laca',(.010,.009,.009),.18); oro=principled('metal',(.83,.62,.38),.24,1)
    for m,a in((cr,.26),(le,.07)): [x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0].inputs['Alpha'].default_value=a
    for m in(fr,cr,le,ne,la,oro): m.use_backface_culling=True; m.surface_render_method='BLENDED' if m in(fr,cr,le) else 'DITHERED'
    x,z,t,col,cry=geo.front(h); parts=[]
    for nm,F,m,uv,rt in(('front',col,fr,True,ratio),('cristal',cry,cr,False,ratio)):
        v,f=geo.mc(F,x,z,t); N=geo.normals(F,x,z,t,v); v=relax(v,f,4); N=smoothn(N,f,5); parts.append(low(nm,v,f,N,rt,m,uv))
    def dec(o,r):
        m=o.modifiers.new('d','DECIMATE'); m.ratio=r; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d'); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons))
    M=dict(oro=oro,neg=ne,laca=la,tor=oro); T=temples(M); [dec(o,.10 if o.name.startswith(('Varilla','Punta')) else .35) for o in T]
    v,f=geo.lensmesh(nr=10,nc=120); L={}
    for sg,k in((1,'L'),(-1,'R')): o=mkmesh('lens_'+k,geo.bend(v*[sg,1,1]),f if sg>0 else f[:,::-1],le); scene.fixn(o); L[k]=o
    # origen: centro del puente, cara de atrás
    zb=(geo.O[np.abs(geo.O[:,0])<1][:,1]).mean(); org=np.array([0,0,zb])*scene.S
    def join(obs,name,piv):
        bpy.context.view_layer.update(); [q.select_set(False) for q in bpy.context.scene.objects]
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active=obs[0]
        if len(obs)>1: bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name
        bpy.context.scene.cursor.location=piv; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); o.select_set(False); return o
    front=join(parts,'front',org)
    piv={}; tm={}
    bpy.context.view_layer.update(); sx=[np.mean([(o.matrix_world@w.co).x for w in o.data.vertices]) for o in T]; lado={k:[o for o,x_ in zip(T,sx) if x_*sg>0] for k,sg in(('L',1),('R',-1))}
    for k in lado:
        obs=lado[k]
        h_=[o for o in obs if o.name.startswith('Bisagra')][0]; c=np.mean([list(h_.matrix_world@w.co) for w in h_.data.vertices],0); piv[k]=c; tm[k]=join(obs,'temple_'+k,c)
    for k in L: join([L[k]],'lens_'+k,org)
    al=[front,L['L'],L['R'],tm['L'],tm['R']]
    ear={}
    for k in tm:   # punto donde la varilla se apoya en la oreja: inicio de la curva, borde inferior
        P=np.array([tm[k].matrix_world@w.co for w in tm[k].data.vertices]); ylim=P[:,1].max(); s=P[np.abs(P[:,1]-(y0:=P[:,1].min()+9.6))<.12]; ear[k]=[s[:,0].mean(),s[:,1].mean(),s[:,2].min()]
    for o in al: o.location=[(a-b)*SC for a,b in zip(o.location,org)]; o.scale=(SC,)*3
    for o in al: o.select_set(True)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    g=lambda p:[round(float((p[0]-org[0])*SC),5),round(float((p[2]-org[2])*SC),5),round(float(-(p[1]-org[1])*SC),5)]
    bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_image_format='WEBP',export_image_quality=88,export_animations=False,export_cameras=False,export_lights=False,export_extras=False)
    P=np.concatenate([[list(o.matrix_world@w.co) for w in o.data.vertices] for o in al]); print('caja mm',((P.max(0)-P.min(0))*1000).round(1),'tri',sum(len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons) for o in al),'KB',os.path.getsize(out)//1024)
    return dict(bridge=[0,0,0],hingeL=g(piv['L']),hingeR=g(piv['R']),earL=g(ear['L']),earR=g(ear['R']))
def ficha(glb,anclas):
    M=geo.MED; red=lambda v:round(float(v),1)
    url=f"/models/{geo.CFG['slug']}"
    return dict(productId=os.environ.get('PRODUCTO',''),variantId=None,glbUrl=url+'.glb',posterUrl=None,sizeBytes=os.path.getsize(glb),status='borrador',accuracy='comprobado' if M['comprobadas'] else 'referencial',origin='blender',credit=None,
        mm=dict(frameWidth=red(geo.ANCHO),lensWidth=M['calibre'],lensHeight=red(geo.ALTO_MICA),bridge=M['puente'],temple=M['varilla']),assumed=geo.CFG['supuesto'],anchors=anclas,fit=dict(offset=[0,0,0],rotationDeg=[0,0,0],scale=1),spin=None)
if __name__=='__main__':
    out=os.path.join(os.environ.get('SALIDA','salida'),geo.CFG['slug']+'.glb'); a=main(os.path.abspath(out)); json.dump(ficha(out,a),open(out.replace('.glb','.json'),'w'),ensure_ascii=False,indent=1); print(out)
