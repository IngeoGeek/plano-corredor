# Hoja compartida para el visor (puntos editables y registro de revisiones)

Backend gratuito en Google Apps Script para los visores de maqueta 3D (primer uso: `vidal-rb/`, dic. 2026).

- `Codigo.gs`: se pega en Extensiones > Apps Script de una hoja de Google. Ajustar `CAPAS` (pestaña, columna Id, columnas, CSV de arranque) y `DATOS_PUBLICADOS`. La clave (línea 9) la escribe el dueño de la cuenta, nunca quien automatiza.
- `COMO_ACTIVAR.txt`: pasos para el usuario (inicializar, permisos, implementar como app web «Cualquiera»).
- `mock_gas.py`: servidor local con el mismo protocolo, para probar el visor con Playwright sin Google.
- `prueba_codigo_gs.js`: corre `Codigo.gs` en Node con hojas simuladas (agregar, renombrar, duplicados, sin coordenadas, borrar, reemplazar, fórmulas, historial, registro).

Protocolo: `GET ?accion=leer` → `{ok, datos:{capa:[filas]}, actualizado}`; `GET ?accion=csv&capa=` → CSV;
`POST` (cuerpo JSON como text/plain, sin preflight) con `accion` = `probar` | `guardar` (`capa`, `filas`, `modo` actualizar/reemplazar, `__antes` para cambiar Id) | `borrar` (`ids`), más `clave` y `autor`. Sin `accion` = fila del registro de revisiones.
