# Plan: descarga de los documentos de IA

1. El host arma `archivos`: nombre, formato (`markdown` | `word` | `pdf`) y contenido en base64. El Markdown sale del texto ya generado. Word y PDF se leen del archivo recién escrito. Si Word o PDF no se generaron, el arreglo trae solo lo que existe.
2. La web, al recibir ese arreglo, muestra una ventana flotante encima de la pizarra con un botón por archivo. El botón descarga ese archivo en la computadora. Cerrar la herramienta de recorte no cierra la ventana.
3. Pruebas: la ruta devuelve los tres contenidos; la web reconoce el arreglo y arma el blob de descarga.
