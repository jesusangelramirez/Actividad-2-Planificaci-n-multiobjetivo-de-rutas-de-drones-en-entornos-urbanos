import {ponderaciones, decodificarOrden, costeLocal, generadorAleatorio, barajar} from '../comun/rutas.js';
import {crearFrente, agregarPareto} from '../comun/pareto.js';

// Usa las aristas del grafo de visibilidad; elige el siguiente destino con
// coste local mínimo, incorporando riesgo, distancia y necesidad de recarga.
export function ordenVoraz(contexto,w,primero=null){
  const pendientes=new Set(Array.from({length:contexto.n},(_,i)=>i+1));
  const orden=[];
  let ultimo=0;
  if(primero!==null){orden.push(primero);pendientes.delete(primero);ultimo=primero;}
  while(pendientes.size){
    let mejor=null, mejorCoste=Infinity;
    for(const j of pendientes){
      const opciones=contexto.opciones[ultimo][j];
      const coste=opciones.reduce((m,o)=>Math.min(m,costeLocal(o,w)),Infinity);
      if(coste<mejorCoste){mejor=j;mejorCoste=coste;}
    }
    if(mejor===null)return null;
    orden.push(mejor);pendientes.delete(mejor);ultimo=mejor;
  }
  return orden;
}
export function heuristicaGeometrica(contexto,{semilla=1}={}){
  const archivo=crearFrente();
  const aleatorio=generadorAleatorio(semilla);
  let evaluadas=0;
  for(const w of ponderaciones){
    // Varios comienzos: el vecino más cercano puede sesgar la construcción.
    for(const primero of [null,...Array.from({length:contexto.n},(_,i)=>i+1)]){
      const orden=ordenVoraz(contexto,w,primero);
      if(!orden)continue;
      const sol=decodificarOrden(contexto,orden,w);evaluadas++;
      if(sol)agregarPareto(archivo, sol);
    }
  }
  // Respaldo acotado solo si ninguna construcción encuentra solución.
  for(let k=0;k<50&&!archivo.length;k++){
    const orden=barajar(Array.from({length:contexto.n},(_,i)=>i+1),aleatorio);
    const sol=decodificarOrden(contexto,orden,ponderaciones[k%ponderaciones.length]);evaluadas++;
    if(sol)agregarPareto(archivo, sol);
  }
  return {frente:archivo,estado:'heuristica',evaluadas};
}
