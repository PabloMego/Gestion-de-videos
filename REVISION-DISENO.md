# Kono Workspace · revisión de diseño

Rama de revisión basada en e2f350d6d103c34b76c1b94a97846960364f836f. No fusionar hasta comprobar la compilación y el uso de Electron en Windows con un directorio de pruebas separado.

- Tema claro crema/navy, tema oscuro navy, tokens celeste y lila; persistencia de preferencia local.
- Tipografías Recoleta y Axiforma si están instaladas; Georgia e Inter como alternativas. No se incluyen fuentes de licencia desconocida.
- Acceso a la web de Kono Studio mediante el texto Kono en la barra superior. Sustituir ese texto por el logotipo oficial cuando esté disponible el asset autorizado.
- Inicio con prioridades, filtros y acceso directo a la carpeta CapCut vinculada.
- Producción, Materiales, Tareas, Motions, Entrega y Publicación distribuidos en pestañas. Se conservan las API existentes.
- Ficha cliente en lectura/edición, opciones destructivas agrupadas, documentación de motions heredada plegable.
- El código de producción, SQLite, filesystem, migraciones y actualizador no se modifica.

## Verificación pendiente
1. Windows: `npm ci`, `npm run build`, `node --test tests/production.test.cjs`, `npm run electron:dev`.
2. Seleccionar una carpeta de pruebas fuera de la carpeta de clientes. Crear cliente y proyecto de prueba; comprobar persistencia al reiniciar.
3. Probar a 1024×768 y 1920×1080 con ambos temas; revisar contraste de los controles, el menú lateral plegado, foco, diálogos y previsualizaciones.
4. Vincular carpeta CapCut; guardar briefing/estados, cambiar pestañas, guardar aprobación y pago gratuito. Verificar que no se cuenta como cobro pendiente.
5. Crear motion desde el proyecto; verificar vinculación, manual, versiones, render y prompt, sin sobrescribir archivos.
6. Verificar clientes existentes con una copia de seguridad, incluyendo `descripcion.txt` y `out`.
7. Añadir logotipo y revisar fuentes autorizadas con la guía Illustrator/PDF original.
   
El entorno local no arrancó, así que esta revisión es de código, no una prueba de ejecución. El flujo de CI de esta rama solo compila y ejecuta pruebas; no genera ni publica releases.
