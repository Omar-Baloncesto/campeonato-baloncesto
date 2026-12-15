# Gestión de baloncesto en Supabase

El panel está en `/gestion`. Con la configuración de Supabase, la web consulta ese proyecto. Sin la URL, mantiene la lectura anterior de Google Sheets. Los cambios de un origen no se sincronizan con el otro.

## Puesta en marcha

1. Verificar que el proyecto esté vacío y corresponda a baloncesto. Usar un proyecto independiente para cada campeonato. Comprobar que la fecha de modificación de la hoja coincida con la de la copia, incluidas las visitas.
2. Aplicar el SQL privado de baloncesto, que incluye el esquema de `supabase/migrations` y los datos. El repositorio contiene solo el esquema. La carga valida el archivo y rechaza un segundo libro distinto en la misma base.
3. Verificar que `select deporte, huella from campeonato.origen` devuelva el deporte y el SHA-256 de la exportación. Comprobar las 11 secciones y sus filas frente a la hoja. Comprobar que los roles anónimo y autenticado no tengan permiso para ejecutar las funciones.
4. Aplicar la segunda migración para el usuario limitado `gestor_torneo`, habilitar su inicio de sesión con una clave única y configurar en el servidor `TORNEO_SUPABASE_URL`, `TORNEO_POOLER_HOST`, `TORNEO_DB_PASSWORD` (clave del usuario limitado) y `TORNEO_ADMIN_PASSWORD` (clave aleatoria única de al menos 16 caracteres). No exponerlas mediante `NEXT_PUBLIC_` ni subir datos o claves al repositorio. Usar un proyecto de prueba para desarrollo con datos ficticios.
5. Compilar con `npm run build`. Probar el acceso, un cambio y su reversión en un entorno de prueba. Comprobar las vistas públicas. Antes de pasar a producción, revisar de nuevo si hubo altas, ediciones o visitas en Sheets y conciliar las diferencias.

## Operación

La sesión del organizador dura seis horas. Antes de guardar, se muestran las secciones afectadas. Si hay una edición simultánea, actualizar y revisar los cambios antes de repetir la edición. Cada escritura conserva la versión anterior en `campeonato.historial`. La copia inicial se conserva en `campeonato.origen`. Hacer una copia de la base actual antes de volver a un despliegue anterior.

Introducir los parciales en Marcadores por periodo para actualizar los totales del partido y la clasificación. Editar un total directo no reconstruye los parciales. Las estadísticas y asistencias usan el formato de diez fechas. El panel /admin muestra los recuentos de visitas históricos y nuevos. Los datos originales de Visitas y PLANILLA requieren acceso de gestión.

La importación conserva las fórmulas junto con los datos de origen. La aplicación trabaja con los valores y utiliza las reglas de `app/lib/recalcular.ts`. Las macros de Apps Script y las automatizaciones para montar nuevas temporadas requieren adaptación aparte. Antes de cambiar el formato de competición, revisar las reglas y las secciones auxiliares.
