
// Los tres objetivos se minimizan. Se conserva un representante por vector.
export const dominaDebilmente=(a,b)=>a[0]<=b[0]&&a[1]<=b[1]&&a[2]<=b[2];
export const domina=(a,b)=>dominaDebilmente(a,b)&&(a[0]<b[0]||a[1]<b[1]||a[2]<b[2]);
// Una lista de soluciones no dominadas, sin clases ni estructuras adicionales.
export function cubrePareto(frente, objetivos) {
  return frente.some(solucion => dominaDebilmente(solucion.objetivos, objetivos));
}

export function agregarPareto(frente, solucion) {
  if (cubrePareto(frente, solucion.objetivos)) return false;
  for (let i = frente.length - 1; i >= 0; i--) {
    if (domina(solucion.objetivos, frente[i].objetivos)) frente.splice(i, 1);
  }
  frente.push(solucion);
  return true;
}

export function crearFrente(soluciones = []) {
  const frente = [];
  for (const solucion of soluciones) agregarPareto(frente, solucion);
  return frente;
}

export const media=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
export function desviacionTipica(xs){
  if(xs.length<2)return xs.length===1?0:null;
  const m=media(xs);return Math.sqrt(xs.reduce((a,x)=>a+(x-m)**2,0)/(xs.length-1));
}
// Unión de rectángulos dominados en dos dimensiones (minimización).
function areaDosDimensiones(puntos,rY,rZ){
  const a=puntos.slice().sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
  let area=0,mejorZ=rZ,i=0;
  while(i<a.length){
    const y=a[i][0];
    while(i<a.length&&a[i][0]===y){mejorZ=Math.min(mejorZ,a[i][1]);i++;}
    const siguiente=i<a.length?a[i][0]:rY;
    area+=Math.max(0,siguiente-y)*Math.max(0,rZ-mejorZ);
  }
  return area;
}
// Hipervolumen exacto en 3D por cortes en el primer eje, sin Monte Carlo.
// Devuelve fracción del volumen del cubo de referencia, si min=0.
export function hipervolumen(puntos,referencia=[1.1,1.1,1.1]){
  const [rx,ry,rz]=referencia;
  const a=puntos.filter(p=>p.every((v,k)=>v>=0&&v<=referencia[k]))
    .slice().sort((p,q)=>p[0]-q[0]);
  const activos=[];let volumen=0,i=0;
  while(i<a.length){
    const x=a[i][0];
    while(i<a.length&&a[i][0]===x){activos.push([a[i][1],a[i][2]]);i++;}
    const siguiente=i<a.length?a[i][0]:rx;
    volumen+=Math.max(0,siguiente-x)*areaDosDimensiones(activos,ry,rz);
  }
  return volumen/(rx*ry*rz);
}
export function diversidad(puntos){
  if(puntos.length<2)return 0;
  let suma=0,contador=0;
  for(let i=0;i<puntos.length;i++)for(let j=i+1;j<puntos.length;j++){
    suma+=Math.hypot(...puntos[i].map((v,k)=>v-puntos[j][k]));contador++;
  }
  return suma/contador;
}
