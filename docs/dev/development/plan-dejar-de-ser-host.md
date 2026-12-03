# Plan: dejar de ser host

1. La entrega del token gana `soltar`. Después de soltar, la siguiente petición puede llevarse el rol.
2. `POST /dejar-de-ser-host` acepta el origen de la web y el token de la web del host, y suelta el rol. Sin eso responde 403.
3. En la barra, solo si el rol es host, el botón «Dejar de ser host» llama esa ruta, borra la credencial de la pestaña y vuelve al inicio.
4. Pruebas: soltar permite reclamar de nuevo; la ruta rechaza a quien no trae el token; la web manda el POST y no sigue si falla.
