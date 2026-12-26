# Flujo de producción de Kono Workspace
## Primera etapa
- Inicio: indicadores calculados a partir de proyectos abiertos, fecha de entrega, filtros, búsqueda, lista y tarjetas.
- Ficha: mantiene enlaces existentes; añade datos de contacto, redes adicionales y foto local copiada, con archivos de perfil independientes.
- Producción: estado y pago separados; fecha, briefing, notas, enlace de entrega, aprobación, pertenencia al pack, timestamps copiables, carpeta de CapCut, material bruto y plantillas de tareas.
- Motions: manual Markdown real, estructura por cliente, proyectos individuales, assets, adjuntos, reservas V01/V02 y prompt con rutas exactas para Codex. Las versiones con archivos son seleccionables como definitivas. Los datos técnicos se leen con ffprobe cuando el archivo lo permite.

## Compatibilidad y copia de seguridad
No se ejecuta una migración destructiva. Antes de probar en Windows, copia la carpeta completa de clientes y el directorio de datos de Kono Workspace. Usa una carpeta de clientes de prueba distinta.
Al abrir por primera vez la nueva pestaña de motion se crean únicamente las carpetas nuevas que falten y el manual. Si existe una descripción anterior no vacía, se genera su copia de seguridad y se añade al manual; **descripcion.txt** y **out** conservan su ubicación y contenido. Los renders heredados siguen en su galería original. No se asignan automáticamente a nuevos motions sin información suficiente.
Los datos nuevos se guardan en `ficha-kono.json`, `produccion-kono.json`, `motion.json` y `version.json`; no se reemplazan la base SQLite ni las carpetas existentes. El progreso anterior manual del pack queda en `pack.json`. La cifra nueva cuenta proyectos explícitamente marcados como parte del pack y aprobados; no suma renders ni deduce aprobaciones antiguas. Revisar una vez los proyectos anteriores antes de confiar en esa cifra.
La reserva de versión crea una carpeta nueva; renderizar mediante Codex usando el destino mostrado. No hay integración API de CapCut, solo enlace a una carpeta elegida por el usuario. MP4 no admite canal alfa en este flujo; MOV/WebM dependen del códec, del render real y de la versión de CapCut. No se fuerza conversión.

## Pruebas
```
npm ci
npm run build
node --test tests/production.test.cjs
```
Los tests usan directorios temporales independientes. Comprobar manualmente en Windows: crear cliente ficticio, guardar ficha, crear vídeo, vincular carpeta real de prueba, reiniciar, abrir los brutos, guardar la producción, crear motion, generar prompt/reservar dos versiones y renderizar en sus destinos. Comprobar reproducción y transparencia con los códecs que se vayan a utilizar.

## Pendiente en etapas posteriores
Biblioteca compartida, referencias web enriquecidas, versionado explícito de versiones de vídeo (se mantienen las carpetas de renders existentes), historial de comentarios, contabilidad detallada de cobros y tiempo Pomodoro por proyecto. Importación asistida de antiguos renders a entidades de motion y edición de aprobaciones archivadas.
