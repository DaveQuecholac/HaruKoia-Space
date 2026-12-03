# Análisis — H7 La sala vive en el servidor

Rama: `dev/repositorio-global`.  
Plan: [plan-h7-repositorio-global.md](./plan-h7-repositorio-global.md).  
Épica: [fase-1 §10](../../../fijos/fases/fase-1-modulos-y-tareas.md).

## 1. Por qué esta épica

Historia (fase 1 §10):

> Abro una pizarra de equipo que no vive en la máquina de nadie, trabajamos, y el commit llega al repositorio.

Hoy la sala que funciona es de usuario: el host corre en la laptop, el orquestador reparte el dibujo en vivo, y **Publicar** escribe `Harukoia/Pizarra/…` en el checkout donde ese host arrancó. La sala global es el otro modo del mismo contenedor: el servidor clona el repositorio, y el commit sale de ahí. Nadie necesita el clon en su máquina para dibujar ni para que el commit exista.

Esta rama no se cierra con ese modo solo. La v2 §8 promete, además, que el historial se ve con el host apagado y que quien no estuvo recibe los archivos. Eso está diseñado y no está en operación. Los pasos finales del plan lo cierran.

## 2. Qué ya está decidido

Estas filas no se reabren en el código. Si un paso las contradice, el paso está mal.

| Tema | Decisión | Dónde |
|------|----------|-------|
| Dos modos, una imagen | Sala de usuario: máquina del developer, su copia de trabajo. Sala global: servidor, repositorio clonado por identificador | v2 §4 |
| Una sala, un host | La caída de ese contenedor cierra esa sala, no las demás | v2 §4 y fase 1, catálogo del host |
| Quién escribe | Solo el host comitea, empuja a git y alimenta la réplica | v2 §1 y §6 |
| El orquestador | Registra salas, entrega el link y hace de relay. No guarda datos | v2 §4 |
| La réplica | No pasa por el relay. Postgres, PowerSync Service y backend de escritura. El backend rechaza a quien no es el host de esa sala | v2 §5; cerrado 2026-11-17 |
| Qué sube a la réplica | Metadatos del commit, snapshot Yjs y JSON del tablero | v2 §13 |
| Rutas generadas | `Harukoia/Pizarra/…` en el push de la pizarra. `Harukoia/documentacion/…` al usar la herramienta de IA. La raíz es el toplevel git | v2 §13; H5 y H6 |
| `space update` | Materializa desde git. No lee la réplica para escribir archivos | v2 §13 |
| CLI de la v1 | `space host`, `space status`, `space update`. No unirse a una sala | v2 §13 |
| Identidad de la v1 | Link de invitación y nombre. El control de acceso viene después | v2 §14 |
| Sala global sin autenticación | Solo repositorios que el equipo acepte exponer con un link | fase 1 §10, deuda consciente; v2 §10 |
| Teléfono | Entra como espectador o a una sala global. No es host local | v2 §9 y §14 |
| Despliegue de H7 | Se despliega el contenedor host de la sala global. La sala de usuario puede seguir en la laptop | fase 1 §1, tabla de despliegue |
| Demostración | Cada épica se demuestra en el entorno compartido (Coolify, Makino Hara), rama `development` | fase 1 §1 |

La tabla conceptual `rooms` (v2 §5) ya tiene identificador, repo, estado y modo (usuario o global). En el código de `packages/` ese campo de modo no existe todavía. Entra cuando el contrato de esta rama lo agregue, como miembro de esa unión, no como un segundo modelo de sala.

## 3. Qué hay en el código, y qué no opera

| Promesa | En código | En operación |
|---------|-----------|--------------|
| Sala en vivo, link, presencia, lienzo | Host, orquestador, web | Sí, con el host en la laptop y el mismo orquestador en todos |
| Volverme host | La web pide `GET /invitacion` al host de esa máquina. Solo loopback y solo si el `Origin` es `WEB_ORIGEN` | No arranca el host y no elige un repositorio |
| Versiones | Commit, historial, checkout en el host. El historial de la sesión viaja por la sala en vivo | El panel del navegador depende de que el host esté conectado |
| Réplica | `apps/backend-escritura` y la estación `pruebas/replica-central/` | F2: el host sube con el token de su identidad a `https://backend-escritura.harukoia.local.iokoia.dev/`. La primera pareja sala+token queda en Postgres. Postgres y PowerSync siguen en la estación local |
| Historial con el host apagado | La web lee PowerSync cuando la sala no está conectada. La sesión sigue alimentando el panel mientras el host está | F3: `https://powersync.harukoia.local.iokoia.dev/` delante del puerto 18090. El bootstrap sin token entrega el JWT de esa sala y no registra credencial de escritura |
| Estado de la réplica en la interfaz | La v2 §9 lo pide: al día, o cambios pendientes de subir | F3: el host lo dice con `estado-de-replica`. El espectador no lo recibe |
| Publicar al repo | Commit y push de `Harukoia/Pizarra/…` a `origin`, con remoto adelantado | F4: la sala de usuario y la sala global publican a un remoto git por HTTP. Quien no estuvo corre `space update` con el host apagado y obtiene `tablero.json` y `documento.md`. La segunda corrida no cambia el árbol. El gesto de IA no entra en ese push |
| `space host` | Arranca `apps/host/src/main.ts` con el cwd del checkout | El binario no está en el PATH. El proceso hereda el entorno del shell y no carga `apps/host/.env`. Desde otro checkout no resuelve `@harukoia/*`. La identidad por defecto es una sola entrada del keyring de la máquina |
| Sala global | El comentario de `/invitacion` nombra el caso: sin `WEB_ORIGEN` la ruta no existe | No hay modo global, ni clon por identificador, ni interruptor nube o local |
| Imagen | El `Dockerfile` de la raíz elige el proceso con `APP`. Coolify construye orquestador y web | El compose de la raíz es solo el orquestador. El host de usuario no va a Coolify |

`docs/fijos/estructura-del-proyecto.md` sigue diciendo que H5 no está hecha y que la réplica no está en ningún compose. H5 está cerrada en código y la réplica de producto vive en `apps/backend-escritura` más la estación de `pruebas/`. Este análisis no usa ese índice como estado.

## 4. Qué entra en H7

Tareas de la fase 1 §10, sin ampliarlas:

| Tarea | Qué queda por hacer |
|-------|---------------------|
| H7-T1 | El mismo proceso host arranca en modo global y se registra en el orquestador por la conexión saliente que ya existe |
| H7-T2 | Dentro de ese contenedor, clonar el repositorio indicado por el identificador. La publicación sigue usando el toplevel git |
| H7-T3 | El commit y el push de la pizarra salen de ese clon, por el mismo `publicar-en-git` de H5. No hay un segundo publicador |
| H7-T4 | En la web, al volverse host, un interruptor entre nube y host local. Al activarse, sale el link |
| H7-T5 | En el servidor siguen existiendo dos roles: host y espectador. Quien no tiene el rol de host no comitea ni publica. No aparece un catálogo nuevo de roles |

Definition of done de la épica, tal cual la fase 1:

1. Una sala global comitea sin que nadie tenga el repositorio en su máquina.
2. La misma imagen de contenedor sirve para los dos modos.

## 5. Qué entra en los pasos finales

Son alcance ya escrito en la v2 §8 y en la fase 1, que esta rama cierra porque si no la épica queda demostrada a medias.

| Paso | Alcance que cierra | De dónde sale |
|------|--------------------|---------------|
| F1 | Arrancar el host dentro del checkout de un proyecto, con ese toplevel como copia de trabajo | H5, D-H5-4. La evidencia de H5 dejó abierta la instalación en el PATH |
| F2 | Réplica central desplegada. El backend acepta al host de cada sala, no una sola sala de desarrollo | Cierre de H4 en la tabla de despliegue; v2 §5 |
| F3 | Con el host apagado, el historial se ve en la web. En el host se ve si la réplica está al día | v2 §8 puntos 5 y 9; v2 §9; evidencia V7 |
| F4 | Quien no estuvo, en su clon, recibe `Harukoia/Pizarra/…` desde el remoto real del proyecto | v2 §8 puntos 7 y 9; H5 |
| F5 | Sin autenticación, la sala global solo usa un repositorio que el equipo acepte exponer con link | Deuda consciente de H7. No se diseña la autenticación aquí |
| F6 | El documento de IA sigue fuera del push de esta rama | D-H7-6. El gesto escribe el archivo y no hace commit ni push. F6 (2026-12-03): `space update` no lo trae. [Evidencia](./evidencia-f6-documento-ia.md) |
| F7 | La historia de la v2 §8, de punta a punta, en Makino Hara | fase 1, tabla de despliegue |

## 6. Decisiones de P1 (2026-12-02)

Cerradas en el chat. Anotarlas aquí no autoriza el código del paso siguiente. D-H7-2 no se promueve a `docs/fijos/`: el usuario la limitó a hacer funcionar el flujo, aunque sea insegura.

| # | Decisión |
|---|----------|
| **D-H7-1** | El identificador del repositorio es la **URL git** del remoto (`GIT_REMOTE_URL` en el entorno del contenedor global). El id de sala sigue siendo el de la sesión. La URL no es un campo libre de la web pública |
| **D-H7-2** | La credencial es la más simple y tiene que servir en cualquier remoto HTTPS: `GIT_HTTP_USER` y `GIT_HTTP_PASSWORD` en el entorno. Vacías, git usa el remoto tal cual: así las pruebas usan un remoto local `file://` sin clave. Si el remoto pide clave, esas dos variables alcanzan. Van en el entorno de quien monta el contenedor, no en la imagen ni en el repo. Sin deploy key y sin gestor de secretos. El usuario aceptó que sea inseguro |
| **D-H7-3** | El contenedor global está **siempre encendido** en la nube. El botón no lo crea. Solo vuelve host de esa sala |
| **D-H7-4** | La pestaña que elige nube recibe el token de la web del host por el canal que ya tiene con el orquestador, en la respuesta a esa pestaña. No por `GET /invitacion` público y no en la URL. Quien entra con el link es espectador. Un segundo host lo rechaza el registro. Hasta que exista autenticación, quien pulse primero queda como host |
| **D-H7-5** | El host elige la cuenta de identidad **por checkout**. Al primer `space host` en ese toplevel la guarda en un archivo ignorado por git, dentro del checkout. `SALA_IDENTIDAD` sigue siendo un override explícito |
| **D-H7-6** | Esta rama **no** comitea `Harukoia/documentacion/`. El archivo sigue en el disco del host hasta que alguien lo comitee por fuera. `space update` no lo trae antes |

La autenticación sigue siendo el punto abierto de la v2 §13. Entra antes de la primera sala global con un repositorio del equipo. Hasta entonces vale la deuda consciente. F5 (2026-12-03) la demuestra con un repositorio de prueba aceptado para exponerse con el link. No hay plan de despliegue de un repositorio del equipo, ni link privado, ni contraseña, ni un filtro que decida qué remoto se acepta.

## 7. Mecanismo

```
Mecanismo de la capacidad: un mismo contenedor host, en modo usuario o en modo global, dueño de la sala, del commit y del push.
Variantes de hoy: sala de usuario (checkout ya abierto) y sala global (clon en el servidor, por identificador).
Variantes probables siguientes: autenticación de la sala global. Es otra política de acceso sobre el mismo contenedor, no un tercer host.
Módulo dueño: M17, encima del host que ya registra la sala (M4, M5, M6) y ya publica (M14).
Plugins: el modo global aporta el clon y la credencial git. El modo usuario aporta el checkout local. El interruptor vive en M18. La validación del rol, en M16.
Prueba de extensión: un tercer modo, o la autenticación, es un miembro de la unión de modo o de acceso. No es otro proceso host ni otro publicador.
Patrón existente a extender: apps/host, publicar-en-git, el Dockerfile con APP, el registro saliente al orquestador.
```

Prohibido en el código de esta rama: un publicador distinto para la sala global, un campo de estado por modo fuera de la unión, o bautizar el contenedor genérico con el nombre de uno de los dos modos.

## 8. Errores

Los de la v2 §10 siguen vigentes. Estos son los del modo global y de los pasos finales.

| Caso | Qué tiene que pasar |
|------|---------------------|
| El identificador no se puede clonar | El modo global no registra la sala. La causa queda en el log del host. No se inventa un checkout vacío |
| El push del servidor no tiene remoto o la credencial falla | El estado de la publicación queda fallido, con la causa, y se puede reintentar. El commit de pizarra no se vuelve a dibujar |
| El remoto avanzó | El mismo camino de H5: fetch, integrar, y si el conflicto es un generado, gana el generado de este commit |
| Dos contenedores reclaman la misma sala | El segundo registro recibe el rechazo que el orquestador ya tiene |
| Alguien que no es el host comitea en la sala global | El servidor lo rechaza. El espectador dibuja y no toca el repo |
| La réplica está caída | La sala en vivo sigue. La cola del host sube al volver |
| La web pide el historial y el host está apagado | Lo lee de la réplica. Si la réplica tampoco tiene ese commit, el historial muestra lo último que esa sala replicó, no un error de sala cerrada disfrazado |
| `space host` fuera de un repo git | Error claro, como hoy |
| Sala global sobre un repo que el equipo no aceptó exponer | No se abre en esta rama: no hay plan de despliegue ni filtro nuevo. F5 demuestra solo el repositorio de prueba, expuesto con el link. La autenticación sigue abierta en la v2 §13 |

## 9. Definition of done de la rama

H7, como la fase 1:

1. Una sala global comitea sin que nadie tenga el repositorio en su máquina.
2. La misma imagen sirve para el modo usuario y el modo global.

Alcance esperado de la v2 §8, en los pasos finales:

3. Desde el checkout de un proyecto, `space host` deja esa máquina como host de esa copia de trabajo.
4. El historial de la sala se ve en la web con el host apagado.
5. Quien no estuvo corre `space update` en su clon y tiene los archivos que el host publicó en el remoto real.
6. La sala global de prueba usa un repositorio aceptado para exponerse con link. Un repositorio del equipo espera la decisión de autenticación.
