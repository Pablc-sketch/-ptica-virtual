import { BackSide, Mesh, type MeshPhysicalMaterial, type Object3D, Scene, ShaderMaterial, SphereGeometry, Texture, PMREMGenerator, type WebGLRenderer } from "three";

/** Mismo estudio de luz que usa Blender (scripts/blender/estudio.py): azimut, altura, ancho, alto, fuerza y borde, en grados. 0 = hacia la cámara. */
export const SOFTBOXES: [number, number, number, number, number, number][] = [
  [-8, 37, 95, 6, 15, 2.5], [66, 10, 13, 64, 3.6, 12], [-72, 14, 9, 74, 9, 5], [20, 66, 60, 9, 7, 4], [180, 20, 120, 70, 1, 25],
];
const FRAG = `
varying vec3 vDir;
uniform vec4 uA[5]; uniform vec2 uB[5];
float g(float d,float hw,float b){ return 1./(1.+exp(clamp((d-hw)/(b/4.),-30.,30.))); }
void main(){
  vec3 d=normalize(vDir); float el=degrees(asin(clamp(d.y,-1.,1.))), az=degrees(atan(d.x,d.z));
  float I=el<-8.?.10:.035;
  for(int i=0;i<5;i++){ float da=abs(mod(az-uA[i].x+540.,360.)-180.)*max(cos(radians(el)),.2); I+=uB[i].x*g(da,uA[i].z*.5,uB[i].y)*g(abs(el-uA[i].y),uA[i].w*.5,uB[i].y); }
  gl_FragColor=vec4(vec3(I),1.);
}`;
/** Crea el mapa de luz en la propia tarjeta gráfica: no descarga nada. Hay que llamar dispose() al terminar. */
export function studioLight(gl: WebGLRenderer): { texture: Texture; dispose: () => void } {
  const pm = new PMREMGenerator(gl), room = new Scene(), geo = new SphereGeometry(5, 64, 32);
  const mat = new ShaderMaterial({ side: BackSide, depthWrite: false, toneMapped: false, vertexShader: "varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: FRAG,
    uniforms: { uA: { value: SOFTBOXES.flatMap(([a, e, w, h]) => [a, e, w, h]) }, uB: { value: SOFTBOXES.flatMap(([, , , , k, b]) => [k, b]) } } });
  room.add(new Mesh(geo, mat));
  const target = pm.fromScene(room, 0, 0.1, 20);
  geo.dispose(); mat.dispose(); pm.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}

/** Orden de pintado de las capas translúcidas: acetato, cristal y al final la mica. Sin esto el marco se ve hueco. */
export function prepareFrame(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as MeshPhysicalMaterial[]) {
      const clear = m.name.startsWith("lens"), crystal = m.name.startsWith("frame_cristal");
      if (m.transparent) { mesh.renderOrder = clear ? 3 : crystal ? 2 : 1; m.depthWrite = !clear && !crystal; }
      m.envMapIntensity = 1;
    }
  });
}
