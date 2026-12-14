
import fs from 'node:fs';
import path from 'node:path';
const colores={bb:'#1f4e79',geo:'#d97706',sa:'#21835b'};
const nombres={bb:'Branch and Bound',geo:'Geométrica',sa:'Recocido simulado'};
const metodos=['bb','geo','sa'], tamanos=[10,15,20,25];
const w=780,h=440,izquierda=92,derecha=750,arriba=62,abajo=342;
const x=n=>izquierda+((n-10)/15)*(derecha-izquierda);
const texto=(x,y,s,extra='')=>`<text x="${x}" y="${y}" ${extra}>${s}</text>`;
const linea=(x1,y1,x2,y2,stroke='#cbd5e1',extra='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${extra}/>`;
function plantilla(titulo,cuerpo,etiqueta){
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
  <title>${titulo}</title><rect width="100%" height="100%" fill="white"/>
  <g font-family="Arial,sans-serif" fill="#243548" font-size="15">
  ${texto(w/2,30,titulo,'font-size="21" font-weight="bold" text-anchor="middle"')}
  ${cuerpo}${linea(izquierda,arriba,izquierda,abajo,'#475569')}${linea(izquierda,abajo,derecha,abajo,'#475569')}
  ${tamanos.map(n=>texto(x(n),abajo+23,n,'text-anchor="middle"')).join('')}
  ${texto(w/2,abajo+48,'Número de destinos (N)','text-anchor="middle"')}
  ${texto(22,202,etiqueta,'text-anchor="middle" transform="rotate(-90 22 202)"')}
  ${metodos.map((m,i)=>linea(110+215*i,411,134+215*i,411,colores[m],'stroke-width="4"')+texto(142+215*i,416,nombres[m])).join('')}
  </g></svg>`;
}
function grafica(filas,{clave,claveDesviacion,titulo,etiqueta,log=false,superior=null}){
  let minimo,maximo,marcas;
  if(log){
    minimo=Math.floor(Math.log10(Math.min(...filas.map(r=>Math.max(.001,r[clave]-r[claveDesviacion])))));
    maximo=Math.ceil(Math.log10(Math.max(...filas.map(r=>r[clave]+r[claveDesviacion]))));
    if(maximo===minimo)maximo++;
    marcas=Array.from({length:maximo-minimo+1},(_,i)=>10**(minimo+i));
  }else{
    minimo=0;maximo=superior??Math.max(.25,Math.ceil(Math.max(...filas.map(r=>r[clave]+r[claveDesviacion]))*4)/4);
    marcas=Array.from({length:5},(_,i)=>i*maximo/4);
  }
  const y=v=>abajo-((log?Math.log10(Math.max(10**minimo,v)):v)-minimo)/(maximo-minimo)*(abajo-arriba);
  let cuerpo=marcas.map(t=>linea(izquierda,y(t),derecha,y(t))+
    texto(izquierda-10,y(t)+5,log?t:Number(t.toFixed(2)),'text-anchor="end"')).join('');
  for(const metodo of metodos){
    const datos=filas.filter(r=>r.algoritmo===metodo).sort((a,b)=>a.n-b.n);
    cuerpo+=`<polyline points="${datos.map(r=>`${x(r.n)},${y(r[clave])}`).join(' ')}" fill="none" stroke="${colores[metodo]}" stroke-width="2.5"/>`;
    for(const r of datos){
      const a=y(Math.max(log?10**minimo:0,r[clave]-r[claveDesviacion])),b=y(Math.min(log?10**maximo:maximo,r[clave]+r[claveDesviacion]));
      cuerpo+=linea(x(r.n),a,x(r.n),b,colores[metodo],'stroke-width="1.5"')+
        linea(x(r.n)-5,a,x(r.n)+5,a,colores[metodo])+linea(x(r.n)-5,b,x(r.n)+5,b,colores[metodo])+
        `<circle cx="${x(r.n)}" cy="${y(r[clave])}" r="5" fill="${colores[metodo]}"/>`;
    }
  }
  return plantilla(titulo,cuerpo,etiqueta);
}
export function escribirGraficas(filas,directorio){
  fs.mkdirSync(directorio,{recursive:true});
  for(const [nombre,opciones] of [
    ['tiempo',{clave:'tiempoMedio',claveDesviacion:'desviacionTiempo',titulo:'Tiempo medio por instancia',etiqueta:'Tiempo (ms, escala log)',log:true}],
    ['hipervolumen',{clave:'hipervolumenMedio',claveDesviacion:'desviacionHipervolumen',titulo:'Hipervolumen dominado medio',etiqueta:'HV normalizado',superior:1}],
    ['diversidad',{clave:'diversidadMedia',claveDesviacion:'desviacionDiversidad',titulo:'Diversidad media de la frontera',etiqueta:'Distancia media normalizada'}]
  ])fs.writeFileSync(path.join(directorio,nombre+'.svg'),grafica(filas,opciones));
}
