# Materiales, luz de estudio y cámara. La misma luz está en src/lib/model3d/studio.ts para el visor web.
import bpy,numpy as np,math,sys,os
import forma as geo
from mathutils import Vector,Matrix
S=.1
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mkmesh(name,v,f,mat,smooth=True):
    m=bpy.data.meshes.new(name); m.from_pydata((v*S).tolist(),[],f.tolist()); m.validate(); m.update()
    if smooth: m.polygons.foreach_set('use_smooth',[True]*len(m.polygons))
    o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o); o.data.materials.append(mat); return o
def fixn(o):
    import bmesh; b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free()
def relax(v,f,it=3):
    # suaviza el escalonado de la malla sin encoger (Taubin)
    from scipy.sparse import coo_matrix
    e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; e=np.r_[e,e[:,::-1]]
    A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(v),)*2).tocsr(); A.data[:]=1; d=np.asarray(A.sum(1)).ravel()
    for i in range(it):
        for l in(.5,-.52): v=v+l*(A@v/d[:,None]-v)
    return v
def smoothn(N,f,it):
    from scipy.sparse import coo_matrix
    e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; e=np.r_[e,e[:,::-1]]; A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(N),)*2).tocsr(); A.data[:]=1
    for _ in range(it): N=N*2+A@N; N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    return N
def nodes(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); return m,n,m.node_tree.links
def principled(name,col,rough=.05,metal=0,trans=0,ior=1.49,coat=0,spec=None):
    m,n,l=nodes(name); b=n.new('ShaderNodeBsdfPrincipled'); o=n.new('ShaderNodeOutputMaterial'); l.new(b.outputs[0],o.inputs[0])
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=ior; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.03
    return m
def acetato():
    # acetato macizo: refracta y absorbe luz según su espesor; negro arriba, ámbar abajo, con vetas
    m,n,l=nodes('Acetato negro a ámbar')
    out=n.new('ShaderNodeOutputMaterial'); g=n.new('ShaderNodeBsdfPrincipled'); l.new(g.outputs[0],out.inputs[0])
    g.inputs['Base Color'].default_value=(1,1,1,1); g.inputs['Transmission Weight'].default_value=1; g.inputs['Roughness'].default_value=.025; g.inputs['IOR'].default_value=1.49
    tc=n.new('ShaderNodeTexCoord'); sep=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],sep.inputs[0])
    nz=n.new('ShaderNodeTexNoise'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.55,1.2,2.2); l.new(tc.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],nz.inputs[0]); nz.inputs['Scale'].default_value=1.4; nz.inputs['Detail'].default_value=3
    ad=n.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; l.new(nz.outputs[0],ad.inputs[0]); ad.inputs[1].default_value=.55; l.new(sep.outputs['Z'],ad.inputs[2])
    mr=n.new('ShaderNodeMapRange'); l.new(ad.outputs[0],mr.inputs[0]); mr.inputs[1].default_value=geo.CFG['color']['desde']*S+.27; mr.inputs[2].default_value=geo.CFG['color']['hasta']*S+.27; mr.inputs[3].default_value=0; mr.inputs[4].default_value=1
    cr=n.new('ShaderNodeValToRGB'); l.new(mr.outputs[0],cr.inputs[0]); e=cr.color_ramp.elements
    # sigma/60 por canal
    P=geo.CFG['color']['paradas']; e[0].position=P[0][0]; e[0].color=(*P[0][1],1); e[1].position=P[-1][0]; e[1].color=(*P[-1][1],1)
    for p,c in P[1:-1]: q=e.new(p); q.color=(*c,1)
    # vetas: zonas más claras y más oscuras
    n2=n.new('ShaderNodeTexNoise'); mp2=n.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value=(.5,2,1.6); mp2.inputs['Rotation'].default_value=(0,.5,0); l.new(tc.outputs['Object'],mp2.inputs[0]); l.new(mp2.outputs[0],n2.inputs[0]); n2.inputs['Scale'].default_value=2.2; n2.inputs['Distortion'].default_value=1.2
    m2=n.new('ShaderNodeMapRange'); l.new(n2.outputs[0],m2.inputs[0]); m2.inputs[1].default_value=.35; m2.inputs[2].default_value=.68; m2.inputs[3].default_value=.45; m2.inputs[4].default_value=1.9
    inv=n.new('ShaderNodeInvert'); l.new(cr.outputs[0],inv.inputs[1])
    va=n.new('ShaderNodeVolumeAbsorption'); l.new(inv.outputs[0],va.inputs[0])
    de=n.new('ShaderNodeMath'); de.operation='MULTIPLY'; de.inputs[1].default_value=60; l.new(m2.outputs[0],de.inputs[0]); l.new(de.outputs[0],va.inputs[1]); l.new(va.outputs[0],out.inputs[1])
    return m
def dibujo(ruta,w=1400,h=480):
    """dibujo del acetato tomado de la foto: se rellena hacia afuera para que cubra los cantos. Marco de 144 x 48 mm."""
    import cv2
    im=cv2.imread(str(geo.FOTO),-1); a=im[...,3]; X=(np.arange(w)+.5)/w*144-72; Z=24-(np.arange(h)+.5)/h*48
    mx=np.tile((X/geo.K+geo.AX).astype('f4'),(h,1)); my=np.tile((geo.YC-Z/geo.K).astype('f4')[:,None],(1,w)); c=cv2.remap(im[...,:3],mx,my,cv2.INTER_AREA,borderValue=(255,255,255)); m=cv2.remap(a,mx,my,cv2.INTER_LINEAR,borderValue=0)
    m=cv2.erode((m>200).astype('uint8'),np.ones((5,5),'uint8')); c=cv2.inpaint(cv2.medianBlur(c,3),1-m,4,cv2.INPAINT_TELEA) if m.mean()<1 else c
    cv2.imwrite(str(ruta),c); return ruta
MAXA=16.
def acetato_foto():
    m,n,l=nodes('Acetato con dibujo'); out=n.new('ShaderNodeOutputMaterial'); g=n.new('ShaderNodeBsdfPrincipled'); l.new(g.outputs[0],out.inputs[0])
    g.inputs['Transmission Weight'].default_value=1; g.inputs['Roughness'].default_value=.025; g.inputs['IOR'].default_value=1.49; g.inputs['Base Color'].default_value=(1,1,1,1)
    tc=n.new('ShaderNodeTexCoord'); sep=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],sep.inputs[0]); cx=n.new('ShaderNodeCombineXYZ')
    for i,(o,k) in enumerate(((sep.outputs['X'],14.4),(sep.outputs['Z'],4.8))):
        q=n.new('ShaderNodeMath'); q.operation='MULTIPLY_ADD'; l.new(o,q.inputs[0]); q.inputs[1].default_value=1/k; q.inputs[2].default_value=.5; l.new(q.outputs[0],cx.inputs[i])
    # la foto dice cuánto color deja pasar el acetato; se pasa a absorción por centímetro según su espesor
    import cv2; f=dibujo('/tmp/dibujo.png'); q=cv2.imread(f).astype(float)/255; q=np.where(q<=.04045,q/12.92,((q+.055)/1.055)**2.4); A=np.clip(-np.log(np.maximum(q,.004))/(geo.GR*S*.85)/MAXA,0,1); cv2.imwrite(f,((1-A)*255).round().astype('uint8'))
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f); t.image.colorspace_settings.name='Non-Color'; t.extension='EXTEND'; l.new(cx.outputs[0],t.inputs[0])
    v=n.new('ShaderNodeVolumeAbsorption'); l.new(t.outputs[0],v.inputs[0]); v.inputs[1].default_value=MAXA; l.new(v.outputs[0],out.inputs[1]); return m
def cristal():
    m=principled('Cristal',(1,1,1),.02,0,1); n=m.node_tree.nodes; l=m.node_tree.links
    v=n.new('ShaderNodeVolumeAbsorption'); v.inputs[0].default_value=(.80,.81,.84,1); v.inputs[1].default_value=1.6
    l.new(v.outputs[0],[x for x in n if x.type=='OUTPUT_MATERIAL'][0].inputs[1]); return m
def mica():   # solo refleja la cara que mira al rayo: evita anillos entre las dos caras
    # mica orgánica con antirreflejo: casi invisible de frente, brillo suave en ángulo
    m,n,l=nodes('Mica'); o=n.new('ShaderNodeOutputMaterial'); t=n.new('ShaderNodeBsdfTransparent'); g=n.new('ShaderNodeBsdfGlossy'); x=n.new('ShaderNodeMixShader'); f=n.new('ShaderNodeFresnel'); f.inputs[0].default_value=1.33
    t.inputs[0].default_value=(.985,.992,.99,1); g.inputs[0].default_value=(.82,.9,1,1); g.inputs[1].default_value=0
    fm=n.new('ShaderNodeMath'); fm.operation='MULTIPLY'; fm.inputs[1].default_value=.35; l.new(f.outputs[0],fm.inputs[0])
    ge=n.new('ShaderNodeNewGeometry'); cf=n.new('ShaderNodeMath'); cf.operation='SUBTRACT'; cf.inputs[0].default_value=1; l.new(ge.outputs['Backfacing'],cf.inputs[1]); fb=n.new('ShaderNodeMath'); fb.name='cara'; fb.operation='MULTIPLY'; l.new(fm.outputs[0],fb.inputs[0]); l.new(cf.outputs[0],fb.inputs[1]); l.new(fb.outputs[0],x.inputs[0]); l.new(t.outputs[0],x.inputs[1]); l.new(g.outputs[0],x.inputs[2]); l.new(x.outputs[0],o.inputs[0]); return m
def build(h=.25):
    geo_run=geo.front(h); x,z,t,col,cry=geo_run; root=bpy.data.objects.new(geo.CFG['nombre'],None); bpy.context.collection.objects.link(root)
    ob=[]
    M=dict(ace=acetato_foto() if geo.CFG['color']['tipo']=='foto' else acetato(),cri=cristal(),mic=mica(),oro=principled('Metal dorado',(.80,.56,.31),.22,1),neg=principled('Acetato negro',(.004,.004,.005),.06,0,0,1.49,.6),laca=principled('Laca negra',(.006,.005,.005),.12,0,0,1.5,.5),tor=principled('Acero',(.75,.7,.62),.25,1))
    for n,F,m in(('Frente color',col,'ace'),('Frente cristal',cry,'cri')):
        if F is None: continue
        v,f=geo.mc(F,x,z,t); N=geo.normals(F,x,z,t,v); v=relax(v,f,4); N=smoothn(N,f,5); b=geo.bend(v)
        p,q,r=b[f[:,0]],b[f[:,1]],b[f[:,2]]
        if (np.cross(q-p,r-p)*N[f[:,0]]).sum()<0: f=f[:,::-1]
        o=mkmesh(n,b,f,M[m]); o.data.normals_split_custom_set_from_vertices(N.tolist()); ob.append(o)
    v,f=geo.lensmesh()
    for sg in(1,-1): o=mkmesh('Mica',geo.bend(v*[sg,1,1]),f,M['mic']); fixn(o); ob.append(o)
    ob+=temples(M)
    for o in ob: o.parent=root
    root.rotation_euler[0]=math.radians(-0)
    return root,M
def box(name,c,s,r,mat,rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.name=name; o.scale=[a*S for a in s]; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('b','BEVEL'); b.width=r*S; b.segments=5; o.location=[a*S for a in c]
    if rot: o.rotation_euler=rot
    o.data.materials.append(mat); 
    for p in o.data.polygons: p.use_smooth=True
    bpy.ops.object.modifier_apply(modifier='b'); return o
def cyl(name,c,r,h,mat,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r*S,depth=h*S,vertices=48,location=[a*S for a in c],rotation=rot); o=bpy.context.object; o.name=name
    b=o.modifiers.new('b','BEVEL'); b.width=.12*S; b.segments=3; bpy.ops.object.modifier_apply(modifier='b'); o.data.materials.append(mat); 
    for p in o.data.polygons: p.use_smooth=True
    return o
HZ=geo.VA['altura']                       # altura de la bisagra (de la foto)
LARGO=geo.MED['varilla']
def tpath(u):
    # recorrido de la varilla en función de la distancia u (mm) desde la bisagra: recta y luego curva a la oreja
    u=np.asarray(u,float); th=np.radians(41)*geo.sstep(LARGO-56,LARGO-26,u)+np.radians(2)
    du=np.gradient(u); y=np.cumsum(np.cos(th)*du); z=-np.cumsum(np.sin(th)*du); 
    x=-1.0*(u/140)-3.6*geo.sstep(40,140,u)
    return np.c_[x,y-y[0],z-z[0]]
def temples(M):
    ob=[]; edge=geo.bend(np.array([[float(geo.O[np.abs(geo.O[:,1]-HZ)<1.5][:,0].max())-1.3,HZ,0.]]))[0]; y0=edge[1]+3.4; X0=edge[0]+1.2
    for sg in(1,-1):
        full=np.linspace(0,LARGO+2,293); P=tpath(full)
        def part(a,b,wf,hf,pf,mat,name,off=0.,n=90,ends=.6):
            u=np.linspace(a,b,n); u=np.r_[a+ends*(1-np.cos(np.linspace(0,np.pi/2,7)[:-1])),np.linspace(a+ends,b-ends,n),b-ends+ends*np.sin(np.linspace(0,np.pi/2,7)[1:])]
            c=np.c_[[np.interp(u,full,P[:,i]) for i in range(3)]].T
            k=np.minimum(np.sqrt(np.clip(1-((a+ends-u)/ends).clip(0)**2,0,1)),np.sqrt(np.clip(1-((u-b+ends)/ends).clip(0)**2,0,1)))
            mul=ends>2; w=wf(u)*k if mul else wf(u)-2*ends*(1-k); h=hf(u)*k if mul else hf(u)-2*ends*(1-k)
            c=c+[X0+off,y0,HZ]; v,f=geo.sweep(c,np.maximum(w,.02),np.maximum(h,.02),pf(u)); v=v*[sg,1,1]
            o=mkmesh(name,v,f,M[mat]); fixn(o); ob.append(o); return o
        st=geo.sstep
        hA=lambda u:4.7+.7*st(0,14,u)-.6*st(18,40,u)
        # alma metálica dorada, con la cara exterior lacada en negro en el primer tramo
        if geo.VA['metal']: part(*geo.VA['metal'],lambda u:2.0+0*u,hA,lambda u:5+0*u,'oro','Varilla metal',ends=.35)
        if geo.VA['laca']: part(*geo.VA['laca'],lambda u:1.0+0*u,lambda u:hA(u)-.9,lambda u:5+0*u,'laca','Varilla laca',off=.85,ends=.4)
        # punta de acetato
        part(geo.VA['punta'],LARGO,lambda u:3.0+.5*st(100,135,u),lambda u:5.0-.9*st(45,85,u)+2.1*st(98,132,u),lambda u:2.7+0*u,'neg','Punta acetato',ends=3.4,n=160)
        # bisagra: talón dorado, cilindros y tornillo
        c=lambda dx,dy,dz=0:(sg*(X0+dx),y0+dy,HZ+dz)
        ob.append(box('Talón',c(-.45,-1.7),(2.3,3.6,4.9),.5,M['oro']))
        for dz,hh in((1.55,1.35),(0,1.45),(-1.55,1.35)): ob.append(cyl('Bisagra',c(-1.9,.35,dz),1.15,hh,M['oro']))
        ob.append(cyl('Tornillo',c(-1.9,.35,2.35),.75,.35,M['tor'])) 
    return ob
SOFT=[(-8,37,95,6,15,2.5),(66,10,13,64,3.6,12),(-72,14,9,74,9,5),(20,66,60,9,7,4),(180,20,120,70,1.0,25)]  # az, el, ancho, alto, fuerza, borde
def hdri(w=1024,h=512):
    """estudio de fotografía como mapa de luz: az 0 = hacia la cámara, + = derecha"""
    az=(np.arange(w)+.5)/w*360-180; el=(np.arange(h)+.5)/h*180-90; A,E=np.meshgrid(az,el); I=np.where(E<-8,.10,.035)*np.ones_like(A)
    lz=geo.CFG.get('luz')
    if lz and 'fondo' in lz: I=np.interp(E,[-90,-30,-5,8,45,90],np.array(lz['fondo'])).reshape(A.shape)   # metal: entorno con degradado, si no se ve gris y plano
    for a,e,W,H,k,b in [(*q[:4],q[4]*m,q[5]) for q,m in zip(SOFT,(lz or {}).get('soft',[1]*5))]+[tuple(q) for q in (lz or {}).get('cajas',[])]:
        da=np.abs((A-a+180)%360-180)*np.maximum(np.cos(np.radians(E)),.2) if e<70 else 0*A; de=np.abs(E-e)
        g=lambda d,hw:1/(1+np.exp(np.clip((d-hw)/(b/4),-30,30))); I=I+k*g(da,W/2)*g(de,H/2)
    return I
def studio():
    I=hdri(); h,w=I.shape; im=bpy.data.images.new('estudio',w,h,float_buffer=True); im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(np.dstack([I,I,I*1.0,np.ones_like(I)]).astype('f4').ravel()); im.pack()
    wd=bpy.data.worlds.new('w'); bpy.context.scene.world=wd; wd.use_nodes=True; n=wd.node_tree.nodes; l=wd.node_tree.links; n.clear()
    o=n.new('ShaderNodeOutputWorld'); bg=n.new('ShaderNodeBackground'); l.new(bg.outputs[0],o.inputs[0]); tc=n.new('ShaderNodeTexCoord'); sx=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'],sx.inputs[0])
    def ma(op,*p):
        k=n.new('ShaderNodeMath'); k.operation=op
        for q,v in enumerate(p):
            if isinstance(v,(int,float)): k.inputs[q].default_value=v
            else: l.new(v,k.inputs[q])
        return k.outputs[0]
    X,Y,Z=sx.outputs; u=ma('ADD',ma('DIVIDE',ma('ARCTAN2',X,ma('MULTIPLY',Y,-1.)),2*math.pi),.5); v=ma('ADD',ma('DIVIDE',ma('ARCSINE',Z),math.pi),.5)
    cx=n.new('ShaderNodeCombineXYZ'); l.new(u,cx.inputs[0]); l.new(v,cx.inputs[1]); t=n.new('ShaderNodeTexImage'); t.image=im; t.extension='EXTEND'; l.new(cx.outputs[0],t.inputs[0])
    lp=n.new('ShaderNodeLightPath'); mr=n.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; l.new(Y,mr.inputs[0]); mr.inputs[1].default_value=.30; mr.inputs[2].default_value=.80; mr.inputs[3].default_value=.10; mr.inputs[4].default_value=1.
    def mix(f,a,b): 
        k=n.new('ShaderNodeMix'); k.data_type='RGBA'; l.new(f,k.inputs[0])
        for q,v in((6,a),(7,b)):
            if isinstance(v,tuple): k.inputs[q].default_value=v
            else: l.new(v,k.inputs[q])
        return k.outputs[2]
    g=geo.CFG.get('campo',.345); campo=mix(mr.outputs[0],(g,g,g,1),(1,1,1,1))        # campo claro: el cristal toma bordes grises
    c=mix(lp.outputs['Is Transmission Ray'],t.outputs[0],campo); c=mix(lp.outputs['Is Camera Ray'],c,(1,1,1,1)); l.new(c,bg.inputs[0])
def pose(root,az,el,tilt=0):
    root.rotation_mode='QUATERNION'; from mathutils import Quaternion as Q
    root.rotation_quaternion=Q((1,0,0),math.radians(el))@Q((0,0,1),math.radians(-az))@Q((1,0,0),math.radians(-tilt))
def cam(width,right=0,up=0,D=48):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); c.lens=36*D/width; o.location=(right,-D,up); o.rotation_euler=(math.pi/2,0,0); bpy.context.scene.camera=o; return o
VIEWS={'bajo':(-28,15,19.8,-3.0,.4),'foto':(-33,20,16.0,-1.9,-.1),'frente':(0,3,16.2,0,.1),'tresc':(-33,20,20.6,-3.7,.6),'lado':(-90,3,18.5,-6.9,-.1),'atras':(150,20,19,4.2,-.4)}
def render(path,w,h,sp,alpha=False):
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=sp; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.use_adaptive_sampling=True; c.adaptive_threshold=.015
    c.max_bounces=24; c.transmission_bounces=20; c.transparent_max_bounces=24; c.glossy_bounces=6; c.volume_bounces=0; c.caustics_refractive=True; c.blur_glossy=.6; c.sample_clamp_indirect=8
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.view_settings.view_transform='Standard'; s.render.film_transparent=alpha
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.filepath=os.path.abspath(path); bpy.ops.render.render(write_still=True)
