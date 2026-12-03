# Evidencia — H7 cierre (P7)

Rama: `dev/repositorio-global`.  
Fecha: **2026-12-02**.  
Plan: [plan-h7-repositorio-global.md](./plan-h7-repositorio-global.md) § P7.  
Análisis: [analisis-h7-repositorio-global.md](./analisis-h7-repositorio-global.md) §9.  
Épica: [fase-1-modulos-y-tareas.md](../../../fijos/fases/fase-1-modulos-y-tareas.md) §10.

H7 queda cumplida. La rama no se cierra: siguen F1–F7.

## Definition of done (fase 1 §10)

| # | Criterio | Resultado | Cómo se vio |
|---|----------|-----------|-------------|
| 1 | Una sala global comitea sin que nadie tenga el repositorio en su máquina | **Pasa** | `rol-en-sala-global.test.ts`. El host es `apps/host/src/main.ts` con `HOST_MODO=global`. El clon vive en `data/repositorio` del proceso. Las pestañas no clonan. Tras publicar, un clon nuevo del bare tiene `tablero.json` y `documento.md`. El espectador del link no escribe el repo |
| 2 | La misma imagen sirve para los dos modos | **Pasa** | El `Dockerfile` no cambió: `CMD node apps/${APP}/src/main.ts`. El modo es `HOST_MODO`. `publicar-usuario.test.ts` arranca ese mismo archivo sin `HOST_MODO` (usuario): publica en el checkout de la laptop y en su remoto, e ignora `GIT_REMOTE_URL`. No aparece `data/repositorio` |

## Verificación de P7 (2026-12-02)

| Comando | Resultado |
|---------|-----------|
| `pnpm exec vitest run src/sala-global/rol-en-sala-global.test.ts src/sala-global/publicar-usuario.test.ts src/sala-global/arranque-global.test.ts` en `@harukoia/pruebas-entre-procesos` | 3 archivos, 8 pruebas, en verde |
| `tsc --noEmit` de `apps/host`, `apps/web` y `apps/orchestrator` | OK |

`arranque-global` cubre el arranque de los dos modos: el global clona y se registra; el usuario no clona y, sin checkout, no arranca.

## Qué no entra

F1–F7 siguen abiertos. En particular: `space host` fuera de este monorepo, la réplica central desplegada para varias salas, el historial en la web con el host apagado, la entrega contra un remoto real, y el humo en Makino Hara. Sin autenticación, una sala global solo usa un repositorio que el equipo acepte exponer con link.
