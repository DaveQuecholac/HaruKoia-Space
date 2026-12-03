# Rama `dev/repositorio-global`

Épica **H7 — La sala vive en el servidor**, más los **pasos finales** que cierran el alcance de la v2 que H4 y H5 dejaron escrito y sin operación real.

| Documento | Qué tiene |
|-----------|-----------|
| [analisis-h7-repositorio-global.md](./analisis-h7-repositorio-global.md) | Qué hereda, qué entra, huecos que bloquean, mecanismo, errores, definition of done |
| [plan-h7-repositorio-global.md](./plan-h7-repositorio-global.md) | Fases H7 (P0–P7) y pasos finales del alcance (F1–F7). Ningún paso autoriza código por sí solo |
| [plan-f7-humo-laptop-y-pc.md](./plan-f7-humo-laptop-y-pc.md) | Cómo probar F7 mañana con la laptop y la PC. El humo sigue pendiente |
| [evidencia-h7-cierre.md](./evidencia-h7-cierre.md) | Cierre de H7 (P7). El estado de F1 en adelante está en el plan |

Épicas: [fase-1-modulos-y-tareas.md](../../../fijos/fases/fase-1-modulos-y-tareas.md) §10.  
Arquitectura: [analisis-arquitectura-v2.md](../../../fijos/arquitectura/analisis-arquitectura-v2.md) §4, §8, §9, §13 y §14.  
H5 cerrada: [publicaciones-pizarra](../publicaciones-pizarra/README.md).  
H4 cerrada: [versiones-pizarra](../versiones-pizarra/README.md).

## Orden de trabajo

```text
P0   Esta carpeta
P1   Huecos escritos. Sin código hasta que el chat los cierre
        │
P2   Misma imagen: arranque en modo global y registro
P3   Clonado del repositorio por identificador
P4   Commit y push desde el servidor
P5   Interruptor nube o local
P6   Rol de host en el servidor
P7   Definition of done de H7
        │
F1   space host en un checkout cualquiera
F2   Réplica central desplegada, una credencial por sala
F3   Historial en la web con el host apagado, y estado de la réplica
F4   Quien no estuvo recibe los archivos del remoto real
F5   Límite de autenticación, sin implementarla
F6   Decisión del documento de IA y git
F7   Humo de la historia completa en el entorno compartido
```

P2–P6 no empiezan mientras el hueco que los bloquea siga abierto. F1–F7 no son un extra: sin ellos la historia de la v2 §8 no se cumple.

## Alcance

**Entra.** El mismo contenedor host en modo global: clon del repositorio en el servidor, registro en el orquestador, commit y push desde ahí, interruptor nube o local, y el rol de host validado en ese proceso. Después, lo que el alcance ya promete y hoy no opera: host arrancado desde un checkout cualquiera, réplica central usable por más de una sala, historial en el navegador con el host apagado, y la entrega por git a quien no estuvo, demostrada contra el remoto real.

**No entra.** Autenticación, link privado y contraseña. Migración de host. Ramificación. App Expo. El teléfono como host local. Crear el contenedor al pulsar el botón: permanece encendido y el botón solo vuelve host (D-H7-3). Comitear `Harukoia/documentacion/` (D-H7-6).

## Estado

> **F6 hecho (2026-12-03).** `Harukoia/documentacion/` sigue en el disco del host. Publicar no lo comitea y `space update` no lo trae. La rama sigue abierta: F7 espera un sí.

| Paso | Qué | Estado |
|------|-----|--------|
| P0 | Rama y esta carpeta | **Hecho** |
| P1 | Decisiones D-H7-1…6 | **Hecho** |
| P2 | Arranque global y registro | **Hecho** |
| P3 | Clonado por identificador | **Hecho** |
| P4 | Commit y push en el servidor | **Hecho** |
| P5 | Interruptor nube o local | **Hecho** |
| P6 | Rol de host en el servidor | **Hecho** |
| P7 | Cierre de H7 | **Hecho.** [Evidencia](./evidencia-h7-cierre.md) |
| F1 | `space host` fuera de este monorepo | **Hecho.** Cuenta por checkout en `.harukoia/cuenta-de-identidad` |
| F2 | Réplica desplegada, varias salas | **Hecho.** Credencial por sala. URL portless |
| F3 | Historial con el host apagado, en la web | **Hecho.** PowerSync por HTTPS. Estado de la réplica en el host |
| F4 | Entrega por el remoto real | **Hecho.** Git por HTTP. `space update` con el host apagado |
| F5 | Límite sin autenticación | **Hecho.** Link de la sala de prueba. Sin plan de un repositorio del equipo |
| F6 | Documento de IA y git | **Hecho.** Sin commit (D-H7-6). [Evidencia](./evidencia-f6-documento-ia.md) |
| F7 | Humo de la v2 §8 en Makino Hara | Pendiente |
