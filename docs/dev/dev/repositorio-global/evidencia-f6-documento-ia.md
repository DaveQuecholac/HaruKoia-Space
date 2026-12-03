# Evidencia — F6, documento de IA y git

Rama: `dev/repositorio-global`.  
Fecha: **2026-12-03**.  
Decisión: D-H7-6.  
Plan: [plan-h7-repositorio-global.md](./plan-h7-repositorio-global.md) § F6.

Esta rama no comitea `Harukoia/documentacion/`. No se agregó código de commit.

## Qué se vio

El archivo queda en el disco del host. Publicar la pizarra escribe `Harukoia/Pizarra/…` (`tablero.json` y `documento.md`) y no agrega `Harukoia/documentacion/`. Después del push, `git status` del checkout sigue mostrando esa carpeta sin comitear, y el archivo sigue leyéndose en disco.

Con el host ya apagado, otro clon corre `space update`. Trae la pizarra. No trae `Harukoia/documentacion/Nota de la junta.md`. Lo traerá cuando alguien comitee ese archivo por fuera de esta rama.

## Verificación

`packages/pruebas-entre-procesos/src/sala-global/documento-ia-fuera-del-push.test.ts`, 1 prueba en verde (2026-12-03).
