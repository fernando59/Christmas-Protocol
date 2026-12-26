# Modelos de Tripo

Los cinco modelos se generaron con Tripo Studio MCP y se exportaron como GLB con texturas. Los identificadores y resultados están en manifest.json.

## Archivos

- modulo-recepcion.glb — mostrador decorativo.
- villano.glb — personaje perseguidor.
- escritorio.glb — escritorio reutilizable.
- regalo.glb — objeto de investigación.
- protagonista.glb — fiscalizador con camisa blanca, jeans y gorro de Santa.

## Verificación e integración

Se verificaron la cabecera glTF 2, la longitud declarada y los metadatos de escena de cada archivo. Las dimensiones XYZ del manifiesto se calcularon a partir de los límites de los accesores y las transformaciones de escena. Son unidades de la escena exportada.

Los archivos requieren soporte para EXT_meshopt_compression y KHR_mesh_quantization. La orientación frontal y el aspecto final requieren revisión visual en el visor. Ajustar la escala de los personajes al integrarlos. La altura visual prevista del villano es aproximadamente 1,9 m.

El mostrador es decorativo. Colocarlo junto a una pared sin bloquear rutas. Conservar los objetos geométricos provisionales si un modelo no carga.