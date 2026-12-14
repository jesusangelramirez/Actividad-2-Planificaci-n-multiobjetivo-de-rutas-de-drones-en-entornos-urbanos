import {crearFrente, agregarPareto} from '../comun/pareto.js';
import {ponderaciones, costePonderado, decodificarOrden, generadorAleatorio, barajar} from '../comun/rutas.js';
import {heuristicaGeometrica} from '../geo_heuristic/geometrico.js';

function vecino(orden,aleatorio){
  const b=orden.slice(),n=b.length;
  if(n<2)return b;
  let i=Math.floor(aleatorio()*n),j=Math.floor(aleatorio()*n);
  if(i===j)j=(j+1)%n;
  if(i>j)[i,j]=[j,i];
  if(aleatorio()<.5)[b[i],b[j]]=[b[j],b[i]];
  else{
    // Inversión de un tramo (2-opcion sobre el orden de destinos).
    while(i<j){[b[i],b[j]]=[b[j],b[i]];i++;j--;}
  }
  return b;
}
export function simulatedAnnealing(contexto,{semilla=1,iteraciones=700}={}){
  const aleatorio=generadorAleatorio(semilla),inicial=heuristicaGeometrica(contexto,{semilla});
  const archivo=crearFrente(inicial.frente);
  if(!inicial.frente.length)return {frente:[],estado:'sin_solucion_inicial',evaluadas:inicial.evaluadas};
  let evaluadas=inicial.evaluadas,aceptadas=0,aceptadasPeores=0,inviables=0;
  // Reinicios con distintos pesos. Archivo externo en tres objetivos.
  const inicios=inicial.frente;
  for(const w of ponderaciones){
    const base=inicios.reduce((a,b)=>costePonderado(a.objetivos,w)<=costePonderado(b.objetivos,w)?a:b);
    let actual=decodificarOrden(contexto,base.orden,w)??base;
    let costeActual=costePonderado(actual.objetivos,w);
    const t0=.30, tf=.003;
    for(let i=0;i<iteraciones;i++){
      const temperatura=t0*Math.pow(tf/t0,i/Math.max(1,iteraciones-1));
      const orden=vecino(actual.orden,aleatorio);
      const siguiente=decodificarOrden(contexto,orden,w);evaluadas++;
      if(!siguiente){inviables++;continue;}
      // Guardar también vecinos no aceptados por la cadena de Markov.
      agregarPareto(archivo, siguiente);
      const valor=costePonderado(siguiente.objetivos,w),delta=valor-costeActual;
      if(delta<=0||aleatorio()<Math.exp(-delta/temperatura)){
        aceptadas++;if(delta>0)aceptadasPeores++;
        actual=siguiente;costeActual=valor;
      }
    }
  }
  return {frente:archivo,estado:'heuristica',evaluadas,aceptadas,aceptadasPeores,
    inviables,iteracionesPorPeso:iteraciones};
}
