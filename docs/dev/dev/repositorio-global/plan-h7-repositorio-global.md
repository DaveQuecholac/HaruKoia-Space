# Plan de acción — H7 Sala en el servidor, y el alcance que falta

Rama: `dev/repositorio-global`.  
Análisis: [analisis-h7-repositorio-global.md](./analisis-h7-repositorio-global.md).

Ningún paso de abajo autoriza código. Cada uno espera un sí en el chat. Un hueco de la sección P1 bloquea el paso que lo nombra: se pregunta, no se rellena.

## Reglas

1. Una fase, verificar, parar.
2. El modo global es el mismo host y el mismo `publicar-en-git`. No hay un segundo publicador ni un segundo proceso de sala.
3. El orquestador no gana base de datos ni se vuelve el almacén del tablero.
4. La réplica no pasa por el relay. El diseño de buckets, JWT y de qué sube ya está cerrado (2026-11-17). F2 lo opera; no lo vuelve a diseñar.
5. Sin autenticación no se conecta un repositorio del equipo. El de prueba es uno que se acepte exponer con link.
6. Los pasos F1–F7 cierran la rama. H7 sola no cumple la v2 §8.

## Mapa

```text
P0   Esta carpeta
P1   Decisiones D-H7-1…6 — hecho
        │
P2   Imagen única, modo global, registro          H7-T1     hecho
P3   Clonado por identificador                    H7-T2     hecho
P4   Commit y push desde el servidor              H7-T3     hecho
P5   Interruptor nube o local                     H7-T4     hecho
P6   Rol de host en el servidor                   H7-T5     hecho
P7   Definition of done de H7                     hecho
        │
F1   space host en un checkout cualquiera                   hecho
F2   Réplica desplegada, una credencial por sala            hecho
F3   Historial en la web con el host apagado, y su estado   hecho
F4   Entrega a quien no estuvo, contra el remoto real      hecho
F5   Límite de autenticación, demostrado                   hecho
F6   Documento de IA y git                                  hecho: no hay commit (D-H7-6)
F7   Humo de la v2 §8 en Makino Hara
```

---

## P0 — Documentación — hecho

**Objetivo.** Dejar la épica y los pasos finales escritos antes de código.

**Archivos.** `README.md`, `analisis-h7-repositorio-global.md`, `plan-h7-repositorio-global.md` en `docs/dev/dev/repositorio-global/`. Enlace desde la fase 1 §10.

**Verificación.** `git branch --show-current` es `dev/repositorio-global`. Los tres archivos existen. La fase 1 apunta aquí.

**Parar.** Seguir en P1 no es código: es cerrar huecos en el chat.

---

## P1 — Decisiones — hecho (2026-12-02)

**Objetivo.** Cada hueco tiene respuesta en el chat y queda escrito en el análisis §6.

| # | Cómo quedó | Desbloquea |
|---|------------|------------|
| D-H7-1 | URL git en `GIT_REMOTE_URL` | P3 |
| D-H7-2 | `GIT_HTTP_USER` y `GIT_HTTP_PASSWORD`. Vacías en pruebas con remoto local. Insegura a propósito; no va a `docs/fijos/` | P3, P4 |
| D-H7-3 | Contenedor siempre encendido. El botón solo vuelve host | P2, P5 |
| D-H7-4 | El token de la web del host vuelve por el canal del orquestador, a esa pestaña | P5, P6 |
| D-H7-5 | Cuenta de identidad por checkout, archivo ignorado por git. `SALA_IDENTIDAD` es override | F1 |
| D-H7-6 | `Harukoia/documentacion/` no se comitea en esta rama | F6 |

**Verificación.** Las seis respuestas están en el chat de este cierre y en el análisis §6. No hay prueba de código: este paso no toca `apps/` ni `packages/`.

**Definition of done del paso.** Cumplido. Anotarlas no autoriza el código de P2.

**Parar.**

---

## P2 — Arranque en modo global y registro — H7-T1

**Decisiones.** D-H7-3 y D-H7-4. El código espera un sí. El contenedor ya está encendido; este paso no lo crea.

**Objetivo.** La misma imagen del `Dockerfile` (`APP=host`) arranca en modo global, abre la conexión saliente al orquestador y registra la sala. El modo usuario sigue arrancando con el checkout de la máquina.

**Superficie.** Proceso host. El orquestador solo si H-3 dice que él interviene en el arranque; si no, no se toca.

**Verificación.**

1. Modo usuario: el host de la laptop se registra como hoy.
2. Modo global: un contenedor de esa imagen se registra sin un checkout montado desde una laptop.
3. Reiniciar el orquestador: el contenedor vuelve a registrarse. El orquestador sigue sin base de datos.

**Definition of done.** Los dos modos salen de la misma imagen. La sala global aparece en el registro del orquestador.

**Estado.** Hecho (2026-12-02). `HOST_MODO=global` registra la sala sin checkout y vuelve a registrarse si el orquestador reinicia. `HOST_MODO=usuario` sin checkout no arranca. La imagen sigue siendo una: el `Dockerfile` no cambió, el modo es entorno. Pruebas: `src/sala-global` del host, y en pruebas entre procesos `arranque-global`, `arranque` y `host-y-orquestador`.

**Parar.**

---

## P3 — Clonado por identificador — H7-T2

**Decisiones.** D-H7-1 y D-H7-2. Después de P2.

**Objetivo.** Al arrancar en modo global, el contenedor clona el repositorio del identificador y la raíz de trabajo es ese toplevel git. Si el identificador no se puede clonar, no hay sala registrada.

**Superficie.** Módulo de sala global dentro del host. La publicación de H5 no se copia: cuando haya push, usará el toplevel que este paso dejó.

**Verificación.**

1. Identificador válido: existe el clon y `git rev-parse --show-toplevel` es ese clon.
2. Identificador inválido o credencial rechazada: el proceso no registra la sala y el log dice la causa.
3. El modo usuario no clona nada: sigue usando el checkout donde arrancó.

**Definition of done.** El contenedor global tiene el repositorio dentro. El modo usuario no cambió de copia de trabajo.

**Estado.** Hecho (2026-12-02). `HOST_MODO=global` clona `GIT_REMOTE_URL` en `data/repositorio` y esa ruta es `git rev-parse --show-toplevel`. Sin URL, con una URL que no existe, o con credencial rechazada, el proceso termina y el orquestador no registra la sala. El modo usuario ignora `GIT_REMOTE_URL`. Si el directorio ya es el clon de esa URL, se reutiliza. Pruebas: `src/sala-global` del host y `arranque-global` entre procesos.

**Parar.**

---

## P4 — Commit y push desde el servidor — H7-T3

**Después de** P3.

**Objetivo.** En la sala global, commitear y publicar escribe `Harukoia/Pizarra/…` en el clon y hace push al remoto de ese clon, por `publicar-en-git`. El remoto adelantado se integra como en H5.

**Verificación.**

1. Nadie tiene ese repositorio en su laptop. Tras publicar, el remoto tiene el commit con `tablero.json` y `documento.md`.
2. Un remoto adelantado en un archivo generado no deja el push a medias.
3. Un fallo de credencial o de remoto deja el estado fallido, con causa, y el reintento no pide volver a dibujar.

**Definition of done.** El commit de la pizarra global está en el remoto. El publicador es el de H5.

**Estado.** Hecho (2026-12-02). La sala global publica por `publicar` → `correrPublicacion` → `publicarEnGit`, sobre el clon de P3. En modo global, push y fetch llevan la misma cabecera Basic del clon, `GIT_TERMINAL_PROMPT=0` y `GIT_ASKPASS=/bin/false`, y no piden contraseña. Sin `user.name` en el contenedor, el autor del commit git es `HaruKoia <host@harukoia.local>`, salvo que el entorno ya traiga `GIT_AUTHOR_NAME` / `GIT_AUTHOR_EMAIL`. El modo usuario no recibe esa cabecera ni ese autor: su helper de credenciales sigue igual. Pruebas: `src/publicacion/git/git-global.test.ts` y `publicar-en-git.test.ts` en el host; entre procesos, `publicar-global` (remoto con los dos archivos, remoto adelantado en el generado, fallo de remoto con reintento del mismo commit) más `arranque-global` y `arranque`.

**Parar.**

---

## P5 — Interruptor nube o local — H7-T4

**Decisiones.** D-H7-3 y D-H7-4. Después de P2.

**Objetivo.** En la pantalla de volverse host hay un interruptor entre nube y host local. Al activarlo, esa persona obtiene el link de la sala. El modo local sigue pidiendo la invitación al host de la máquina, por loopback.

**Superficie.** Web, y el camino que H-4 haya fijado para entregar el link. `/invitacion` sigue sin atender peticiones que no sean de la propia máquina.

**Verificación.**

1. Local: sin host en la máquina, el mismo error de hoy. Con host, sale el link.
2. Nube: sale el link de la sala cuyo contenedor está en el servidor. La laptop no necesita el repositorio.
3. El token de host no viaja en la URL.

**Definition of done.** Los dos lados del interruptor producen un link que abre la sala correspondiente.

**Estado.** Hecho (2026-12-02). En la pantalla de volverse host hay un interruptor. «En esta máquina» sigue pidiendo `GET /invitacion` por loopback: sin host, el mismo error de antes. «En la nube» pregunta por `/relay/control` con `pedir-host-global`. El orquestador se lo pide a la única sala registrada con `modo: global` y le devuelve a esa pestaña la invitación y el token de la web del host. El link sigue siendo `/s/<sala>#<token de invitación>`. La segunda pestaña recibe `host-ya-reclamado`. Quien entra solo con el link es espectador; quien recibió el token entra como host. El botón no crea el contenedor. Pruebas: `tunel.test.ts` del orquestador, `pedir-host-global.test.ts` de la web, y entre procesos `interruptor-global` más `arranque-global` y `host-y-orquestador`.

**Parar.**

---

## P6 — Rol de host en el servidor — H7-T5

**Decisiones.** D-H7-4. Después de P5.

**Objetivo.** En la sala global, la pestaña que recibió el rol de host comitea y publica. Una pestaña que entró por el link de invitación dibuja, ve presencia e historial, y el servidor rechaza su commit y su push. Siguen siendo dos roles. No hay link privado ni contraseña.

**Verificación.**

1. El espectador no escribe en el repo ni en la réplica.
2. El host de esa sala sí publica.
3. Cambiar la invitación invalida el link anterior, como ya hace el orquestador.

**Definition of done.** El rol se valida en el proceso del servidor. El espectador no puede oficializar la versión.

**Estado.** Hecho (2026-12-02). El mismo `rolDelToken` y `atenderAccion` del host deciden en la sala global. La pestaña que recibió el token comitea y publica: el remoto queda con `tablero.json` y `documento.md`. Quien entra por el link dibuja, ve presencia e historial, y el servidor rechaza su `commitear` y su `publicar` con `rol-insuficiente`. Ese rechazo ocurre antes del manejador, así que no hay commit en la réplica ni archivos en el clon. Cambiar la invitación invalida el link anterior; el nuevo entra como espectador. No hay link privado ni contraseña. Prueba: `rol-en-sala-global` entre procesos.

**Parar.**

---

## P7 — Cierre de H7

**Después de** P2–P6.

**Objetivo.** Cumplir el definition of done de la fase 1 §10 y anotarlo en una evidencia de esta carpeta.

**Verificación.**

1. Una sala global comitea y el remoto recibe el archivo sin que los participantes tengan el clon.
2. La misma imagen, en modo usuario, sigue publicando en el checkout de la laptop.
3. Typecheck de host, web y orquestador si P5 o P2 los tocaron. Prueba de los dos modos.

**Definition of done.** Los dos puntos de la épica, con evidencia. La rama no se declara cerrada: siguen F1–F7.

**Estado.** Hecho (2026-12-02). Los dos puntos de la fase 1 §10 pasan. La evidencia está en [evidencia-h7-cierre.md](./evidencia-h7-cierre.md). La sala global publica sin que las pestañas tengan el clon. El mismo `apps/host/src/main.ts`, en modo usuario, publica en el checkout de la laptop. Typecheck de host, web y orquestador en verde. F1–F7 siguen pendientes.

**Parar.**

---

# Pasos finales — alcance esperado

Cierran lo que la v2 §8 ya pide y hoy no se puede usar. El orden es el de abajo. F1 puede hacerse en paralelo de P2 cuando H-5 esté respondido; F2 y F3 no esperan a la sala global, y F7 sí espera a todo lo anterior que el humo vaya a recorrer.

## F1 — Host en un checkout cualquiera

**Decisión.** D-H7-5.

**Objetivo.** Dentro del checkout de un proyecto, `space host` arranca el host con ese toplevel como copia de trabajo, carga la configuración del host y usa la cuenta de identidad que H-5 haya fijado. `space status` y `space update` siguen operando sobre ese checkout.

**Verificación.**

1. El checkout no es este monorepo. El host arranca y **Publicar** escribe `Harukoia/Pizarra/…` en su toplevel.
2. Fuera de un repo git, el error es claro.
3. Dos checkouts en la misma máquina no comparten sala, según lo que se haya respondido en H-5.
4. El binario se puede invocar sin estar parado en `apps/cli` de este repo.

**Definition of done.** Una laptop se vuelve host del repositorio en el que está parada la terminal.

**Estado.** Hecho (2026-12-02). `space host` arranca `apps/host/src/main.ts` con el toplevel de ese checkout, aunque la terminal esté en un subdirectorio y el binario se invoque fuera de `apps/cli`. La cuenta del keyring de ese checkout queda en `.harukoia/cuenta-de-identidad`. `.git/info/exclude` ignora `.harukoia/`. `SALA_IDENTIDAD` sigue siendo el override y no reescribe el archivo. Lo que falte en el entorno sale de `apps/host/.env`; una variable ya definida en el shell gana. `space status` y `space update` siguen sobre ese toplevel.

Verificación: `apps/cli` `host.test.ts` (7 pruebas) y `packages/pruebas-entre-procesos` `host-en-checkout.test.ts`. El binario, lanzado desde un subdirectorio de un checkout que no es este monorepo, publica `tablero.json` y `documento.md` en ese toplevel. Otro checkout es otra sala. Fuera de git el error sigue siendo el de D-H5-4. Typecheck del CLI en verde.

**Parar.**

---

## F2 — Réplica central en operación

**Objetivo.** Postgres, PowerSync Service y `apps/backend-escritura` corren como la réplica central, en el entorno compartido, aparte del orquestador. El backend acepta la cola del host de cada sala con el token de ese host. Una sala no escribe en otra.

**Qué no se rediseña.** Qué sube (metadatos, snapshot y JSON), el JWT RS256 emitido por el backend, los buckets en Postgres `powersync_storage`, y que la réplica no pase por el relay. La estación `pruebas/replica-central/` sigue siendo la referencia de la prueba, no el despliegue.

**Verificación.**

1. Con `BACKEND_ESCRITURA_URL` y el token de esa sala, un commit del host aparece en Postgres.
2. El token de otra sala no escribe y no lee el commit ajeno.
3. Apagar la réplica no corta la sala en vivo. Al volver, la cola sube.
4. El orquestador no recibe esa cola.

**Definition of done.** Más de una sala puede subir. El servicio no está atado a una sola `SALA_DEL_HOST` de desarrollo. Hay una URL de réplica que no es `127.0.0.1` del developer.

**Estado.** Hecho (2026-12-02). El host sube con el `tokenDeHost` de su identidad. El backend guarda la primera pareja sala+token en Postgres (`credencial_de_host`). Otra sala entra con el suyo. Un token distinto para la misma sala, o el token de una sala presentado como otra, se rechaza y el JWT de lectura queda en la sala de ese token. `SALA_DEL_HOST` ya no es configuración del proceso. La URL del backend es `https://backend-escritura.harukoia.local.iokoia.dev/`. Postgres y PowerSync siguen en la estación `pruebas/replica-central/`.

Verificación: `autorizar-host.test.ts` (4) y `replica-varias-salas.test.ts`. Dos hosts dejan su commit en Postgres. El token de la otra sala no escribe y `GET /sync/bootstrap` de la sala ajena responde 403. Con el backend apagado el commit local sigue; al volver, la misma URL recibe el commit pendiente. La salida del orquestador no contiene `/api/data`. `GET /health` en la URL portless responde 200.

**Parar.**

---

## F3 — Historial con el host apagado, en la web

**Después de** F2.

**Objetivo.** La web lee el historial por PowerSync cuando el host no está conectado. Mientras el host está conectado, el panel puede seguir llegando por la sesión. El host muestra si su réplica está al día o tiene cambios pendientes de subir.

**Verificación.**

1. Host detenido: la web, por HTTPS, lista los commits que esa sala ya subió. No llama al orquestador para obtenerlos.
2. Un JWT de otra sala no muestra esos commits.
3. Con el host en marcha, se distingue “réplica al día” de “pendiente de subir”.
4. El arreglo del contenido mixto que anotó la evidencia V7 queda resuelto en el despliegue, no con la réplica en HTTP detrás de la web HTTPS.

**Definition of done.** Quien abre la sala ve el historial aunque el host esté apagado. El estado de la réplica se ve en el host.

**Estado.** Hecho (2026-12-03). Con el host apagado, la web lista por PowerSync los commits que esa sala ya subió. El pedido va a `https://backend-escritura.harukoia.local.iokoia.dev/sync/bootstrap` y la réplica que devuelve es `https://powersync.harukoia.local.iokoia.dev/`. No llama al orquestador para obtenerlos. Un JWT de otra sala no los ve, y ese pedido no registra una credencial de escritura. Con el host en marcha, solo su conexión recibe `estado-de-replica`: “Réplica al día” o “Cambios pendientes de subir”. Si la réplica no tiene commits, la lista queda vacía. La ruta HTTPS de PowerSync la publica `pruebas/replica-central/scripts/registrar-ruta-powersync.mjs` hacia el puerto 18090.

Verificación: `leer-commits-de-la-replica.test.ts`, `historial-web.test.ts` y la sala `rjxsbwwbmd5zge36` en `https://web.harukoia.local.iokoia.dev/` con el host apagado, que mostró “version con la replica caida” y “version de la sala a”. `replica-varias-salas.test.ts` sigue en verde.

**Parar.**

---

## F4 — Quien no estuvo recibe los archivos

**Después de** P4 y de F1.

**Objetivo.** El push de una sala de usuario y el de una sala global llegan al remoto real del proyecto. Otra máquina, con el clon y sin haber entrado a la sala, corre `space update` y obtiene `Harukoia/Pizarra/…`. La segunda corrida no cambia el árbol.

**Verificación.**

1. El remoto no es el remoto git local de la prueba de H5.
2. `space update` en el otro clon trae `tablero.json` y `documento.md`.
3. Correrlo otra vez informa que ya está al día y la huella de esos archivos no cambia.
4. Con el host ya apagado, el comando sigue funcionando: lee git, no la máquina del host.

**Definition of done.** Alguien que no estuvo tiene los archivos en su repositorio.

**Estado.** Hecho (2026-12-03). La sala de usuario y la sala global publican al mismo remoto git por HTTP, con la credencial de D-H7-2. No es el bare `file://` de H5 y no es el `origin` de este monorepo. Un segundo clon, que no entró a ninguna sala, corre `space update` con los dos hosts ya apagados y recibe dos `tablero.json` y dos `documento.md`. La segunda corrida dice que ya está al día y la huella de `Harukoia/Pizarra/` no cambia.

Verificación: `packages/pruebas-entre-procesos/src/sala-global/entrega-por-http.test.ts`.

**Parar.**

---

## F5 — Límite sin autenticación

**Objetivo.** Dejar demostrado el límite de la deuda consciente. No se implementa autenticación, link privado ni contraseña.

**Verificación.**

1. La sala global de prueba usa un repositorio creado para exponerse con el link.
2. El plan de despliegue de un repositorio del equipo queda sin hacer, y el análisis sigue citando el punto abierto de la v2 §13.
3. Quien tiene el link entra. Quien no tiene el rol de host no comitea.

**Definition of done.** El límite está probado y escrito. La autenticación sigue sin diseñar en esta rama.

**Estado.** Hecho (2026-12-03). La sala global de la prueba clona un repositorio creado para exponerse con el link (`repo-expuesto-con-link.git`). No es un repositorio del equipo. Quien tiene el link entra: la pestaña con el token de la web del host queda como host y quien entra solo con el link queda como espectador. Un token distinto no entra. El espectador pide `commitear` y el servidor lo rechaza con `rol-insuficiente`; el clon no gana `tablero.json` ni `documento.md`. No se escribió plan de despliegue de un repositorio del equipo, ni link privado, ni contraseña, ni un filtro de repositorios aceptados. La autenticación sigue siendo el punto abierto de la v2 §13.

Verificación: `packages/pruebas-entre-procesos/src/sala-global/limite-sin-autenticacion.test.ts`.

**Parar.**

---

## F6 — Documento de IA y git

**Decisión.** D-H7-6: esta rama no comitea `Harukoia/documentacion/`. Al llegar el paso, la evidencia anota que el archivo sigue en el disco del host hasta que alguien lo comitee por fuera, y que `space update` no lo trae antes. No hay código de commit.

**Estado.** Hecho (2026-12-03). No se agregó código de commit. El archivo sigue en el disco del host después de publicar la pizarra. `space update` en otro clon trae `Harukoia/Pizarra/…` y no trae `Harukoia/documentacion/`. Evidencia: [evidencia-f6-documento-ia.md](./evidencia-f6-documento-ia.md).

Verificación: `packages/pruebas-entre-procesos/src/sala-global/documento-ia-fuera-del-push.test.ts`.

**Parar.**

---

## F7 — Humo de la historia completa

**Después de** P7, F1, F2, F3, F4 y F5. F6 solo si el humo incluye el documento de IA.

**Objetivo.** Recorrer la v2 §8 en el entorno compartido y dejar la evidencia en esta carpeta.

**Recorrido.**

1. En un checkout, `space host`. La sala se registra en el orquestador de Makino Hara.
2. Otra persona entra por el link, desde otra red, y dibuja.
3. El host comitea. Con el host todavía en marcha, el historial se ve.
4. El host publica. El remoto real tiene los archivos.
5. Se apaga el host. La sala en vivo se cierra. La web sigue mostrando el historial de esa sala.
6. Una tercera máquina, que no entró, corre `space update` y tiene los archivos.
7. El interruptor en nube abre una sala global sobre el repositorio de prueba. El commit llega al remoto sin un clon en las laptops. La misma imagen, en local, sigue sirviendo para el paso 1.

**Definition of done.** Los siete puntos, con evidencia. Casos que queden fuera, listados al final de esa evidencia. La rama puede cerrarse.

**Parar.**
