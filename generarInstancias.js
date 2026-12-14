import {fileURLToPath} from 'node:url';
import {generadorAleatorio} from './comun/rutas.js';
import {distancia, puntoEnPoligono, esquinasExteriores} from './comun/geometria.js';
import {construirAristasVisibilidad} from './comun/geometria.js';
import fs from 'node:fs';
import path from 'node:path';
const raiz=path.dirname(fileURLToPath(import.meta.url));
const zonasNoFly=[
  [[25,20],[38,20],[38,41],[25,41]],
  [[57,10],[76,10],[76,28],[57,28]],
  [[45,54],[64,54],[64,70],[45,70]]
];
const zonasSensibles=[
  {id:'SEN1',coordenadas:[18,75],sigma:16,peso:1.6},
  {id:'SEN2',coordenadas:[79,76],sigma:15,peso:2.1},
  {id:'SEN3',coordenadas:[52,42],sigma:12,peso:1.3}
];
const fijos=[
  {id:'H',tipo:'hub',coordenadas:[6,6]},
  {id:'R1',tipo:'estacion',coordenadas:[15,50]},
  {id:'R2',tipo:'estacion',coordenadas:[88,55]},
  {id:'R3',tipo:'estacion',coordenadas:[55,91]}
];
const aleatorio=generadorAleatorio(20261213), entregas=[];
while(entregas.length<25){
  const coordenadas=[Math.round((5+90*aleatorio())*10)/10,Math.round((5+90*aleatorio())*10)/10];
  if(zonasNoFly.some(p=>puntoEnPoligono(coordenadas,esquinasExteriores(p,2))))continue;
  if([...fijos,...entregas].some(p=>distancia(coordenadas,p.coordenadas)<3))continue;
  entregas.push({id:'D'+(entregas.length+1),tipo:'entrega',coordenadas});
}
fs.mkdirSync(path.join(raiz,'instancias'),{recursive:true});
for(const n of [10,15,20,25]){
  const instancia={id:'city_'+n,semilla:20261213,capacidadBateria:1600,separacion:0.6,
    unidades:{distancia:'centesimas de unidad de mapa',riesgo:'centesimas de indice sintetico',energia:'unidades enteras'},
    nodos:[fijos[0],...entregas.slice(0,n),...fijos.slice(1)],
    zonasNoFly,zonasSensibles};
  instancia.aristas=construirAristasVisibilidad(instancia);
  fs.writeFileSync(path.join(raiz,'instancias',`instancia_${n}.json`),JSON.stringify(instancia,null,2)+'\n');
  console.log(`${n} destinos, ${instancia.aristas.length} aristas dirigidas`);
}
