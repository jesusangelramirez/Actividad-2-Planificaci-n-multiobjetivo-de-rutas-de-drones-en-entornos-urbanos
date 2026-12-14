import {puntoEnPoligono, trayectoriaVisible, distancia} from './geometria.js';
import {construirAristasVisibilidad} from '../comun/geometria.js';

const fallar=msg=>{throw new Error(msg);};
const esPunto=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const mismoPunto=(a,b)=>distancia(a,b)<1e-8;

export function preparar(instancia) {
  if(!Array.isArray(instancia.nodos)||!Array.isArray(instancia.zonasNoFly))fallar('Faltan nodos/zonasNoFly');
  const nodos=[...instancia.nodos.filter(x=>x.tipo==='hub'),
    ...instancia.nodos.filter(x=>x.tipo==='entrega'),
    ...instancia.nodos.filter(x=>x.tipo==='estacion')];
  if(nodos.length!==instancia.nodos.length || nodos.filter(x=>x.tipo==='hub').length!==1)
    fallar('Debe existir exactamente un hub y tipos válidos');
  if(new Set(nodos.map(x=>x.id)).size!==nodos.length)fallar('ID repetido');
  const n=nodos.filter(x=>x.tipo==='entrega').length;
  const s=n+1, capacidad=instancia.capacidadBateria;
  if(n<1||n>25)fallar('Se admiten de 1 a 25 destinos');
  if(!Number.isSafeInteger(capacidad)||capacidad<=0)fallar('Capacidad de batería inválida');
  if(nodos.length-s>4)fallar('Se admiten hasta 4 estaciones (enumeración de cadenas)');
  for(const p of instancia.zonasNoFly){
    if(!Array.isArray(p)||p.length<3||!p.every(esPunto))fallar('Polígono inválido');
  }
  for(const nodo of nodos){
    if(!esPunto(nodo.coordenadas)||instancia.zonasNoFly.some(p=>puntoEnPoligono(nodo.coordenadas,p)))fallar('Nodo en zona no-fly o inválido');
  }
  const identificadores=new Map(nodos.map((x,i)=>[x.id,i]));
  const aristas=instancia.aristas??construirAristasVisibilidad(instancia);
  if(!Array.isArray(aristas))fallar('Aristas inválidas');
  const matrizAristas=Array.from({length:nodos.length},()=>Array(nodos.length).fill(null));
  for(const a of aristas){
    const i=identificadores.get(a.origen),j=identificadores.get(a.destino);
    if(i===undefined||j===undefined||i===j||matrizAristas[i][j])fallar('Arista inválida o duplicada');
    if(!Array.isArray(a.w)||a.w.length!==3||!a.w.every(Number.isSafeInteger)||
       a.w[0]<=0||a.w[1]<0||a.w[2]<=0)fallar('Pesos inválidos');
    if(!Array.isArray(a.trayectoria)||a.trayectoria.length<2||!a.trayectoria.every(esPunto)||
       !mismoPunto(a.trayectoria[0],nodos[i].coordenadas)||!mismoPunto(a.trayectoria.at(-1),nodos[j].coordenadas)||
       !trayectoriaVisible(a.trayectoria,instancia.zonasNoFly))fallar('Trayectoria no válida: '+a.origen+' -> '+a.destino);
    matrizAristas[i][j]={distancia:a.w[0],riesgo:a.w[1],energia:a.w[2],trayectoria:a.trayectoria};
  }
  const estaciones=Array.from({length:nodos.length-s},(_,i)=>s+i);
  // Opciones de transición entre visitas obligatorias: directa o vía estaciones
  // distintas. Repetir una estación sin efectuar entrega no mejora un objetivo:
  // la batería ya estaba llena y los costes son no negativos.
  const opciones=Array.from({length:s},()=>Array.from({length:s},()=>[]));
  for(let i=0;i<s;i++)for(let j=0;j<s;j++)if(i!==j){
    const lista=opciones[i][j];
    const directa=matrizAristas[i][j];
    if(directa&&directa.energia<=capacidad)lista.push({distancia:directa.distancia,riesgo:directa.riesgo,recargas:0,energia:directa.energia,
      primero:directa.energia,ultimo:directa.energia,mediante:[]});
    function extender(u,mediante,d,r,e,primero){
      if(mediante.length){
        const arista=matrizAristas[u][j];
        if(arista&&arista.energia<=capacidad)lista.push({distancia:d+arista.distancia,riesgo:r+arista.riesgo,recargas:mediante.length,energia:e+arista.energia,
          primero,ultimo:arista.energia,mediante:mediante.slice()});
      }
      for(const estacion of estaciones)if(!mediante.includes(estacion)){
        const arista=matrizAristas[u][estacion];
        if(arista&&arista.energia<=capacidad)extender(estacion,[...mediante,estacion],d+arista.distancia,r+arista.riesgo,
          e+arista.energia,mediante.length?primero:arista.energia);
      }
    }
    extender(i,[],0,0,0,0);
    // Elimina cadenas de recarga dominadas conservando cualquier vector óptimo.
    // Una cadena que exige menos batería al inicio y deja más al final es mejor.
    opciones[i][j]=lista.filter((o,k)=>o.recargas===0||!lista.some((a,h)=>h!==k&&a.recargas>0&&
      a.distancia<=o.distancia&&a.riesgo<=o.riesgo&&a.recargas<=o.recargas&&a.primero<=o.primero&&a.ultimo<=o.ultimo&&
      (a.distancia<o.distancia||a.riesgo<o.riesgo||a.recargas<o.recargas||a.primero<o.primero||a.ultimo<o.ultimo||h<k)));
  }
  return {instancia,n,s,capacidad,nodos,matrizAristas,opciones,estaciones,identificadores};
}

export function bateriaRestante(contexto,bateria,opcion) {
  if(bateria<opcion.primero)return -1;
  return opcion.recargas===0?bateria-opcion.energia:contexto.capacidad-opcion.ultimo;
}

// Comprobación independiente de la salida: orden de visitas, batería y geometría.
// Recalcula los objetivos desde las aristas, no desde las etiquetas del algoritmo.
export function validarRuta(contexto,ruta){
  if(!Array.isArray(ruta)||ruta.length<3||ruta[0]!==0||ruta.at(-1)!==0)
    fallar('La ruta debe partir y terminar en el hub');
  const visitados=new Set();
  let bateria=contexto.capacidad,d=0,r=0,c=0;
  for(let k=1;k<ruta.length;k++){
    const u=ruta[k-1],v=ruta[k];
    if(!Number.isInteger(v)||v<0||v>=contexto.nodos.length||!contexto.matrizAristas[u]?.[v])fallar('Arista inexistente');
    if(v===0&&k!==ruta.length-1)fallar('Hub intermedio no permitido');
    if(v>0&&v<contexto.s){if(visitados.has(v))fallar('Destino repetido');visitados.add(v);}
    const arista=contexto.matrizAristas[u][v];
    if(!trayectoriaVisible(arista.trayectoria,contexto.instancia.zonasNoFly))fallar('Cruce de zona no-fly');
    bateria-=arista.energia;
    if(bateria<0)fallar('Batería agotada');
    d+=arista.distancia;r+=arista.riesgo;
    if(v>=contexto.s){c++;bateria=contexto.capacidad;}
  }
  if(visitados.size!==contexto.n)fallar('Faltan entregas');
  return [d,r,c];
}


export const ponderaciones=[
  [1,.005,.01],[.005,1,.01],[.01,.01,1],
  [.72,.28,.18],[.28,.72,.18],[.5,.5,.5],[.30,.15,1]
];
// Escala fija de las sumas ponderadas; Pareto usa los enteros originales.
export function costePonderado(objetivos,w){
  return w[0]*objetivos[0]/10000+w[1]*objetivos[1]/10000+w[2]*objetivos[2];
}
export function costeLocal(opcion,w){
  return costePonderado([opcion.distancia,opcion.riesgo,opcion.recargas],w);
}
// Para un orden fijo, elige una cadena de recargas factible mediante etiquetas
// (batería, coste escalar). Más batería y menor coste dominan para este orden.
// No pretende obtener el frente multiobjetivo completo de ese orden.
export function decodificarOrden(contexto,orden,w){
  let etiquetas=[{bateria:contexto.capacidad,distancia:0,riesgo:0,recargas:0,coste:0,ruta:[0]}];
  let origen=0;
  for(const nodo of [...orden,0]){
    const candidatos=[];
    for(const etiqueta of etiquetas)for(const opcion of contexto.opciones[origen][nodo]){
      const bateria=bateriaRestante(contexto,etiqueta.bateria,opcion);
      if(bateria<0)continue;
      candidatos.push({bateria,distancia:etiqueta.distancia+opcion.distancia,riesgo:etiqueta.riesgo+opcion.riesgo,recargas:etiqueta.recargas+opcion.recargas,
        coste:etiqueta.coste+costeLocal(opcion,w),ruta:[...etiqueta.ruta,...opcion.mediante,nodo]});
    }
    if(!candidatos.length)return null;
    candidatos.sort((a,b)=>b.bateria-a.bateria||a.coste-b.coste);
    etiquetas=[];
    let mejor=Infinity;
    for(const etiqueta of candidatos){
      if(etiqueta.coste<mejor){
        etiquetas.push(etiqueta);mejor=etiqueta.coste;
      }
    }
    origen=nodo;
  }
  const ultimo=etiquetas.reduce((a,b)=>a.coste<=b.coste?a:b);
  return {objetivos:[ultimo.distancia,ultimo.riesgo,ultimo.recargas],ruta:ultimo.ruta,orden:orden.slice(),costeEscalar:ultimo.coste};
}


// Mulberry32: generador reproducible para simulación, no criptográfico.
export function generadorAleatorio(semilla) {
  let a=semilla>>>0;
  return ()=>{
    a=(a+0x6D2B79F5)|0;
    let t=Math.imul(a^(a>>>15),1|a);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
export function barajar(a,aleatorio) {
  const b=a.slice();
  for(let i=b.length-1;i>0;i--){
    const j=Math.floor(aleatorio()*(i+1));[b[i],b[j]]=[b[j],b[i]];
  }
  return b;
}
