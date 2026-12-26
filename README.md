# ¡ATRAPADO! — Christmas Protocol

Juego 3D de terror navideño y sigilo en una alcaldía ficticia de Santa Cruz. El objetivo es registrar tres pruebas y escapar mientras un villano patrulla, escucha, busca y persigue. Al registrar la tercera prueba, el villano intenta custodiar la salida.

## Ejecutar

Requiere Node.js 20.12 o posterior.

```powershell
npm install
node build.mjs
node build-preview.mjs
node server.mjs
```

Abrir http://localhost:3000 para jugar y http://localhost:3000/preview para explorar la ambientación. En el visor se puede girar, hacer zoom, seleccionar zona y cambiar entre noche y alerta.

También se puede abrir index.html o preview.html directamente. En ese modo se utilizan figuras provisionales y el director local. Para cargar GLB externos o usar la API, iniciar el servidor.

## Controles

- WASD mueve y el mouse controla la cámara. Si el navegador bloquea la captura, arrastrá para mirar o usá las flechas.
- E registra pruebas, entra o sale de armarios y activa la salida con 3/3.
- C agacha, Shift corre, R alterna la carrera y F enciende o apaga la linterna.
- Q activa el camuflaje durante 2,5 segundos, con 22 segundos de recarga.
- V muestra u oculta el campo visual de prueba.
- Esc abre el menú de pausa.

## OpenAI

Configurar una clave válida en el entorno del servidor o en un archivo .env local.

```powershell
$env:OPENAI_API_KEY = "TU_CLAVE"
$env:OPENAI_MODEL = "gpt-6-luna"
node server.mjs
```

El modelo debe estar habilitado para la cuenta. Podés cambiar OPENAI_MODEL por un modelo disponible en tu cuenta. Las llamadas pueden generar cargos. Si no hay clave o falla la respuesta, el director local mantiene la partida. El director recibe observaciones por sala y propone búsqueda o patrulla; el movimiento y las colisiones se calculan en el juego. El indicador OPENAI aparece tras una respuesta válida.

## Modelos

El servidor sirve los GLB de assets/. Consultar assets/manifest.json y assets/README.md para nombres, dimensiones y prompts. Los modelos prioritarios son modulo-recepcion.glb y villano.glb. escritorio.glb y regalo.glb son opcionales. Si no están, las figuras provisionales se mantienen. La creación y exportación de Tripo se realizan por separado.

## Pruebas

```powershell
node qa-world.cjs
node --test tests/director.test.mjs
```

Estas pruebas cubren conectividad del mapa, decisiones locales, respuestas simuladas y servicio HTTP. Probar además una partida completa en navegador y verificar la API real y los GLB exportados cuando estén disponibles.

## Archivos

- game.js y template.html contienen el juego y su interfaz.
- art-scene.js contiene los detalles visuales de la alcaldía.
- director.js y server.mjs implementan el director y servidor local.
- preview-entry.js y preview-template.html son el visor conceptual.
- build.mjs y build-preview.mjs reconstruyen los HTML.
