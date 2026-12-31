# Marcos de metal, mixtos y de pasta con dibujo: aro, ceja, puente, plaquetas y varillas. Se elige con "tipo" en marcos/<slug>.json.
import math,numpy as np,bpy,cv2
import forma as geo,estudio as es
from estudio import S,mkmesh,fixn,relax,smoothn,principled,mica,nodes,box,cyl
st=geo.sstep; T=geo.CFG['trazo']; TIPO=geo.CFG['tipo']; HZ=geo.VA['altura']; LARGO=geo.MED['varilla']
CL=geo.L.mean(0); BASE=geo.FR.get('base',1e9)
def pmm(p): p=np.array(p,float); return np.c_[(p[:,0]-geo.AX)*geo.K,(geo.YC-p[:,1])*geo.K]
def pos(v):
    # curva del frente + curva propia de cada mica (así el aro y la mica reflejan como un lente de verdad)
    v=np.asarray(v,float); r=np.minimum(np.hypot(np.abs(v[:,0])-CL[0],v[:,1]-CL[1]),30); w=v.copy(); w[:,2]=v[:,2]-r**2/(2*BASE); return geo.bend(w)
def malla(n,v,f,m,uv=None):
    o=mkmesh(n,v,f,m); fixn(o)
    if uv is not None:
        l=o.data.uv_layers.new(name='UVMap'); q=np.zeros(len(o.data.loops),int); o.data.loops.foreach_get('vertex_index',q); l.data.foreach_set('uv',uv[q].astype('f4').ravel())
    return o
def tubo(n,P,ra,rb,arriba,mat,pw=2.,cierra=False,lados=40,tapa=None):
    """barrido de una sección superelíptica: ra a lo ancho, rb hacia 'arriba' (radios en mm; número o arreglo). tapa = redondeo de los extremos en mm"""
    P=np.asarray(P,float); N=len(P); ra,rb,pw=(np.broadcast_to(np.asarray(q,float),(N,)).copy() for q in(ra,rb,pw))
    D=(np.roll(P,-1,0)-np.roll(P,1,0)) if cierra else np.gradient(P,axis=0); D/=np.linalg.norm(D,axis=1)[:,None]
    if tapa and not cierra:
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; e=np.minimum(s,s[-1]-s); k=np.sqrt(np.clip(1-((tapa-e)/tapa).clip(0)**2,0,1)); ra=np.maximum(ra-tapa*(1-k),.02); rb=np.maximum(rb-tapa*(1-k),.02)
    U=np.broadcast_to(np.asarray(arriba,float),(N,3)); A=np.cross(D,U); A/=np.linalg.norm(A,axis=1)[:,None]; U=np.cross(A,D)
    a=np.linspace(0,2*np.pi,lados,endpoint=False); c,s_=np.cos(a),np.sin(a); e=(2/pw)[:,None]
    V=P[:,None]+(np.sign(c)*abs(c)**e*ra[:,None])[...,None]*A[:,None]+(np.sign(s_)*abs(s_)**e*rb[:,None])[...,None]*U[:,None]; V=V.reshape(-1,3); F=[]
    i=np.arange(N if cierra else N-1)[:,None]; j=np.arange(lados)[None]; k=(j+1)%lados; m=(i+1)%N
    q=np.stack(np.broadcast_arrays(i*lados+j,i*lados+k,m*lados+k,m*lados+j),-1).reshape(-1,4); F=np.r_[q[:,[0,1,2]],q[:,[0,2,3]]]
    uv=np.c_[np.repeat(np.arange(N)/(N-1),lados),np.tile(.5+.5*s_,N)]
    if not cierra:
        z=len(V); V=np.r_[V,P[:1],P[-1:]]; uv=np.r_[uv,[[0,.5],[1,.5]]]; j=j[0]; k=k[0]; F=np.r_[F,np.c_[0*j+z,k,j],np.c_[0*j+z+1,(N-1)*lados+j,(N-1)*lados+k]]
    return malla(n,V,F,mat,uv)
def curva(p,n=80):
    from scipy.interpolate import splprep,splev
    p=np.array(p,float); k,_=splprep(p.T,s=0,k=min(3,len(p)-1)); u=np.linspace(0,1,n*8); q=np.array(splev(u,k)).T; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; return np.c_[[np.interp(np.linspace(0,d[-1],n),d,q[:,i]) for i in range(3)]].T
def aro(M,ancho,fondo,tc):
    p=geo.L[np.linspace(0,len(geo.L),420,endpoint=False).astype(int)]; d=np.roll(p,-1,0)-np.roll(p,1,0); n=np.c_[d[:,1],-d[:,0]]; n/=np.hypot(*n.T)[:,None]
    if ((p-CL)*n).sum()<0: n=-n
    c=p+n*(ancho/2-.12); ob=[]
    for sg in(1,-1):
        P=pos(np.c_[c,np.full(len(c),tc)]); P[:,0]*=sg; R=pos(np.c_[c+n*.5,np.full(len(c),tc)]); R[:,0]*=sg; ob.append(tubo('Aro',P,fondo/2,ancho/2,R-P,M['met'],pw=2.15,cierra=True,lados=32))
    return ob
def micas(M,tc,esp=1.6):
    v,f=geo.lensmesh(nr=24,nc=300); v=v.copy(); v[:,2]=np.where(v[:,2]>1.7,tc+esp/2,tc-esp/2); ob=[]
    z=geo.L[:,1]; uv=np.c_[np.maximum(-geo.sdf(geo.L,v[:,:2]),0),(v[:,1]-z.min())/(z.max()-z.min())]   # distancia al borde en mm y altura: los usa el tinte
    for sg in(1,-1): ob.append(malla('Mica',pos(v)*[sg,1,1],f,M['mic'],uv))
    return ob
def ceja(M,h):
    """barra de pasta sobre el aro (tipo media luna): se dibuja con los puntos de la foto y se abomba"""
    from scipy.interpolate import splprep,splev
    q=np.array(T['ceja']+T['corte']+T['cejafin'],float); u=np.r_[0,np.cumsum(np.hypot(*np.diff(np.r_[q,q[:1]],axis=0).T))]
    from scipy.interpolate import PchipInterpolator,Akima1DInterpolator
    k=np.r_[q[-4:-1],q,q[:4]]; k=np.r_[q[-3:],q,q[:4]]; uu=np.r_[u[-4:-1]-u[-1],u[:-1],u[-1]+u[:4]]; f=Akima1DInterpolator(uu,k); p=geo.closed(pmm(f(np.linspace(0,u[-1],3000,endpoint=False))),9,2400); x=np.arange(4,76,h); z=np.arange(p[:,1].min()-1.5,p[:,1].max()+1.5,h); t=np.arange(-2.5,5.5,h); X,Z=np.meshgrid(x,z,indexing='ij'); Q=np.c_[X.ravel(),Z.ravel()]
    so=geo.sdf(p,Q).reshape(X.shape); sl=geo.sdf(geo.L,Q).reshape(X.shape); off=-.05+.95*st(CL[0]+6,CL[0]+17,X); s=np.maximum(so,off-sl); d=-s
    e=geo.FR['espesor']; top=e-1.0*(1-np.sqrt(np.clip(1-(1-np.clip(d/2.6,0,1))**2,0,1)))-.4*st(2.6,8,d); F=geo.slab(s[...,None],t[None,None],-.7,top[...,None],.6)
    v,f=geo.mc(F,x,z,t); v=relax(v,f,6); N=geo.normals(F,x,z,t,v); N=smoothn(N,f,6); b=pos(v); a,q,r=b[f[:,0]],b[f[:,1]],b[f[:,2]]
    if (np.cross(q-a,r-a)*N[f[:,0]]).sum()<0: f=f[:,::-1]
    ob=[]
    for sg in(1,-1): o=mkmesh('Ceja',b*[sg,1,1],f if sg>0 else f[:,::-1],M['pas']); o.data.normals_split_custom_set_from_vertices((N*[sg,1,1]).tolist()); ob.append(o)
    return ob
def plaquetas(M,cx,cz,giro=20,abre=38,atras=5.2,toma=None):
    """almohadillas de silicona con su soporte de alambre"""
    ob=[]; n,m=48,24; a=np.linspace(0,2*np.pi,n,endpoint=False); b=np.linspace(-np.pi/2,np.pi/2,m); A,B=np.meshgrid(a,b); k=lambda c,e:np.sign(c)*np.abs(c)**e
    V=np.stack([k(np.cos(B),.45)*np.cos(A)*3.4*(1+.12*np.sin(A)),k(np.cos(B),.45)*np.sin(A)*6.6,k(np.sin(B),.8)*1.0+.05*(np.cos(B)*np.sin(A)*6.6)**2*.25],-1).reshape(-1,3)
    F=[]
    for i in range(m-1):
        for j in range(n): q=(j+1)%n; F+=[[i*n+j,i*n+q,(i+1)*n+q],[i*n+j,(i+1)*n+q,(i+1)*n+j]]
    F=np.array(F); g,o_=np.radians(giro),np.radians(abre); y0=pos([[cx,cz,0]])[0,1]+atras
    # ejes locales: u ancho, v alto, w normal (mira hacia la nariz y atrás)
    v_=np.array([math.sin(g)*1.,.18,-math.cos(g)*1.]); v_=-v_/np.linalg.norm(v_); w=np.array([-math.cos(o_),math.sin(o_),0]); w-=v_*(w@v_); w/=np.linalg.norm(w); u=np.cross(v_,w); C=np.array([cx,y0,cz])
    for sg in(1,-1):
        ob.append(malla('Plaqueta',(C+V[:,:1]*u+V[:,1:2]*v_+V[:,2:]*w)*[sg,1,1],F,M['sil']))
        q=C-w*1.3; ob.append(tubo('Botón',np.array([q-w*.9+0*u,q+w*.6])[[0,1]]@np.eye(3)*[sg,1,1] if False else np.linspace(q-w*1.1,q+w*.8,14)*[sg,1,1],1.15,1.5,v_*[sg,1,1],M['met'],pw=2.8,tapa=.3,lados=28))
        t=toma; j=geo.L[np.argmin(np.hypot(*(geo.L-t).T))]; r=pos([[j[0]-.4,j[1],.6]])[0]
        P=curva([r,r+[.6,1.3,.7],r+[1.9,2.4,.5],(r+q)/2+[1.7,1.3,.1],q-w*1.0],60); ob.append(tubo('Alambre',P*[sg,1,1],.5,.5,[0,0,1],M['met'],tapa=.2,lados=20))
    return ob
def varilla(sg,X0,y0,z0,ra,rb,pw,mat,a=0.,b=None,tapa=1.,n=170,cae=0.,nombre='Varilla'):
    b=LARGO if b is None else b; full=np.linspace(0,LARGO+2,293); P=es.tpath(full); u=np.linspace(a,b,n); u=np.r_[a+tapa*(1-np.cos(np.linspace(0,np.pi/2,9)[:-1])),np.linspace(a+tapa,b-tapa,n),b-tapa+tapa*np.sin(np.linspace(0,np.pi/2,9)[1:])]
    c=np.c_[[np.interp(u,full,P[:,i]) for i in range(3)]].T+[X0,y0,z0]; c[:,2]+=cae*u; f=lambda q:q(u) if callable(q) else q
    return tubo(nombre,c*[sg,1,1],f(ra),f(rb),[0,0,1],mat,pw=f(pw),tapa=tapa,lados=56)
def liso(n,col,rough=.05): return principled(n,col,rough,0,0,1.5,.7)
CROMO=[(-90,1.05),(-31,.98),(-26,.62),(-21,.03),(-9,.02),(-5,.36),(9,.60),(12,1.4),(38,1.3),(42,.2),(62,.14),(68,.9),(90,1.1)]   # elevación, luz: banda oscura bajo el horizonte y cielo claro, como en la foto de estudio
def metal(nombre,col,rough=.1,real=.3):
    """metal pulido. El estudio de la pasta es oscuro y lo dejaría gris, así que lleva su propio reflejo de estudio y un {real} del real"""
    m=principled(nombre,col,rough,1); n,l=m.node_tree.nodes,m.node_tree.links; b=[q for q in n if q.type=='BSDF_PRINCIPLED'][0]; o=[q for q in n if q.type=='OUTPUT_MATERIAL'][0]
    im=bpy.data.images.get('cromo')
    if not im:
        w,h=1024,512; az=(np.arange(w)+.5)/w*360-180; el=(np.arange(h)+.5)/h*180-90; A,E=np.meshgrid(az,el); I=np.interp(E,*zip(*CROMO))*(.80+.20*np.cos(np.radians(A)))
        for a,k,W in((-62,.55,16),(38,.35,10),(115,.5,22)): I=I+k*np.exp(-(((A-a+180)%360-180)/W)**4)*(np.abs(E)<55)*(.3+.7*(E>-10))
        im=bpy.data.images.new('cromo',w,h,float_buffer=True); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(np.dstack([I,I,I,np.ones_like(I)]).astype('f4').ravel()); im.pack()
    def ma(op,*p):
        k=n.new('ShaderNodeMath'); k.operation=op
        for q,v in enumerate(p):
            if isinstance(v,(int,float)): k.inputs[q].default_value=v
            else: l.new(v,k.inputs[q])
        return k.outputs[0]
    tc=n.new('ShaderNodeTexCoord'); sx=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Reflection'],sx.inputs[0]); X,Y,Z=sx.outputs; cx=n.new('ShaderNodeCombineXYZ')
    l.new(ma('ADD',ma('DIVIDE',ma('ARCTAN2',X,ma('MULTIPLY',Y,-1.)),2*math.pi),.5),cx.inputs[0]); l.new(ma('ADD',ma('DIVIDE',ma('ARCSINE',Z),math.pi),.5),cx.inputs[1])
    t=n.new('ShaderNodeTexImage'); t.image=im; t.extension='EXTEND'; l.new(cx.outputs[0],t.inputs[0]); e=n.new('ShaderNodeEmission'); mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; l.new(t.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*col,1); l.new(mx.outputs[2],e.inputs[0])
    x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=1-real; l.new(b.outputs[0],x.inputs[1]); l.new(e.outputs[0],x.inputs[2]); l.new(x.outputs[0],o.inputs[0]); return m
def silicona():
    m=principled('Silicona',(1,1,1),.08,0,1,1.40); return m
def mica_color(arriba,abajo,velo=.12,borde=.5):
    """cristal de color medido en la foto: más claro arriba, canto oscuro y ventanas suaves reflejadas. Colores lineales"""
    m=mica(); n,l=m.node_tree.nodes,m.node_tree.links; de=lambda t:[q for q in n if q.type==t][0]
    def op(k,a,b=0,c=0,cl=False):
        q=n.new('ShaderNodeMath'); q.operation=k; q.use_clamp=cl
        for i,x in enumerate((a,b,c)):
            if isinstance(x,(int,float)): q.inputs[i].default_value=x
            else: l.new(x,q.inputs[i])
        return q.outputs[0]
    [q for q in n if q.type=='MATH' and not q.inputs[1].is_linked][0].inputs[1].default_value=1.; de('BSDF_GLOSSY').inputs[0].default_value=(1,1,1,1); de('FRESNEL').inputs[0].default_value=1.5
    tc=n.new('ShaderNodeTexCoord'); uv=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['UV'],uv.inputs[0]); mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; r=n.new('ShaderNodeMapRange'); r.interpolation_type='SMOOTHSTEP'; r.inputs[1].default_value=.12; r.inputs[2].default_value=.8; l.new(uv.outputs[1],r.inputs[0]); l.new(r.outputs[0],mx.inputs[0])
    # la luz cruza dos caras: cada una tiñe la raíz del color
    mx.inputs[6].default_value=(*[c**.5 for c in abajo],1); mx.inputs[7].default_value=(*[c**.5 for c in arriba],1); k=op('SUBTRACT',1,op('MULTIPLY',borde,op('EXPONENT',op('MULTIPLY',uv.outputs[0],-4)))); vm=n.new('ShaderNodeVectorMath'); vm.operation='SCALE'; l.new(mx.outputs[2],vm.inputs[0]); l.new(k,vm.inputs[3]); l.new(vm.outputs[0],de('BSDF_TRANSPARENT').inputs[0])
    # ventanas reflejadas cada 45 grados alrededor de la cámara: al girar, siempre entra o sale alguna
    R=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Reflection'],R.inputs[0]); az=op('ARCTAN2',R.outputs[0],op('MULTIPLY',R.outputs[1],-1)); f=op('POWER',op('MULTIPLY_ADD',op('COSINE',op('MULTIPLY',az,8)),-.5,.5),1.1)
    lob=lambda c,w:op('EXPONENT',op('MULTIPLY',op('POWER',op('ABSOLUTE',op('DIVIDE',op('SUBTRACT',R.outputs[2],c),w)),2),-1)); g=op('ADD',op('MULTIPLY',lob(.24,.26),1.7),op('MULTIPLY',lob(-.55,.3),1.3))
    e=n.new('ShaderNodeEmission'); e.inputs[0].default_value=(.86,.94,1,1); l.new(op('MULTIPLY',op('MULTIPLY',f,g),op('MULTIPLY',velo,op('SUBTRACT',1,de('NEW_GEOMETRY').outputs['Backfacing']))),e.inputs[1])
    ad=n.new('ShaderNodeAddShader'); o=de('OUTPUT_MATERIAL'); x=o.inputs[0].links[0].from_socket; l.new(x,ad.inputs[0]); l.new(e.outputs[0],ad.inputs[1]); l.new(ad.outputs[0],o.inputs[0]); return m
def dibujo(ruta,w=1400,h=480):
    """dibujo de la pasta tomado de otra foto del mismo marco: 'pares' une puntos del contorno con puntos de esa foto"""
    from scipy.interpolate import RBFInterpolator
    im=cv2.imread(str(geo.RAIZ/geo.CFG['color']['foto'])); X=(np.arange(w)+.5)/w*144-72; Z=24-(np.arange(h)+.5)/h*48; XX,ZZ=np.meshgrid(X,Z); q=np.array(geo.CFG['color'].get('pares') or [],float)
    if len(q): R=RBFInterpolator(pmm(q[:,:2]),q[:,2:],smoothing=1.,kernel='thin_plate_spline'); s=8; g=R(np.c_[XX[::s,::s].ravel(),ZZ[::s,::s].ravel()]).reshape(XX[::s,::s].shape+(2,)).astype('f4'); mp=cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC)
    else: mp=np.dstack([XX/geo.K+geo.AX,geo.YC-ZZ/geo.K]).astype('f4')
    c=cv2.remap(im,mp[...,0],mp[...,1],cv2.INTER_AREA,borderValue=(255,255,255)); P=np.c_[XX.ravel(),ZZ.ravel()]; d=np.maximum(geo.sdf(geo.O,P),-np.minimum(geo.sdf(geo.L,P),geo.sdf(geo.Lm,P))).reshape(h,w)
    c=cv2.inpaint(cv2.medianBlur(c,3),(d>-.75).astype('uint8'),4,cv2.INPAINT_TELEA); cv2.imwrite(ruta,c); return ruta
def tira(ruta,frente,w=1400,h=96):
    """dibujo para las varillas: la franja del frente que rodea la mica, estirada"""
    c=cv2.imread(frente); H,W=c.shape[:2]; p=geo.closed(geo.L,6,1000); d=np.roll(p,-1,0)-np.roll(p,1,0); n=np.c_[d[:,1],-d[:,0]]; n/=np.hypot(*n.T)[:,None]
    if ((p-CL)*n).sum()<0: n=-n
    i=np.linspace(0,1000,w,endpoint=False)%1000; q=np.c_[[np.interp(i,np.arange(1000),p[:,k]) for k in(0,1)]].T; m=np.c_[[np.interp(i,np.arange(1000),n[:,k]) for k in(0,1)]].T; q_=np.arange(0,8,.15); D=geo.sdf(geo.O,(q[None]+m[None]*q_[:,None,None]).reshape(-1,2)).reshape(len(q_),-1); hasta=np.where((D>0).any(0),q_[(D>0).argmax(0)],7.); hasta=np.minimum(cv2.GaussianBlur(hasta[None].astype('f4'),(0,0),12)[0],7.)
    o=np.linspace(.88,.3,h)[:,None,None]*hasta[None,:,None]; g=q[None]+m[None]*o
    mx=((g[...,0]+72)/144*W).astype('f4'); my=((24-g[...,1])/48*H).astype('f4'); t=cv2.remap(cv2.GaussianBlur(c,(0,0),1.8),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
    cv2.imwrite(ruta,cv2.GaussianBlur(t,(0,0),sigmaX=5,sigmaY=2.5)); return ruta   # sin suavizar, al estirarlo salen dientes
MAXA=16.
def pasta(nombre,archivo,uv,espesor,claro=1.):
    """pasta translúcida maciza: la foto dice cuánta luz deja pasar y se convierte en absorción por espesor"""
    m,n,l=nodes(nombre); out=n.new('ShaderNodeOutputMaterial'); g=n.new('ShaderNodeBsdfPrincipled'); g.inputs['Transmission Weight'].default_value=1; g.inputs['Roughness'].default_value=.03; g.inputs['IOR'].default_value=1.49; g.inputs['Base Color'].default_value=(1,1,1,1); l.new(g.outputs[0],out.inputs[0])
    q=cv2.imread(archivo).astype(float)/255; q=np.where(q<=.04045,q/12.92,((q+.055)/1.055)**2.4); A=np.clip(-np.log(np.maximum(q*claro,.006).clip(0,1))/(espesor*S)/MAXA,0,1); f=archivo.replace('.png','_a.png'); cv2.imwrite(f,((1-A)*255).round().astype('uint8'))
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f); t.image.colorspace_settings.name='Non-Color'; t.extension='EXTEND'; tc=n.new('ShaderNodeTexCoord')
    if uv:                                   # varilla: a lo largo por profundidad, a lo alto por altura sobre el eje
        sp=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],sp.inputs[0]); cx=n.new('ShaderNodeCombineXYZ')
        a=n.new('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; l.new(sp.outputs['Y'],a.inputs[0]); a.inputs[1].default_value=1/14.5; a.inputs[2].default_value=0; l.new(a.outputs[0],cx.inputs[0])
        b=n.new('ShaderNodeMath'); b.operation='MULTIPLY_ADD'; l.new(sp.outputs['Z'],b.inputs[0]); b.inputs[1].default_value=1/.9; b.inputs[2].default_value=.5-HZ*S/.9; pp=n.new('ShaderNodeMath'); pp.operation='PINGPONG'; pp.inputs[1].default_value=1; l.new(b.outputs[0],pp.inputs[0]); l.new(pp.outputs[0],cx.inputs[1])
    else:
        sp=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],sp.inputs[0]); cx=n.new('ShaderNodeCombineXYZ')
        for i,(o,k) in enumerate(((sp.outputs['X'],14.4),(sp.outputs['Z'],4.8))): a=n.new('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; l.new(o,a.inputs[0]); a.inputs[1].default_value=1/k; a.inputs[2].default_value=.5; l.new(a.outputs[0],cx.inputs[i])
    l.new(cx.outputs[0],t.inputs[0]); v=n.new('ShaderNodeVolumeAbsorption'); l.new(t.outputs[0],v.inputs[0]); v.inputs[1].default_value=MAXA; l.new(v.outputs[0],out.inputs[1]); return m
def bisagra(M,sg,x,y,z,k=1.):
    c=lambda dx,dy,dz=0:(sg*(x+dx),y+dy,z+dz); ob=[box('Talón',c(-.2,-1.4),(2.2*k,3.2,4.4*k),.4,M['bis'])]
    for dz,hh in((1.4,1.25),(0,1.35),(-1.4,1.25)): ob.append(cyl('Bisagra',c(-1.5,.5,dz*k),1.05*k,hh*k,M['bis']))
    ob.append(cyl('Tornillo',c(-1.5,.5,2.15*k),.7*k,.35,M['bis'])); return ob
def manhattan(M,h):
    ob=aro(M,1.0,1.9,1.3)+micas(M,1.3)+ceja(M,h)
    # puente: barra dorada con dos patas que bajan pegadas al aro
    q=pmm([(727,419.5),(752,419.5),(775,419.5),(787,421.5),(795,430),(797.5,445),(799,462)]); y=np.array([-3.3,-3.2,-2.9,-2.4,-1.7,-1.0,-.4]); r=np.c_[q[:,0],y,q[:,1]]; r=np.r_[(r*[-1,1,1])[:0:-1],r]; P=curva(r,150)
    c=np.array([[0,3.,-14]]) ; ob.append(tubo('Puente',P,1.15,.98,np.where(np.abs(P[:,:1])<5,1,1)*[[0,0,1]]+np.c_[np.sign(P[:,0])*st(5,7.4,np.abs(P[:,0])),0*P[:,0],0*P[:,0]]*3,M['met'],pw=2.7,tapa=.5))
    ob+=plaquetas(M,10.3,float(pmm([(727,591)])[0,1]),24,40,5.4,pmm([(821,545)])[0])
    e=pos([[67.,HZ,0]])[0]
    for sg in(1,-1):
        ob.append(varilla(sg,e[0]-.3,e[1]+1.0,HZ,lambda u:1.75-.15*st(10,50,u)+.15*st(100,140,u),lambda u:2.65-.55*st(8,60,u)+.75*st(98,136,u),lambda u:4.2-1.2*st(90,130,u),M['pas'],tapa=1.1))
        ob+=bisagra(M,sg,e[0]-2.6,e[1]+2.2,HZ)
    return ob
def riva(M,h):
    ob=aro(M,.95,1.9,1.0)+micas(M,1.0)
    q=pmm([(599,372.5),(620,373.5),(640,378),(656,385),(668,392)]); y=np.array([-3.1,-2.8,-2.1,-1.2,-.5]); r=np.c_[q[:,0],y,q[:,1]]; r=np.r_[(r*[-1,1,1])[:0:-1],r]; P=curva(r,140); ob.append(tubo('Puente',P,1.0,.85+.45*st(5.5,9,np.abs(P[:,0])),[0,0,1],M['met'],pw=2.3,tapa=.3))
    ob+=plaquetas(M,float(pmm([(673,452)])[0,0])-1.0,float(pmm([(599,458)])[0,1]),26,40,5.0,pmm([(673,438)])[0])
    zc=float(pmm([(599,406)])[0,1]); xi=float(geo.L[:,0].max())+.6; e=pos([[xi,zc,1.]])[0]; X0=64.2
    for sg in(1,-1):
        ob.append(tubo('Talón',curva([e+[-.3,.0,0],e+[1.2,.2,0],[X0-1.5,e[1]+1.6,zc],[X0-.4,e[1]+3.2,zc]],50)*[sg,1,1],1.,2.1,[0,0,1],M['met'],pw=3.4,tapa=.4))
        y0=e[1]-1.2
        ob.append(varilla(sg,X0+.2,y0,zc,lambda u:3.05-1.15*st(7,22,u),lambda u:2.7-.15*st(0,20,u),3.4,M['met'],0,20.5,tapa=.9,n=60,nombre='Casquillo'))
        ob.append(varilla(sg,X0,y0,zc,lambda u:1.5-.5*st(20,85,u)+.35*st(112,138,u),lambda u:2.15-.75*st(20,88,u)+1.95*st(104,138,u),lambda u:3.2-.7*st(40,90,u)+.6*st(110,135,u),M['met'],20.2,LARGO,tapa=1.3,nombre='Varilla'))
        for dz in(1.5,0,-1.5): ob.append(cyl('Bisagra',(sg*(X0-3.),y0+7.5,zc+dz),.95,1.35,M['bis']))
        ob.append(box('Bisagra base',(sg*(X0-2.2),y0+7.2,zc),(1.2,6.,3.8),.35,M['bis']))
    return ob
def perla(M,h):
    x,z,t,col,_=geo.front(h); v,f=geo.mc(col,x,z,t); N=geo.normals(col,x,z,t,v); v=relax(v,f,5); N=smoothn(N,f,6); b=geo.bend(v); p,q,r=b[f[:,0]],b[f[:,1]],b[f[:,2]]
    if (np.cross(q-p,r-p)*N[f[:,0]]).sum()<0: f=f[:,::-1]
    o=mkmesh('Pasta frente',b,f,M['fre']); o.data.normals_split_custom_set_from_vertices(N.tolist()); ob=[o]; v,f=geo.lensmesh()
    for sg in(1,-1): ob.append(malla('Mica',geo.bend(v*[sg,1,1]),f,M['mic']))
    xe=float(geo.O[np.abs(geo.O[:,1]-HZ)<1][:,0].max()); e=geo.bend(np.array([[xe-2.6,HZ,0.]]))[0]
    for sg in(1,-1):
        ob.append(varilla(sg,e[0],e[1]+.9,HZ,lambda u:1.85-.15*st(20,70,u)+.1*st(100,136,u),lambda u:4.2-1.8*st(18,92,u)+1.7*st(102,134,u),lambda u:4.5-2.1*st(70,125,u),M['var'],tapa=1.75))
        ob+=bisagra(M,sg,e[0]-2.3,e[1]+2.6,HZ,.85)
    return ob
def materiales():
    oro=metal('Metal dorado',(.97,.72,.44),.09,.2); ace=metal('Metal plateado',(.90,.88,.86),.06,.2); c=geo.CFG['slug']; s=dict(sil=silicona())
    if c=='optico-manhattan': return dict(s,met=oro,bis=oro,mic=mica(),pas=liso('Pasta azul noche',(.0024,.0052,.036),.022))
    if c=='sol-riva': return dict(s,met=ace,bis=ace,mic=mica_color((.24,.45,.72),(.112,.335,.665)))
    a=dibujo('/tmp/dib-perla.png'); b=tira('/tmp/dib-perla-v.png',a); return dict(s,met=ace,bis=ace,mic=mica(),fre=pasta('Pasta nacarada',a,False,geo.GR*.9,1.12),var=pasta('Pasta varilla',b,True,3.3,1.12))
ARMA={'optico-manhattan':manhattan,'sol-riva':riva,'optico-perla':perla}
def build(h=.25):
    root=bpy.data.objects.new(geo.CFG['nombre'],None); bpy.context.collection.objects.link(root); M=materiales(); ob=ARMA[geo.CFG['slug']](M,h)
    for o in ob: o.parent=root
    return root,M
