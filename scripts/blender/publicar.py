# Junta lo renderizado y lo exportado de un marco: deja en public/models lo liviano para la web y, si se da una carpeta, las versiones grandes.
# Uso: SALIDA=<renders> python publicar.py <slug> <carpeta del glb> [carpeta para las grandes]
import sys,os,json,pathlib,shutil
from PIL import Image
RAIZ=pathlib.Path(__file__).resolve().parents[2]; slug,glb=sys.argv[1],pathlib.Path(sys.argv[2]); grande=pathlib.Path(sys.argv[3]) if len(sys.argv)>3 else None
ent=pathlib.Path(os.environ['SALIDA']); web=RAIZ/'public/models'/slug; web.mkdir(parents=True,exist_ok=True); grande and grande.mkdir(parents=True,exist_ok=True)
NOMBRE=dict(tresc='tres-cuartos',frente='frente',lado='lado',bajo='a-ras-de-mesa'); hay=[]
for v,n in NOMBRE.items():
    f=ent/f'{v}.png'
    if not f.exists(): continue
    im=Image.open(f); caja=im.getchannel('A').point(lambda a:255*(a>6)).getbbox(); m=24; im=im.crop((max(caja[0]-m,0),max(caja[1]-m,0),min(caja[2]+m,im.width),min(caja[3]+m,im.height)))
    if grande: im.save(grande/f'{n}.png'); im.save(grande/f'{n}.webp',quality=90,method=6)
    s=im.copy(); s.thumbnail((1400,1400),Image.LANCZOS); s.save(web/f'{n}.webp',quality=84,method=6); hay.append(f'/models/{slug}/{n}.webp')
sm=ent/'bajo_sombra.webp'  # sombra en capa aparte: mismo encuadre que mesa-marco, se pone debajo en modo multiplicar
if grande and sm.exists(): Image.open(ent/'bajo.png').save(grande/'mesa-marco.webp',quality=90,method=6); shutil.copy(sm,grande/'mesa-sombra.webp')
giro=[ent/f'giro_{i:02d}.webp' for i in range(36)]; ok=all(g.exists() for g in giro)
if ok:
    for i,g in enumerate(giro):
        im=Image.open(g); im.resize((1000,625),Image.LANCZOS).save(web/f'giro-{i:02d}.webp',quality=80,method=6)
        if grande: shutil.copy(g,grande/f'giro-{i:02d}.webp')
fj=RAIZ/'public/models'/f'{slug}.json'; src=glb/f'{slug}.json'
if src.exists():
    d=json.loads(src.read_text()); shutil.copy(glb/f'{slug}.glb',RAIZ/'public/models'/f'{slug}.glb')
else: d=json.loads(fj.read_text())
d['stills']=hay or d.get('stills',[]); d['posterUrl']=d['stills'][0] if d['stills'] else None
if ok: d['spin']=dict(path=f'/models/{slug}/giro-{{n}}.webp',count=36)
fj.write_text(json.dumps(d,ensure_ascii=False,indent=1)+'\n')
if grande: shutil.copy(fj,grande/fj.name); shutil.copy(RAIZ/'public/models'/f'{slug}.glb',grande/f'{slug}.glb')
print(slug,'tomas',len(hay),'giro',ok)
