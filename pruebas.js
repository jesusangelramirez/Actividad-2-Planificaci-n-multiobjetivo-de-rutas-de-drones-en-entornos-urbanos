import {intersectanSegmentos, puntoEnPoligono, visible, distanciaPuntoSegmento, trayectoriaVisible, construirAristasVisibilidad} from './comun/geometria.js';
import {crearFrente, agregarPareto, domina, hipervolumen, diversidad, desviacionTipica} from './comun/pareto.js';
import {heuristicaGeometrica} from './geo_heuristic/geometrico.js';
import {preparar, validarRuta, decodificarOrden} from './comun/rutas.js';
import {branchAndBound} from './exact_bb/branchAndBound.js';
import {simulatedAnnealing} from './metaheuristic/simulatedAnnealing.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const cuadrado=[[1,1],[3,1],[3,3],[1,3]];
test('Intersección: cruce, extremos, colinealidad y separación',()=>{
  assert.equal(intersectanSegmentos([0,0],[4,4],[0,4],[4,0]),true);
  assert.equal(intersectanSegmentos([0,0],[1,1],[1,1],[2,0]),true);
  assert.equal(intersectanSegmentos([0,0],[4,0],[2,0],[5,0]),true);
  assert.equal(intersectanSegmentos([0,0],[1,0],[2,0],[4,0]),false);
  assert.equal(intersectanSegmentos([0,0],[0,3],[1,0],[1,3]),false);
});
test('Inclusión impar, frontera y distancia a un segmento',()=>{
  assert.equal(puntoEnPoligono([2,2],cuadrado),true);
  assert.equal(puntoEnPoligono([1,2],cuadrado),true);
  assert.equal(puntoEnPoligono([0,2],cuadrado),false);
  assert.equal(visible([0,2],[4,2],[cuadrado]),false);
  assert.equal(visible([0,1],[4,1],[cuadrado]),false);
  assert.equal(visible([0,0],[4,0],[cuadrado]),true);
  assert.equal(distanciaPuntoSegmento([2,2],[0,0],[4,0]),2);
  assert.equal(distanciaPuntoSegmento([-1,0],[0,0],[4,0]),1);
});
test('Visibilidad: rodeo geométrico y aristas dirigidas',()=>{
  const entrada={nodos:[{id:'H',tipo:'hub',coordenadas:[0,2]},
    {id:'D1',tipo:'entrega',coordenadas:[4,2]}],zonasNoFly:[cuadrado],separacion:.5};
  const aristas=construirAristasVisibilidad(entrada);
  assert.equal(aristas.length,2);
  for(const a of aristas){
    assert.ok(a.trayectoria.length>2);
    assert.ok(trayectoriaVisible(a.trayectoria,entrada.zonasNoFly));
    assert.ok(a.w[0]>400);
  }
  assert.notEqual(aristas[0].w[2],aristas[1].w[2]);
});
test('Pareto: dominancia, igualdad y objetivos en conflicto',()=>{
  const a=crearFrente();
  for(const objetivos of [[5,5,2],[6,6,2],[5,5,2],[4,6,1],[5,4,2]])agregarPareto(a, {objetivos});
  assert.equal(domina([5,4,2],[5,5,2]),true);
  assert.deepEqual(a.map(x=>x.objetivos).sort(),[[4,6,1],[5,4,2]]);
});
const pequeno=()=>{
  const nodos=[{id:'H',tipo:'hub',coordenadas:[0,0]},
    {id:'A',tipo:'entrega',coordenadas:[4,0]},{id:'B',tipo:'entrega',coordenadas:[4,4]},
    {id:'C',tipo:'entrega',coordenadas:[0,4]},{id:'D',tipo:'entrega',coordenadas:[1,6]},
    {id:'R1',tipo:'estacion',coordenadas:[2,2]},{id:'R2',tipo:'estacion',coordenadas:[5,2]}];
  return {id:'pequeno',nodos,zonasNoFly:[[[9,9],[10,9],[10,10],[9,10]]],
    capacidadBateria:100,zonasSensibles:[{coordenadas:[3,3],peso:1.2,sigma:2}]};
};
test('Se rechaza una arista que atraviesa una zona prohibida',()=>{
  const instancia={id:'bad',nodos:[{id:'H',tipo:'hub',coordenadas:[0,2]},
    {id:'A',tipo:'entrega',coordenadas:[4,2]}],capacidadBateria:100,zonasNoFly:[cuadrado],
    aristas:[{origen:'H',destino:'A',trayectoria:[[0,2],[4,2]],w:[400,1,40]}]};
  assert.throws(()=>preparar(instancia),/Trayectoria no válida/);
});
test('Batería, destinos únicos y recarga',()=>{
  const contexto=preparar(pequeno());
  const sol=decodificarOrden(contexto,[1,2,3,4],[1,.2,.3]);
  assert.ok(sol);
  assert.ok(sol.objetivos[2]>0);
  assert.deepEqual(validarRuta(contexto,sol.ruta),sol.objetivos);
  assert.throws(()=>validarRuta(contexto,[0,1,2,3,4,0]),/Batería/);
  assert.throws(()=>validarRuta(contexto,[0,1,1,2,3,4,0]));
  assert.throws(()=>validarRuta(contexto,[0,1,0,2,3,4,0]),/Hub/);
});
// Oráculo pequeño independiente: recorre aristas originales, sin usar opciones,
// sin cotas ni dominancia de estados. Las estaciones no se repiten entre entregas.
function exhaustivo(contexto){
  const archivo=crearFrente();
  let evaluadas=0;
  const visit=(ultimo,mascara,mascaraEstaciones,bateria,d,r,c,ruta)=>{
    const terminado=mascara===(1<<contexto.n)-1;
    if(terminado){
      const arista=contexto.matrizAristas[ultimo][0];
      if(arista&&arista.energia<=bateria){
        evaluadas++;
        agregarPareto(archivo, {objetivos:[d+arista.distancia,r+arista.riesgo,c],ruta:[...ruta,0]});
      }
    }
    for(let v=1;v<contexto.nodos.length;v++){
      const e=contexto.matrizAristas[ultimo][v];
      if(!e||e.energia>bateria)continue;
      if(v<contexto.s){
        const bit=1<<(v-1);
        if(mascara&bit)continue;
        visit(v,mascara|bit,0,bateria-e.energia,d+e.distancia,r+e.riesgo,c,[...ruta,v]);
      }else{
        const bit=1<<(v-contexto.s);
        if(mascaraEstaciones&bit)continue;
        visit(v,mascara,mascaraEstaciones|bit,contexto.capacidad,d+e.distancia,r+e.riesgo,c+1,[...ruta,v]);
      }
    }
  };
  visit(0,0,0,contexto.capacidad,0,0,0,[0]);
  return {frente:archivo,evaluadas};
}
test('Branch-and-Bound coincide con enumeración exhaustiva de 4 destinos',()=>{
  const contexto=preparar(pequeno());
  const oraculo=exhaustivo(contexto);
  const sol=branchAndBound(contexto,{inicioHeuristico:false,limiteNodos:1e6,limiteTiempoMs:10000});
  assert.equal(sol.estado,'completa');
  assert.ok(oraculo.evaluadas>0);
  assert.ok(oraculo.frente.length>=1);
  const vectores=soluciones=>soluciones.map(x=>x.objetivos.join(',')).sort();
  assert.deepEqual(vectores(sol.frente),vectores(oraculo.frente));
  for(const s of sol.frente)assert.deepEqual(validarRuta(contexto,s.ruta),s.objetivos);
  console.log('Oráculo: '+oraculo.evaluadas+' rutas factibles; '+sol.frente.length+' vectores no dominados.');
});
test('Límite de búsqueda no se presenta como óptimo',()=>{
  const contexto=preparar(pequeno());
  const sol=branchAndBound(contexto,{limiteNodos:1,inicioHeuristico:false});
  assert.equal(sol.estado,'limite_nodos');
  assert.equal(sol.demostrado,false);
});
test('Heurísticas reproducibles y rutas válidas',()=>{
  const contexto=preparar(pequeno());
  for(const solve of [heuristicaGeometrica,simulatedAnnealing]){
    const a=solve(contexto,{semilla:123,iteraciones:25});
    const b=solve(contexto,{semilla:123,iteraciones:25});
    assert.ok(a.frente.length);
    assert.deepEqual(a,b);
    for(const s of a.frente)assert.deepEqual(validarRuta(contexto,s.ruta),s.objetivos);
  }
});

test('Frente exacto con varios objetivos enfrentados',()=>{
  const nodos=[{id:'H',tipo:'hub',coordenadas:[0,0]},
    {id:'A',tipo:'entrega',coordenadas:[4,0]},{id:'B',tipo:'entrega',coordenadas:[4,4]},
    {id:'C',tipo:'entrega',coordenadas:[0,4]}];
  const aristas=[];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(i!==j){
    const ida=(j-i+4)%4===1,reverse=(i-j+4)%4===1;
    aristas.push({origen:nodos[i].id,destino:nodos[j].id,trayectoria:[nodos[i].coordenadas,nodos[j].coordenadas],
      w:ida?[10,90,10]:reverse?[90,10,10]:[60,60,10]});
  }
  const contexto=preparar({id:'tradeoff',nodos,aristas,zonasNoFly:[],capacidadBateria:100});
  const oraculo=exhaustivo(contexto);
  const sol=branchAndBound(contexto,{inicioHeuristico:false,limiteNodos:1e6});
  assert.equal(sol.estado,'completa');
  assert.ok(oraculo.frente.length>=2);
  assert.deepEqual(sol.frente.map(x=>x.objetivos.join(',')).sort(),
    oraculo.frente.map(x=>x.objetivos.join(',')).sort());
});


test('Hipervolumen 3D: cubo, unión con solapamiento y vacío',()=>{
  assert.equal(hipervolumen([[0,0,0]],[1,1,1]),1);
  assert.equal(hipervolumen([[0,.5,.5],[.5,0,.5]],[1,1,1]),.375);
  assert.equal(hipervolumen([]),0);
});
test('Diversidad: un punto, extremos y desviación típica muestral',()=>{
  assert.equal(diversidad([[0,0,0]]),0);
  assert.ok(Math.abs(diversidad([[0,0,0],[1,1,1]])-Math.sqrt(3))<1e-10);
  assert.equal(desviacionTipica([1,2,3]),1);
});
