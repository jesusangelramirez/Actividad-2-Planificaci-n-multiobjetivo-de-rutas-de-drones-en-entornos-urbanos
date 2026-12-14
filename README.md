# Actividad 2 — Planificación multiobjetivo de rutas de drones

Proyecto de Diseño Avanzado de Algoritmos en JavaScript (Node.js >= 20).
Compara ramificación y poda, heurística geométrica y recocido simulado sobre
cuatro mapas sintéticos reproducibles.

## Ejecución

No requiere dependencias externas de JavaScript. Desde la raíz:

```bash
npm start
```

Este comando genera las instancias, ejecuta las pruebas, mide 60 réplicas
(4 tamaños × 3 algoritmos × 5 semillas) y crea los CSV, JSON y gráficas SVG.
El experimento se ejecuta secuencialmente y puede tardar más según el equipo.

Comandos individuales:

```bash
npm run generar
npm test
npm run resolver -- instancias/instancia_10.json todos
npm run resolver -- instancias/instancia_25.json bb
npm run resolver -- instancias/instancia_20.json geo
npm run resolver -- instancias/instancia_25.json sa
npm run experimentos
npm run metricas
```

Para configurar una ejecución individual (sintaxis de comillas de Bash):

```bash
node principal.js instancias/instancia_10.json bb '{"limiteNodos":1000000,"limiteTiempoMs":10000,"semilla":101}'
node principal.js instancias/instancia_25.json sa '{"iteraciones":1400,"semilla":101}'
```

`todos` en `principal.js` sirve para inspección, no para comparar memoria: ejecuta los
tres métodos en un proceso. `npm run experimentos` crea un proceso independiente
por réplica y es el comando que debe utilizarse para las mediciones.

## Estructura del proyecto

- `exact_bb/branchAndBound.js`: algoritmo recursivo de ramificación y poda.
- `geo_heuristic/geometrico.js`: construcción voraz sobre el grafo de visibilidad.
- `metaheuristic/simulatedAnnealing.js`: recocido simulado.
- `comun/geometria.js`: intersecciones, visibilidad, Dijkstra y pesos.
- `comun/rutas.js`: modelo, batería, selección de recargas y números aleatorios.
- `comun/pareto.js`: dominancia, frente, hipervolumen y diversidad.
- `instancias/`: cuatro JSON completos, generados con semilla fija.
- `principal.js`: lectura de una instancia, resolución y validación.
- `generarInstancias.js`, `experimentos.js`, `metricas.js`, `graficas.js`: experimentación.
- `pruebas.js`: pruebas automáticas.
- `resultados/`: se genera con `npm start`.

