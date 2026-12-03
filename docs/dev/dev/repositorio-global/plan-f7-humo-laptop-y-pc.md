# Plan de mañana — humo F7 con la laptop y la PC

Fecha de este plan: **2026-12-03**. El humo **no** está hecho. F7 sigue pendiente.

Lo que ya se vio esta noche: el orquestador `https://orquestador.harukoia.makinohara.sys.iokoia.com/health` responde y la web `https://web.harukoia.makinohara.sys.iokoia.com` abre. En Makino Hara no hay sitio para el host, el backend de escritura ni PowerSync. La web pública no trae la URL de la réplica. El `.env` de esta laptop sigue en el orquestador local; mañana no se edita.

## Quién es quién

| Máquina | Papel |
|---------|--------|
| **Laptop** | Host de la sala de usuario, en un checkout que no es este monorepo. También el navegador que pulsa «En esta máquina». |
| **PC** | La otra persona: abre el link y dibuja. En otra carpeta, que no abre la sala, corre `space update`. Después corre el host en modo global. |

No hay tercera máquina física. El contenedor global no está en Coolify. Esos dos quedan fuera y se anotan al cerrar la evidencia.

## No hacer

- No publicar en `HaruKoia-Space`. El remoto de mañana es un repo vacío creado para esta prueba y aceptado para exponerse con el link.
- No cambiar `apps/host/.env` ni `apps/web/.env`. Las variables de Makino Hara van en la terminal del proceso.
- No usar la cuenta de identidad del día a día. `SALA_IDENTIDAD` va explícita.
- No incluir el documento de IA. F6 ya quedó fuera del push.

## 0. Antes de las salas

En la **laptop**:

1. El proxy portless está arriba (`~/.portless/proxy.port` existe).
2. La estación de la réplica local está arriba, como dice `pruebas/replica-central/README.md`, incluido `node scripts/registrar-ruta-powersync.mjs`. El backend local responde en `https://backend-escritura.harukoia.local.iokoia.dev`. Sin esto, el paso 5 no tiene historial.
3. La web local puede estar arriba. La de Makino Hara ya está desplegada.
4. Apagar el host de PM2 para que suelte el nombre `host.harukoia.local.iokoia`: en `apps/host`, `pnpm exec pm2 delete harukoia-host-dev`. Al terminar el día se vuelve a levantar con `pnpm dev:start` en `apps/host`.

En las **dos** máquinas: este monorepo presente, Node y git. El remoto de prueba lo clonan las dos. La PC tiene que poder hacer `git fetch` de ese remoto con su helper de credenciales; `space update` no pone la clave.

Crear el repo vacío (GitHub u otro HTTPS que las dos alcancen). No es este monorepo.

## 1. La laptop registra la sala en Makino Hara

Clonar el repo de prueba **fuera** de este monorepo. Ejemplo: `~/harukoia-humo-f7`.

`space host` deja el cwd en ese checkout y crea la cuenta, pero no registra el nombre que la web pública llama. La web pública pide `GET /invitacion` a `https://host.harukoia.local.iokoia.dev`, y esa ruta solo contesta si el proceso está en el proxy y el origen es la web pública. Por eso el proceso de mañana es el registrador portless, con el cwd del clon y una cuenta propia:

```bash
cd ~/harukoia-humo-f7
ORQUESTADOR_URL=wss://orquestador.harukoia.makinohara.sys.iokoia.com \
WEB_ORIGEN=https://web.harukoia.makinohara.sys.iokoia.com \
SALA_IDENTIDAD=humo-f7-laptop \
node <motor>/scripts/pm2-portless-run.mjs \
  host.harukoia.local.iokoia \
  <motor>/apps/host/src/main.ts
```

`<motor>` es la ruta de este monorepo en la laptop. El log tiene que decir `modo=usuario` y `escuchando`. `BACKEND_ESCRITURA_URL` sale del `.env` que ya apunta a la réplica local; no se sobreescribe.

## 2. La PC entra por el link y dibuja

En el navegador de la **laptop**, abrir `https://web.harukoia.makinohara.sys.iokoia.com`. «En esta máquina». Copiar el link `/s/<sala>#<token>`.

La **PC** se conecta a otra red (el hotspot del teléfono). Abre ese link, pone un nombre y dibuja.

Pasa si en la laptop se ve el nombre y el trazo de la PC. El orquestador que muestra la sala es `orquestador.harukoia.makinohara.sys.iokoia.com`.

Si las dos se quedan en la misma WiFi, el relay igual sale a Makino Hara, pero «otra red» no se cumple. Se anota y no se da el punto por bueno.

## 3. El host comitea y el historial se ve con el host en marcha

En la laptop, siendo host, commitear una versión. Con el proceso todavía corriendo, la laptop y la PC ven esa versión en el historial de la sesión.

## 4. Publicar

Publicar esa versión. En el remoto de prueba aparecen `Harukoia/Pizarra/…/tablero.json` y `documento.md`. No aparece `Harukoia/documentacion/`.

## 5. Apagar el host

Ctrl+C en el proceso de la laptop. La PC ve la sala cerrada.

El historial con el host apagado se mira en la **web local** de la laptop, `https://web.harukoia.local.iokoia.dev/s/<sala>#<token>`. La sala no está abierta en el orquestador local, y el panel de la réplica lista el commit. La web de Makino Hara no lo va a mostrar: su build no trae la URL de la réplica y en ese servidor no hay PowerSync. Eso queda fuera.

## 6. Quien no entró corre `space update`

En la **PC**, un segundo clon del repo de prueba, hecho antes de publicar y que no abrió el link:

```bash
cd ~/harukoia-humo-f7-sin-entrar
node <motor-en-la-pc>/apps/cli/bin/space.js update
```

Tiene que traer `tablero.json` y `documento.md`. La segunda corrida dice que ya está al día y esos archivos no cambian. El host de la laptop sigue apagado.

Esa carpeta no entró a la sala. La máquina sí entró, con el navegador. No es una tercera máquina. Se anota.

## 7. Sala global, y la misma imagen otra vez en local

Con el host de la laptop ya apagado, en la **PC**, en un directorio vacío que no es un clon:

```bash
mkdir ~/harukoia-humo-global && cd ~/harukoia-humo-global
ORQUESTADOR_URL=wss://orquestador.harukoia.makinohara.sys.iokoia.com \
HOST_MODO=global \
GIT_REMOTE_URL=<url https del repo de prueba> \
GIT_HTTP_USER=<usuario> \
GIT_HTTP_PASSWORD=<clave o token> \
SALA_IDENTIDAD=humo-f7-global \
node <motor-en-la-pc>/apps/host/src/main.ts
```

La clave va en esa terminal, no en un archivo del repo. El log dice `modo=global` y que clonó. La PC es el proceso global; la laptop no tiene ese clon.

En el navegador de la **laptop**, en la web de Makino Hara, «En la nube». Esa pestaña queda como host. Commitear y publicar. El remoto de prueba recibe otro `tablero.json` y otro `documento.md` sin que la laptop haya clonado para eso.

Apagar ese proceso. En la laptop, repetir el comando del paso 1 sobre `~/harukoia-humo-f7`. Tiene que volver a decir `modo=usuario` y `escuchando`. Es la misma imagen.

## Al cerrar el día

1. Apagar los dos hosts de prueba.
2. En la laptop, `pnpm dev:start` dentro de `apps/host`, para devolver el host de todos los días. El `.env` no se tocó.
3. Escribir la evidencia en esta carpeta, punto por punto. Al final, los casos que quedan fuera:
   - no hay tercera máquina física;
   - la web de Makino Hara no muestra el historial con el host apagado;
   - el modo global corrió en la PC, no en un contenedor de Coolify;
   - si no hubo hotspot, «otra red» no se cumplió;
   - el documento de IA no entró en el humo;
   - `HaruKoia-Space` no se usó.

Con eso F7 se puede marcar. Hoy no.
