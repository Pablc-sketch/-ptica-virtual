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
def piezas_glb():
    # marcos de metal, mixtos o de pasta con dibujo: la misma geometría del render, aligerada y con materiales que entiende la web
    import piezas as pz; m=lambda n,c,r,me=0,a=1.: _mat(n,c,r,me,a)
    slug=geo.CFG['slug']; sol=(.0,.22,.66); M=dict(met=m('metal',(.93,.70,.44) if slug=='optico-manhattan' else (.86,.86,.85),.16,1),sil=m('silicona',(.93,.95,.96),.12,0,.42),mic=m('lens',sol if slug=='sol-riva' else (.93,.97,1.),.03,0,.80 if slug=='sol-riva' else .07)); M['bis']=M['met']; M['pas']=m('frame',(.0035,.006,.045),.10)
    if slug=='sol-riva':   # mismo tinte del render: más claro arriba y canto oscuro. En la web el color se logra con cuánto tapa
        d=np.linspace(0,4,64)[None,:]; h=np.linspace(1,0,64)[:,None]; t=np.clip((h-.12)/.68,0,1); al=.66-.15*t*t*(3-2*t); al=al+(.93-al)*np.exp(-d*3); im=np.zeros((64,64,4)); im[...,:3]=lin2srgb(np.array([.0,.165,.56])); im[...,3]=al
        g=tempfile.mkdtemp()+'/tinte.png'; Image.fromarray((im*255).round().astype('uint8')).save(g); q=M['mic']; n,l=q.node_tree.nodes,q.node_tree.links; x=n.new('ShaderNodeTexImage'); x.image=bpy.data.images.load(g); x.extension='EXTEND'; o=[y for y in n if y.type=='BSDF_PRINCIPLED'][0]; l.new(x.outputs[0],o.inputs['Base Color']); l.new(x.outputs[1],o.inputs['Alpha'])
    if slug=='optico-perla':
        d=tempfile.mkdtemp(); a=pz.dibujo(d+'/frente.png'); b=pz.tira(d+'/varilla.png',a)
        for k,f,w in(('fre',a,1024),('var',b,1024)):
            im=Image.open(f).convert('RGB'); im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); T=np.asarray(im).astype(float)/255; al=1-.22*T.min(-1); im=Image.fromarray((np.dstack([T,al])*255).round().astype('uint8')); g=f.replace('.png','_web.png'); im.save(g)
            q=m('frame' if k=='fre' else 'frame_varilla',(1,1,1),.08); n,l=q.node_tree.nodes,q.node_tree.links; t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(g); t.extension='EXTEND' if k=='fre' else 'MIRROR'; o=[x for x in n if x.type=='BSDF_PRINCIPLED'][0]; l.new(t.outputs[0],o.inputs['Base Color']); l.new(t.outputs[1],o.inputs['Alpha']); q.surface_render_method='BLENDED'
            e=n.new('ShaderNodeTexImage'); L=np.where(T<=.04045,T/12.92,((T+.055)/1.055)**2.4); g2=f.replace('.png','_luz.jpg'); Image.fromarray((lin2srgb(L*.12)*255).round().astype('uint8')).save(g2,quality=88); e.image=bpy.data.images.load(g2); e.extension=t.extension; l.new(e.outputs[0],o.inputs['Emission Color']); o.inputs['Emission Strength'].default_value=1; M[k]=q
    ob=pz.ARMA[slug](M,.28); meta=dict(Aro=2600,Ceja=5200,Puente=1500,Plaqueta=700,Botón=260,Alambre=320,Varilla=3200,Casquillo=900,Talón=420,Bisagra=160,Tornillo=80,Mica=5200)
    for o in ob:
        base=o.name.split('.')[0]; n=sum(len(p.vertices)-2 for p in o.data.polygons); k=22000 if base=='Pasta frente' else meta.get(base,400); P0=np.array([v.co for v in o.data.vertices]); N0=np.array([v.normal for v in o.data.vertices]); us=[u.name for u in o.data.uv_layers]
        for u in us: o.data.uv_layers.remove(o.data.uv_layers[u])
        if n>k: q=o.modifiers.new('d','DECIMATE'); q.ratio=k/n; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
        P=np.array([v.co for v in o.data.vertices]); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons))
        if base in('Ceja','Pasta frente','Aro','Puente','Varilla'): o.data.normals_split_custom_set_from_vertices(N0[cKDTree(P0).query(P)[1]].tolist())
        if slug=='sol-riva' and base=='Mica':
            uv=o.data.uv_layers.new(name='UVMap'); C=P/scene.S; z=geo.L[:,1]; W=np.c_[np.clip(-geo.sdf(geo.L,np.c_[np.abs(C[:,0]),C[:,2]]),0,4)/4,(C[:,2]-z.min())/(z.max()-z.min())]
            for l in o.data.loops: uv.data[l.index].uv=W[l.vertex_index]
        if slug=='optico-perla' and base in('Pasta frente','Varilla'):
            uv=o.data.uv_layers.new(name='UVMap'); C=P/scene.S; W=np.c_[(C[:,0]+72)/144,(C[:,2]+24)/48] if base=='Pasta frente' else np.c_[C[:,1]/145,(C[:,2]-pz.HZ)/9+.5]
            for l in o.data.loops: uv.data[l.index].uv=W[l.vertex_index]
    nom=lambda o:o.name.split('.')[0]; lado=lambda o:np.mean([v.co.x for v in o.data.vertices])*1. if o.location.x==0 else o.location.x
    T=[o for o in ob if nom(o) in('Varilla','Casquillo','Bisagra','Bisagra base','Tornillo')]; mi=[o for o in ob if nom(o)=='Mica']; parts=[o for o in ob if o not in T and o not in mi]
    geo.ANCHO=2*max(abs(v.co.x)/scene.S for o in ob if nom(o) in('Aro','Ceja','Pasta frente','Talón','Casquillo') for v in o.data.vertices if o.location.x==0)
    return parts,T,{('L' if lado(o)>0 else 'R'):o for o in mi}
def _mat(n,c,r,me,a):
    m=principled(n,c,r,me); m.use_backface_culling=True
    if a<1: [x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0].inputs['Alpha'].default_value=a; m.surface_render_method='BLENDED'
    return m
def acetato_glb(h,ratio):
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
    return parts,T,L
def main(out,h=.2,ratio=.05):
    os.makedirs(os.path.dirname(out),exist_ok=True); reset(); parts,T,L=piezas_glb() if 'trazo' in geo.CFG else acetato_glb(h,ratio)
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
    return dict(productId=os.environ.get('PRODUCTO',''),variantId=os.environ.get('VARIANTE') or None,glbUrl=url+'.glb',posterUrl=None,sizeBytes=os.path.getsize(glb),status='borrador',accuracy='comprobado' if M['comprobadas'] else 'referencial',origin='blender',credit=None,
        mm=dict(frameWidth=red(geo.ANCHO),lensWidth=M['calibre'],lensHeight=red(geo.ALTO_MICA),bridge=M['puente'],temple=M['varilla']),assumed=geo.CFG['supuesto'],anchors=anclas,fit=dict(offset=[0,0,0],rotationDeg=[0,0,0],scale=1),spin=None)
if __name__=='__main__':
    out=os.path.join(os.environ.get('SALIDA','salida'),geo.CFG['slug']+'.glb'); a=main(os.path.abspath(out)); json.dump(ficha(out,a),open(out.replace('.glb','.json'),'w'),ensure_ascii=False,indent=1); print(out)
