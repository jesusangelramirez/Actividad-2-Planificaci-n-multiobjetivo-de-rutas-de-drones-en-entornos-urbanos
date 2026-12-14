import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const raiz=path.dirname(fileURLToPath(import.meta.url));
const tamanos=[10,15,20,25], metodos=['bb','geo','sa'];
const semillas=[101,202,303,404,505];
const parametros={limiteNodos:300000,limiteTiempoMs:3500,iteraciones:700};
const resultados=[];
const metadatos={fecha:new Date().toISOString(),node:process.version,platform:process.platform,
  release:os.release(),arch:process.arch,cpu:os.cpus()[0]?.model??'unknown',
  nucleosLogicosVisibles:os.cpus().length,availableParallelism:os.availableParallelism(),
  semillas,parametros,semillaInstancia:20261213,
  definicionTiempo:'Preparación y resolución; excluye arranque, lectura JSON, validación final y serialización.',
  definicionMemoria:process.platform==='linux'?'VmHWM de /proc/self/status, KiB; proceso independiente hasta acabar resolución.':
    'process.resourceUsage().maxRSS; proceso independiente (consultar unidades de la plataforma).',
  metodologia:'Un proceso Node por réplica, ejecuciones secuenciales; orden de métodos rotado por réplica.'};
fs.mkdirSync(path.join(raiz,'resultados'),{recursive:true});
for(const n of tamanos)for(let rep=0;rep<semillas.length;rep++){
  const orden=[...metodos.slice(rep%3),...metodos.slice(0,rep%3)];
  for(const algoritmo of orden){
    const configuracion={...parametros,semilla:semillas[rep]};
    const hijo=spawnSync(process.execPath,['principal.js',`instancias/instancia_${n}.json`,
      algoritmo,JSON.stringify(configuracion)],{cwd:raiz,encoding:'utf8',timeout:20000,maxBuffer:32*1024*1024});
    if(hijo.status!==0||hijo.error){
      resultados.push({n,algoritmo,replica:rep+1,semilla:semillas[rep],estado:'error',
        error:String(hijo.error??hijo.stderr??hijo.status)});
      console.error(n,algoritmo,'ERROR',hijo.error??hijo.stderr);
    }else{
      const datos=JSON.parse(hijo.stdout);resultados.push({...datos,replica:rep+1});
      console.log(`${n} ${algoritmo} réplica ${rep+1}: ${datos.tiempoMs.toFixed(2)} ms, ${datos.frente.length} puntos, ${datos.estado}`);
    }
    // Guardar incluso si se interrumpe el experimento.
    fs.writeFileSync(path.join(raiz,'resultados','bruto.json'),JSON.stringify({metadatos,resultados},null,2)+'\n');
  }
}
if(resultados.some(r=>r.estado==='error'))process.exitCode=1;
