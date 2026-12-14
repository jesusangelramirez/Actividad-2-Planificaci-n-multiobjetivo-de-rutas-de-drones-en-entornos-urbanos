import {fileURLToPath, pathToFileURL} from 'node:url';
import {crearFrente, agregarPareto, media, desviacionTipica, hipervolumen, diversidad} from './comun/pareto.js';
import {escribirGraficas} from './graficas.js';
import fs from 'node:fs';
import path from 'node:path';
const raiz=path.dirname(fileURLToPath(import.meta.url));

export function resumir(bruto){
  const resumen=[],replicas=[],normalizaciones=[];
  const tamanos=[...new Set(bruto.resultados.map(x=>x.n))].sort((a,b)=>a-b);
  for(const n of tamanos){
    const filas=bruto.resultados.filter(x=>x.n===n&&x.estado!=='error');
    const objetivos=filas.flatMap(r=>r.frente.map(s=>s.objetivos));
    if(!objetivos.length)throw new Error('No hay soluciones para N='+n);
    const min=[0,1,2].map(k=>Math.min(...objetivos.map(x=>x[k])));
    const max=[0,1,2].map(k=>Math.max(...objetivos.map(x=>x[k])));
    const escala=max.map((x,k)=>x-min[k]||1);
    const referencia=[1.1,1.1,1.1];
    const normalizar=objetivos=>objetivos.map((x,k)=>(x-min[k])/escala[k]);
    normalizaciones.push({n,min,max,escala,referencia});
    for(const algoritmo of ['bb','geo','sa']){
      const ejecuciones=filas.filter(x=>x.algoritmo===algoritmo);
      const union=crearFrente();
      const evaluadas=ejecuciones.map(r=>{
        for(const s of r.frente)agregarPareto(union, s);
        const puntosNormalizados=r.frente.map(s=>normalizar(s.objetivos));
        const metrica={n,algoritmo,replica:r.replica,semilla:r.semilla,tiempoMs:r.tiempoMs,
          preparacionMs:r.preparacionMs,resolucionMs:r.resolucionMs,picoMiB:r.picoRssKiB/1024,
          estado:r.estado,demostrado:r.demostrado??false,tamanoFrente:puntosNormalizados.length,
          hv:hipervolumen(puntosNormalizados,referencia),diversidad:diversidad(puntosNormalizados),
          distanciaMinima:puntosNormalizados.length?Math.min(...r.frente.map(x=>x.objetivos[0]))/100:null,
          riesgoMinimo:puntosNormalizados.length?Math.min(...r.frente.map(x=>x.objetivos[1]))/100:null,
          recargasMinimas:puntosNormalizados.length?Math.min(...r.frente.map(x=>x.objetivos[2])):null};
        replicas.push(metrica);return metrica;
      });
      const valores=k=>evaluadas.map(r=>r[k]).filter(Number.isFinite);
      const puntosNormalizados=union.map(s=>normalizar(s.objetivos));
      const rango=k=>union.length?
        [Math.min(...union.map(x=>x.objetivos[k])),Math.max(...union.map(x=>x.objetivos[k]))]:null;
      resumen.push({n,algoritmo,replicas:ejecuciones.length,
        factibles:ejecuciones.filter(x=>x.frente.length).length,completa:ejecuciones.filter(x=>x.demostrado).length,
        recuentoEstados:Object.fromEntries([...new Set(ejecuciones.map(r=>r.estado))].map(s=>[s,ejecuciones.filter(r=>r.estado===s).length])),
        tiempoMedio:media(valores('tiempoMs')),desviacionTiempo:desviacionTipica(valores('tiempoMs')),
        picoMedio:media(valores('picoMiB')),picoMaximo:Math.max(...valores('picoMiB')),
        hipervolumenMedio:media(valores('hv')),desviacionHipervolumen:desviacionTipica(valores('hv')),
        diversidadMedia:media(valores('diversidad')),desviacionDiversidad:desviacionTipica(valores('diversidad')),
        frenteMedio:media(valores('tamanoFrente')),desviacionFrente:desviacionTipica(valores('tamanoFrente')),
        tamanoUnion:puntosNormalizados.length,hipervolumenUnion:hipervolumen(puntosNormalizados,referencia),diversidadUnion:diversidad(puntosNormalizados),
        rangoDistancia:rango(0)?.map(x=>x/100)??null,rangoRiesgo:rango(1)?.map(x=>x/100)??null,
        rangoRecargas:rango(2),frente:union});
    }
  }
  return {metadatos:bruto.metadatos,normalizaciones,resumen,replicas};
}
function escribirCSV(archivo,filas,keys){
  const formatear=x=>x==null?'':typeof x==='number'?String(x):'"'+String(x).replaceAll('"','""')+'"';
  fs.writeFileSync(archivo,keys.join(',')+'\n'+filas.map(r=>keys.map(k=>formatear(r[k])).join(',')).join('\n')+'\n');
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const bruto=JSON.parse(fs.readFileSync(path.join(raiz,'resultados','bruto.json'),'utf8'));
  const informe=resumir(bruto);
  fs.writeFileSync(path.join(raiz,'resultados','metricas.json'),JSON.stringify(informe,null,2)+'\n');
  escribirCSV(path.join(raiz,'resultados','resumen.csv'),informe.resumen,
    ['n','algoritmo','replicas','factibles','completa','tiempoMedio','desviacionTiempo','picoMedio','picoMaximo','hipervolumenMedio','desviacionHipervolumen',
     'diversidadMedia','desviacionDiversidad','frenteMedio','desviacionFrente','tamanoUnion','hipervolumenUnion','diversidadUnion']);
  escribirCSV(path.join(raiz,'resultados','replicas.csv'),informe.replicas,
    ['n','algoritmo','replica','semilla','tiempoMs','preparacionMs','resolucionMs','picoMiB','estado','demostrado',
     'tamanoFrente','hv','diversidad','distanciaMinima','riesgoMinimo','recargasMinimas']);
  escribirGraficas(informe.resumen,path.join(raiz,'resultados','graficas'));
  console.table(informe.resumen.map(r=>({N:r.n,algoritmo:r.algoritmo,
    ms:r.tiempoMedio?.toFixed(2),MiB:r.picoMaximo.toFixed(2),HV:r.hipervolumenMedio?.toFixed(4),
    diversidad:r.diversidadMedia?.toFixed(4),puntos:r.tamanoUnion,completa:r.completa})));
}
