import {performance} from 'node:perf_hooks';
import {crearFrente, agregarPareto, cubrePareto} from '../comun/pareto.js';
import {bateriaRestante} from '../comun/rutas.js';
import {heuristicaGeometrica} from '../geo_heuristic/geometrico.js';

// Cota inferior: sumamos los mínimos de entrada y salida de los destinos
// pendientes, sin exigir todavía que formen una ruta válida.
function crearCotas(contexto) {
  const minimos = contexto.opciones.map(fila => fila.map(opciones => [
    Math.min(...opciones.map(o => o.distancia)),
    Math.min(...opciones.map(o => o.riesgo)),
    Math.min(...opciones.map(o => o.energia))
  ]));
  const cache = new Map();

  return function cotaInferior(pendientes, ultimo, clave) {
    if (cache.has(clave)) return cache.get(clave);
    const origenes = [ultimo, ...pendientes];
    const destinos = [...pendientes, 0];
    const filas = origenes.map(() => [Infinity, Infinity, Infinity]);
    const columnas = destinos.map(() => [Infinity, Infinity, Infinity]);

    for (let i = 0; i < origenes.length; i++) {
      for (let j = 0; j < destinos.length; j++) {
        const origen = origenes[i];
        const destino = destinos[j];
        if (origen === destino || (i === 0 && destino === 0 && pendientes.length)) continue;
        for (let k = 0; k < 3; k++) {
          const minimo = minimos[origen][destino][k];
          filas[i][k] = Math.min(filas[i][k], minimo);
          columnas[j][k] = Math.min(columnas[j][k], minimo);
        }
      }
    }

    // Cada destino necesita una entrada y una salida. Usamos la mayor
    // de las dos cotas para cada peso: distancia, riesgo y energía.
    const cota = [0, 1, 2].map(k => Math.max(
      filas.reduce((suma, fila) => suma + fila[k], 0),
      columnas.reduce((suma, columna) => suma + columna[k], 0)
    ));
    if (cache.size < 100000) cache.set(clave, cota);
    return cota;
  };
}

export function branchAndBound(contexto, {
  semilla = 1, limiteNodos = 300000, limiteTiempoMs = 3500,
  inicioHeuristico = true
} = {}) {
  const inicio = performance.now();
  const inicial = inicioHeuristico ? heuristicaGeometrica(contexto, {semilla}).frente : [];
  const frente = crearFrente(inicial);
  const cotaInferior = crearCotas(contexto);
  const estados = new Map();
  const destinos = Array.from({length: contexto.n}, (_, i) => i + 1);
  let expandidos = 0, examinados = 0, podadosCota = 0, podadosEstado = 0, hojas = 0;
  let detener = null;

  // Orden de exploración: se prueban primero los tramos prometedores.
  // Esta puntuación solo ordena; NO se usa para eliminar soluciones.
  const puntuacion = opcion => opcion.distancia + 0.5 * opcion.riesgo + 5000 * opcion.recargas;
  const opcionesOrdenadas = contexto.opciones.map(fila => fila.map(opciones =>
    opciones.slice().sort((a, b) => puntuacion(a) - puntuacion(b))
  ));
  const candidatosOrdenados = contexto.opciones.map((fila, i) => destinos
    .filter(j => j !== i)
    .sort((a, b) => Math.min(...fila[a].map(puntuacion)) - Math.min(...fila[b].map(puntuacion)) || a - b)
  );

  function explorar(pendientes, ultimo, bateria, distancia, riesgo, recargas, ruta, orden) {
    if (detener) return;
    if (examinados >= limiteNodos) {
      detener = 'limite_nodos';
      return;
    }
    if (examinados % 256 === 0 && performance.now() - inicio >= limiteTiempoMs) {
      detener = 'limite_tiempo';
      return;
    }
    examinados++;

    // Caso base: no quedan entregas; solo falta regresar al hub.
    if (pendientes.length === 0) {
      expandidos++;
      for (const opcion of opcionesOrdenadas[ultimo][0]) {
        if (bateriaRestante(contexto, bateria, opcion) < 0) continue;
        hojas++;
        agregarPareto(frente, {
          objetivos: [distancia + opcion.distancia, riesgo + opcion.riesgo, recargas + opcion.recargas],
          ruta: [...ruta, ...opcion.mediante, 0],
          orden: orden.slice()
        });
      }
      return;
    }

    // Poda 1: ni siquiera una estimación optimista mejora el frente.
    // pendientes siempre conserva el orden original de los destinos.
    const clave = ultimo + ':' + pendientes.join(',');
    const [minDistancia, minRiesgo, minEnergia] = cotaInferior(pendientes, ultimo, clave);
    const minRecargas = Math.max(0, Math.ceil((minEnergia - bateria) / contexto.capacidad));
    const cota = [distancia + minDistancia, riesgo + minRiesgo, recargas + minRecargas];
    if (!cota.every(Number.isFinite) || cubrePareto(frente, cota)) {
      podadosCota++;
      return;
    }

    // Poda 2: ya llegamos a este mismo estado con costes menores o
    // iguales y al menos tanta batería disponible.
    const anteriores = estados.get(clave) ?? [];
    const actual = {bateria, distancia, riesgo, recargas};
    const mejorOIgual = (a, b) => a.bateria >= b.bateria &&
      a.distancia <= b.distancia && a.riesgo <= b.riesgo && a.recargas <= b.recargas;
    if (anteriores.some(a => mejorOIgual(a, actual))) {
      podadosEstado++;
      return;
    }
    estados.set(clave, [...anteriores.filter(a => !mejorOIgual(actual, a)), actual]);

    // Ramificación: elegir un destino pendiente y un tramo factible.
    expandidos++;
    for (const destino of candidatosOrdenados[ultimo]) {
      if (!pendientes.includes(destino)) continue;
      const restantes = pendientes.filter(j => j !== destino);
      for (const opcion of opcionesOrdenadas[ultimo][destino]) {
        const bateriaNueva = bateriaRestante(contexto, bateria, opcion);
        if (bateriaNueva < 0) continue;
        explorar(restantes, destino, bateriaNueva,
          distancia + opcion.distancia, riesgo + opcion.riesgo, recargas + opcion.recargas,
          [...ruta, ...opcion.mediante, destino], [...orden, destino]);
        if (detener) return;
      }
    }
  }

  explorar(destinos, 0, contexto.capacidad, 0, 0, 0, [0], []);
  return {
    frente, estado: detener ?? 'completa', demostrado: detener === null,
    expandidos, examinados, podadosCota, podadosEstado, hojas,
    tamanoInicial: inicial.length, clavesEstados: estados.size, limiteNodos, limiteTiempoMs
  };
}
