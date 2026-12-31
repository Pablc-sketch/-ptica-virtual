# Saca el contorno del marco desde una foto de frente recortada (fondo transparente). Uso interno de forma.py.
import cv2,numpy as np
def contorno(foto,tope=None):
    im=cv2.imread(str(foto),-1)
    if im is None or im.shape[2]!=4: raise SystemExit(f"{foto}: hace falta una foto de frente recortada, con fondo transparente y sin varillas a la vista.")
    a=im[...,3].astype(np.float32)/255; H,W=a.shape
    # eje de simetría: el que mejor calza la silueta con su reflejo
    m=(a>.5).astype(np.float32); c=int(W); best=max(range(c-60,c+60),key=lambda s:sum(float((m[:,x]*m[:,s-x]).sum()) for x in range(60,W//2-20,7) if 0<=s-x<W)); ax=best/2
    mir=cv2.remap(a,np.tile((2*ax-np.arange(W)).astype(np.float32),(H,1)),np.tile(np.arange(H,dtype=np.float32)[:,None],(1,W)),cv2.INTER_LINEAR)
    b=(cv2.GaussianBlur((a+mir)/2,(0,0),2.5)>.5).astype('uint8'); b=cv2.morphologyEx(b,cv2.MORPH_CLOSE,np.ones((9,9),'uint8'))
    cs,h=cv2.findContours(b,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    cs=sorted(((cv2.contourArea(q),h[0][i][3],q[:,0,:].astype(float)) for i,q in enumerate(cs)),key=lambda t:-t[0])
    fuera=cs[0][2]; micas=[q[2] for q in cs[1:] if q[1]!=-1][:2]
    if len(micas)!=2: raise SystemExit("No se distinguen las dos micas en la foto.")
    mica=max(micas,key=lambda q:q[:,0].mean())
    if tope:   # la bisagra asoma por el costado: se corta y la esquina se dibuja con los puntos dados
        o=fuera[~((np.abs(fuera[:,0]-ax)>tope["x"])&(fuera[:,1]<tope["y"]))]
        for s in (1,-1):
            e=np.array([[ax+s*x,y] for x,y in tope["esquina"]]); d=np.hypot(*(o-np.roll(o,1,0)).T); j=[k for k in np.where(d>20)[0] if (o[k,0]-ax)*s>0][0]
            if np.hypot(*(o[j-1]-e[0]))>np.hypot(*(o[j-1]-e[-1])): e=e[::-1]
            o=np.r_[o[:j],e,o[j:]]
        fuera=o
    return ax,fuera,mica
def trazo(t):
    # contorno dibujado a mano sobre la foto (mitad derecha), para fotos donde las varillas se ven detrás o el fondo no está recortado
    from scipy.interpolate import splprep,splev
    def suave(p,cierra=True,n=1600,s=1.2):
        p=np.array(p,float); p=np.r_[p,p[:1]] if cierra else p; k,_=splprep(p.T,per=cierra,s=s*len(p)*.25); return np.array(splev(np.linspace(0,1,n,endpoint=not cierra),k)).T
    ax=t["eje"]; mica=suave(t["mica"])
    if "fuera" in t: m=suave(t["fuera"],False); m[[0,-1],0]=ax; f=np.r_[m,(m*[-1,1]+[2*ax,0])[-2:0:-1]]
    elif "ceja" in t: f=np.array(t["ceja"],float); f=np.r_[f,(f*[-1,1]+[2*ax,0])[::-1]]
    else: d=mica-mica.mean(0); f=mica+d/np.hypot(*d.T)[:,None]*6; f=np.r_[f,f*[-1,1]+[2*ax,0]]
    return ax,f,mica
