
// Geometría plana a altitud fija. Se considera prohibido tocar una zona no-fly.
const TOLERANCIA = 1e-9;
export const distancia = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
export const productoVectorial = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function signo(x) { return x > TOLERANCIA ? 1 : x < -TOLERANCIA ? -1 : 0; }
export function sobreSegmento(a,b,p) {
  return Math.abs(productoVectorial(a,b,p)) <= TOLERANCIA &&
    p[0] >= Math.min(a[0],b[0])-TOLERANCIA && p[0] <= Math.max(a[0],b[0])+TOLERANCIA &&
    p[1] >= Math.min(a[1],b[1])-TOLERANCIA && p[1] <= Math.max(a[1],b[1])+TOLERANCIA;
}
// Incluye cruces propios, contacto en extremos y solapamientos colineales.
export function intersectanSegmentos(a,b,c,d) {
  const x = signo(productoVectorial(a,b,c)), y = signo(productoVectorial(a,b,d));
  const z = signo(productoVectorial(c,d,a)), t = signo(productoVectorial(c,d,b));
  return (x*y < 0 && z*t < 0) ||
    (x===0 && sobreSegmento(a,b,c)) || (y===0 && sobreSegmento(a,b,d)) ||
    (z===0 && sobreSegmento(c,d,a)) || (t===0 && sobreSegmento(c,d,b));
}
// Rayo horizontal: impar = interior; la frontera también cuenta como interior.
export function puntoEnPoligono(p, poligono) {
  let dentro = false;
  for (let i=0, j=poligono.length-1; i<poligono.length; j=i++) {
    const a=poligono[j], b=poligono[i];
    if (sobreSegmento(a,b,p)) return true;
    if ((a[1]>p[1]) !== (b[1]>p[1])) {
      const x = a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]);
      if (p[0]<x) dentro=!dentro;
    }
  }
  return dentro;
}
export function visible(a,b,poligonos) {
  for (const poligono of poligonos) {
    if (puntoEnPoligono(a,poligono)||puntoEnPoligono(b,poligono)) return false;
    for (let i=0;i<poligono.length;i++) {
      if (intersectanSegmentos(a,b,poligono[i],poligono[(i+1)%poligono.length])) return false;
    }
  }
  return true;
}
export function distanciaPuntoSegmento(p,a,b) {
  const dx=b[0]-a[0], dy=b[1]-a[1];
  const denominador=dx*dx+dy*dy;
  const t=denominador===0?0:Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/denominador));
  return distancia(p,[a[0]+t*dx,a[1]+t*dy]);
}
export function trayectoriaVisible(trayectoria,poligonos) {
  return trayectoria.length>=2 && trayectoria.slice(1).every((p,i)=>visible(trayectoria[i],p,poligonos));
}
// Vértices candidatos exteriores a cada caja envolvente, con margen fijo.
// No se usa la frontera del obstáculo como trayectoria permitida.
export function esquinasExteriores(poligono,margen) {
  const xs=poligono.map(p=>p[0]), ys=poligono.map(p=>p[1]);
  const x0=Math.min(...xs)-margen, x1=Math.max(...xs)+margen;
  const y0=Math.min(...ys)-margen, y1=Math.max(...ys)+margen;
  return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
}

// Camino de visibilidad de menor distancia entre nodos de servicio.
// Los vértices auxiliares no son destinos ni estaciones.
export function construirAristasVisibilidad(instancia) {
  const {nodos,zonasNoFly}=instancia;
  const margen=instancia.separacion ?? 0.6;
  const auxiliares=zonasNoFly.flatMap(p=>esquinasExteriores(p,margen))
    .filter(p=>zonasNoFly.every(poligono=>!puntoEnPoligono(p,poligono)));
  const puntos=[...nodos.map(n=>n.coordenadas),...auxiliares];
  const s=nodos.length, k=puntos.length;
  const adyacencias=Array.from({length:k},()=>[]);
  for(let i=0;i<k;i++) for(let j=i+1;j<k;j++){
    if(visible(puntos[i],puntos[j],zonasNoFly)){
      const d=distancia(puntos[i],puntos[j]);
      if(d>0){adyacencias[i].push([j,d]); adyacencias[j].push([i,d]);}
    }
  }
  const aristas=[];
  for(let origen=0;origen<s;origen++){
    const dist=new Float64Array(k).fill(Infinity);
    const anterior=new Int32Array(k).fill(-1);
    const usados=new Uint8Array(k);
    dist[origen]=0;
    // Dijkstra O(k²), suficiente para las instancias pequeñas del ejercicio.
    for(let iteracion=0;iteracion<k;iteracion++){
      let u=-1;
      for(let j=0;j<k;j++) if(!usados[j]&&(u<0||dist[j]<dist[u]))u=j;
      if(u<0||!Number.isFinite(dist[u]))break;
      usados[u]=1;
      // No atravesar otros nodos de servicio como puntos auxiliares.
      if(u<s && u!==origen)continue;
      for(const [v,w] of adyacencias[u]) if(!usados[v]&&dist[u]+w<dist[v]-1e-10){
        dist[v]=dist[u]+w; anterior[v]=u;
      }
    }
    for(let destino=0;destino<s;destino++){
      if(destino===origen||!Number.isFinite(dist[destino]))continue;
      const trayectoria=[];
      for(let v=destino;v!==-1;v=anterior[v]){trayectoria.push(puntos[v]);if(v===origen)break;}
      trayectoria.reverse();
      aristas.push({origen:nodos[origen].id,destino:nodos[destino].id,
        w:calcularPesos(trayectoria,instancia.zonasSensibles??[]),trayectoria});
    }
  }
  return aristas;
}
// Pesos sintéticos: distancia centesimal, riesgo por exposición integrada
// (muestreo de puntos medios cada <=2 u), energía en décimas de u con viento.
export function calcularPesos(trayectoria,zonasSensibles) {
  let d=0,r=0,e=0;
  for(let i=1;i<trayectoria.length;i++){
    const a=trayectoria[i-1], b=trayectoria[i], longitud=distancia(a,b);
    d+=longitud;
    // Viento sintético: desplazarse al este consume más que al oeste.
    e+=10*(longitud+0.15*(b[0]-a[0]));
    const partes=Math.max(1,Math.ceil(longitud/2));
    for(let j=0;j<partes;j++){
      const t=(j+0.5)/partes;
      const p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
      let exposicion=0.02;
      for(const zona of zonasSensibles){
        const q=distancia(p,zona.coordenadas);
        exposicion+=zona.peso*Math.exp(-q*q/(2*zona.sigma*zona.sigma));
      }
      r+=exposicion*longitud/partes;
    }
  }
  return [Math.max(1,Math.round(d*100)),Math.round(r*100),Math.max(1,Math.ceil(e))];
}



