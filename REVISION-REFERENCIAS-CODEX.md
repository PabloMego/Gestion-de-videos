# Referencias y Codex: revisión pendiente

- Referencias externas HTTPS en clientes y proyectos, junto a archivos locales. `Referencias/enlaces-kono.json` contiene solo metadatos. Los accesos directos .url compatibles se leen sin ejecutarlos y no se eliminan. La URL retiene sus timestamps. No hay carga ni descarga remota.
- Validación del lado Electron y pruebas con carpetas temporales: URLs, duplicados, separación, persistencia, symlinks/junctions, JSON existente inválido y borrado de metadatos.
- El protocolo multimedia local sirve vídeos con MIME y rangos 206, restringidos a la carpeta del workspace. Si Chromium no soporta el códec, la UI ofrece reproductor externo. El motivo exacto del fallo observado aún necesita una prueba en Windows.
- Codex: se guarda opcionalmente un enlace de ChatGPT/Codex en la ficha; Workspace abre el vínculo elegido, no garantiza que sea un proyecto Desktop ni envía automáticamente. El prompt se previsualiza antes de una reserva explícita, y queda como Encargo.md de esa versión. Reutilizar/copiar un encargo guardado no reserva otra versión. Los enlaces de referencia del cliente y vídeo se incluyen.
- Motion Graphics: manual, carpetas plegables, tarjetas con miniatura, ajustes plegables, encargo y versiones.
- No se cambia el instalador ni el actualizador; antes de una futura release, confirmar que su versión sea superior a 1.1.6.
- Verificar con `npm run build` y `node --test tests/production.test.cjs tests/reference-links.test.cjs tests/local-video.test.cjs`; abrir Electron con KONO_WORKSPACE_PREVIEW=1, usando únicamente datos ficticios. El entorno de ejecución remoto no pudo iniciarse.
- Validar alta/lectura de enlaces, eliminación, apertura/copia, selección de cliente/proyecto, reanudación del programa, reproducción de vídeo compatible, fallback externo, vista previa y reserva de motions y recuperación del prompt guardado. Revisar visualmente ambos temas. No fusionar a main hasta completar esta revisión.
