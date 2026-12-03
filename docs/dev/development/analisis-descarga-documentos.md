# Descarga de los documentos de IA

La interpretación sigue guardando Markdown, Word y PDF en `Harukoia/documentacion/` del disco del host. Esos archivos no entran al commit.

Quien es host desde el navegador no tiene ese disco. La respuesta de `POST /interpretacion` y de `POST /interpretacion/convertir` incluye, además de las rutas, los bytes de cada archivo que sí se escribió. La web del host abre una ventana flotante con un botón de descarga por archivo. El navegador guarda el archivo en la computadora de esa persona.

Formatos de hoy: markdown, word, pdf. Un formato nuevo es otro valor de `formato` en el mismo arreglo, no otra respuesta.
