# Malla del frente, micas y varillas a partir del contorno de la foto. Unidades: mm. Se configura con marcos/<slug>.json.
import json,pathlib,sys,numpy as np,shapely
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from contorno import contorno,trazo
RAIZ=pathlib.Path(__file__).resolve().parents[2]
CFG=json.loads((pathlib.Path(__file__).parent/'marcos'/f'{sys.argv[1]}.json').read_text())
MED,FR,VA=CFG['medidas'],CFG['frente'],CFG['varilla']; R=float(FR['curva']); GR=FR['espesor']; CRISTAL=FR['cristal']
FOTO=RAIZ/CFG['foto']
def closed(c,sig,n=2400):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(np.r_[c,c[:1]],axis=0).T))]
    t=np.linspace(0,d[-1],n,endpoint=False); cc=np.r_[c,c[:1]]
    p=np.c_[np.interp(t,d,cc[:,0]),np.interp(t,d,cc[:,1])]
    return gaussian_filter1d(p,sig,axis=0,mode='wrap')
AX,_o,_l=trazo(CFG['trazo']) if 'trazo' in CFG else contorno(FOTO,CFG.get('tope'))
# Escala: entre centros de mica hay calibre + puente. Es la única medida que se necesita para que todo calce.
_lc=closed(_l,7); K=(MED['calibre']+MED['puente'])/(2*((_lc[:,0].min()+_lc[:,0].max())/2-AX)); YC=(_o[:,1].min()+_o[:,1].max())/2+1.5
def mm(c): return np.c_[(c[:,0]-AX)*K,(YC-c[:,1])*K]
O=mm(closed(_o,5)); L=mm(_lc); Lm=L*[-1,1]
ANCHO=float(np.ptp(O[:,0])); ALTO_MICA=float(np.ptp(L[:,1]))+(MED['calibre']-float(np.ptp(L[:,0])))
def sdf(poly,P):
    n=len(poly); dense=np.concatenate([poly+(np.roll(poly,-1,0)-poly)*f for f in(0,.25,.5,.75)])
    d=cKDTree(dense).query(P)[0]; ins=shapely.contains_xy(shapely.Polygon(poly),P[:,0],P[:,1]); return np.where(ins,-d,d)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def slab(s,t,lo,hi,r):
    a=s+r; b=np.maximum(lo-t,t-hi)+r
    return np.minimum(np.maximum(a,b),0)+np.hypot(np.maximum(a,0),np.maximum(b,0))-r
def grid(h):
    # solo la mitad derecha con margen: luego se refleja (queda exactamente simétrico)
    x=np.arange(-74,74.01,h); z=np.arange(-26,26.01,h); t=np.arange(-9,6.01,h); return x,z,t
def bend(v):
    x,z,t=v.T; a=x/R; return np.c_[(R+t)*np.sin(a),R-(R+t)*np.cos(a),z]
def mirror(v,f):
    m=v*[-1,1,1]; n=len(v); return np.r_[v,m],np.r_[f,f[:,::-1]+n]
def mc(F,x,z,t):
    v,f,_,_=marching_cubes(F.astype('f4'),0); h=x[1]-x[0]
    return np.c_[x[0]+v[:,0]*h,z[0]+v[:,1]*h,t[0]+v[:,2]*h],f
def front(h):
    x,z,t=grid(h); X,Z=np.meshgrid(x,z,indexing='ij'); P=np.c_[X.ravel(),Z.ravel()]
    # la mitad izquierda del borde se incluye por simetría
    so=sdf(O,P).reshape(X.shape); sl=sdf(L,P).reshape(X.shape); 
    sl2=sdf(Lm,P).reshape(X.shape); sl=np.minimum(sl,sl2)
    T=t[None,None,:]; X3=X[...,None]; Z3=Z[...,None]
    side=(1. if CRISTAL else 0.)*sstep(40,66,np.abs(X))*sstep(-13,3,Z)*sstep(21.5,17,Z)            # el canto cristal asoma por el costado
    # capa de color: vista de frente
    top_in=sstep(4,14,Z)                           # arriba el cristal casi no se ve
    s=np.maximum(so+1.15*side,-sl+.85-.45*top_in); 
    d=-(so+1.15*side)
    top=GR-1.25*sstep(1.0,5.0,d)+.25*sstep(3.2,1.3,sl)*sstep(3.5,6,d+sl)   # filo pulido arriba y caída hacia la mica
    tp=(sstep(1,9,Z)*(1-side))[...,None]             # arriba el negro ocupa todo el espesor
    lo=(1.35+.65*side[...,None])*(1-tp) if CRISTAL else np.zeros_like(tp)
    col=slab(s[...,None],T,lo+.015,top[...,None],.62)
    # capa cristal: atrás
    s2=np.maximum(so+.45*(1-side),-sl)
    cry=slab(s2[...,None],T,0.,lo-.015-.6*tp,.3)
    # plaquetas integradas
    px=float(np.abs(L[np.abs(L[:,1]+2.4)<.6][:,0]).min())    # borde nasal de la mica
    cx,cz=px-2.2,-2.4; ca,sa=np.cos(np.radians(17)),np.sin(np.radians(17))
    u=(np.abs(X3)-cx)*ca+(Z3-cz)*sa; w=-(np.abs(X3)-cx)*sa+(Z3-cz)*ca; pf=FR.get('plaquetas',1.); y=T+1.4*pf
    q=np.sqrt((u/1.7)**2+(w/6.2)**2+(y/(4.0*pf))**2); el=(q-1)*1.7
    cry=np.maximum(smin(cry,el,1.4) if pf>.4 else cry,-(sl[...,None]+.0)*1.0)   # no invade la mica
    cry=np.maximum(cry,T-lo+.015+.6*tp)
    if not CRISTAL: col=np.minimum(col,np.where(T<1.2,cry,9.)); cry=None
    return (x,z,t,col,cry)
def lensmesh(nr=40,nc=360):
    # mica lisa: anillos concéntricos dentro del aro, cara frontal y trasera
    P=L[np.linspace(0,len(L),nc,endpoint=False).astype(int)]; c=P.mean(0); d=(P-c); d*=(1+.25/np.hypot(*d.T))[:,None]
    r=np.sin(np.linspace(0,np.pi/2,nr+1)[1:]); V=[np.r_[c,2.5][None]]+[np.c_[c+d*q,np.full(nc,2.5)] for q in r]
    a=np.concatenate(V); b=a.copy(); b[:,2]=.9; n=len(a); F=[]
    for k in range(nc):
        m=(k+1)%nc; F.append([0,1+k,1+m]); 
        for i in range(nr-1): p=1+i*nc; F+=[[p+k,p+nc+k,p+nc+m],[p+k,p+nc+m,p+m]]
    F=np.array(F); e=1+(nr-1)*nc; side=[]
    for k in range(nc): m=(k+1)%nc; side+=[[e+k,n+e+k,n+e+m],[e+k,n+e+m,e+m]]
    return np.r_[a,b],np.r_[F,F[:,::-1]+n,np.array(side)]
def normals(F,x,z,t,v):
    # normales exactas desde el campo de distancia (sin facetas)
    from scipy.ndimage import map_coordinates
    h=x[1]-x[0]; q=[(v[:,0]-x[0])/h,(v[:,1]-z[0])/h,(v[:,2]-t[0])/h]; e=1.2; N=[]
    for a in range(3):
        p=[k.copy() for k in q]; p[a]=p[a]+e; m=[k.copy() for k in q]; m[a]=m[a]-e
        N.append(map_coordinates(F,p,order=1,mode='nearest')-map_coordinates(F,m,order=1,mode='nearest'))
    N=np.array(N).T; N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    a=v[:,0]/R; return np.c_[N[:,0]*np.cos(a)+N[:,2]*np.sin(a),N[:,0]*np.sin(a)-N[:,2]*np.cos(a),N[:,1]]
def sweep(cent,wid,hei,pw,n=48,cap=8):
    # cent: Nx3 (x,y,z). ancho en x, alto perpendicular al recorrido en el plano yz
    N=len(cent); up=None; T=np.gradient(cent,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    up=np.cross(np.tile([1.,0,0],(N,1)),T); up/=np.linalg.norm(up,axis=1)[:,None]; up*=np.sign(up[:,2:3]); sd=np.cross(T,up)
    a=np.linspace(0,2*np.pi,n,endpoint=False); c,s=np.cos(a),np.sin(a)
    V=[]
    for i in range(N):
        e=2/pw[i]; V.append(cent[i]+np.outer(np.sign(c)*abs(c)**e*wid[i]/2,sd[i])+np.outer(np.sign(s)*abs(s)**e*hei[i]/2,up[i]))
    V=np.concatenate(V); F=[]
    for i in range(N-1):
        for j in range(n):
            k=(j+1)%n; F+= [[i*n+j,i*n+k,(i+1)*n+k],[i*n+j,(i+1)*n+k,(i+1)*n+j]]
    c0,c1=len(V),len(V)+1; V=np.r_[V,cent[:1],cent[-1:]]
    for j in range(n): k=(j+1)%n; F+=[[c0,k,j],[c1,(N-1)*n+j,(N-1)*n+k]]
    return V,np.array(F)
