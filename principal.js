import {performance} from 'node:perf_hooks';
import {preparar, validarRuta} from './comun/rutas.js';
import {branchAndBound} from './exact_bb/branchAndBound.js';
import {heuristicaGeometrica} from './geo_heuristic/geometrico.js';
import {simulatedAnnealing} from './metaheuristic/simulatedAnnealing.js';
import fs from 'node:fs';

const metodos={bb:branchAndBound,geo:heuristicaGeometrica,sa:simulatedAnnealing};
const argumentos=process.argv.slice(2);
const archivo=argumentos.shift()??'instancias/instancia_10.json';
const nombre=argumentos.shift()??'todos';
const configuracion=JSON.parse(argumentos.shift()??'{}');
const instancia=JSON.parse(fs.readFileSync(archivo,'utf8'));
const ejecutar=algoritmo=>{
  if(!metodos[algoritmo])throw new Error('Algoritmo: bb, geo, sa o todos');
  const inicio=performance.now();
  const contexto=preparar(instancia);
  const antesResolver=performance.now();
  const resultado=metodos[algoritmo](contexto,configuracion);
  const fin=performance.now();
  // Memoria pico del proceso hasta terminar el algoritmo (RSS en KiB en Linux).
  const picoRssKiB=process.platform==='linux' && fs.existsSync('/proc/self/status')
    ? Number(fs.readFileSync('/proc/self/status','utf8').match(/^VmHWM:\s+(\d+)\s+kB/m)?.[1]??process.resourceUsage().maxRSS)
    : process.resourceUsage().maxRSS;
  const soluciones=resultado.frente.map(sol=>{
    const verificados=validarRuta(contexto,sol.ruta);
    if(verificados.some((v,i)=>v!==sol.objetivos[i]))throw new Error('Objetivos incoherentes');
    return {objetivos:sol.objetivos,ruta:sol.ruta.map(i=>contexto.nodos[i].id)};
  });
  const {frente,...estadisticas}=resultado;
  return {instancia:instancia.id,n:contexto.n,algoritmo,semilla:configuracion.semilla??1,
    tiempoMs:fin-inicio,preparacionMs:antesResolver-inicio,resolucionMs:fin-antesResolver,
    picoRssKiB,frente:soluciones,...estadisticas};
};
const salida=(nombre==='todos')?Object.keys(metodos).map(ejecutar):ejecutar(nombre);
console.log(JSON.stringify(salida,null,2));
