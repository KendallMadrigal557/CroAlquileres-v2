# Arquitectura de CroAlquileres v2

El cliente consume una API versionada. Un solo proceso Express aloja los módulos para simplificar la configuración local. Las dependencias comunes se administran con npm workspaces.

~~~mermaid
flowchart TD
    A["Expo · React Native · Web"] --> B["Express /api/v1"]
    B --> C["Cuentas, sesiones y favoritos"]
    B --> D["Alojamientos, ubicaciones, reseñas y seguros"]
    B --> E["Reservas y confirmación simulada"]
    C --> M[("MongoDB · cro_v2")]
    D --> M
    E --> M
    S["Contratos de TypeScript y Zod"] -.-> A
    S -.-> B
~~~

| Módulo | Ubicación | Responsabilidad |
| --- | --- | --- |
| Interfaz | apps/mobile/src | Componentes, fotos de muestra, tema, idioma y consultas en caché |
| Contratos | packages/shared | Tipos, validación, noches y fecha de Costa Rica |
| Cuentas | apps/api/src/modules/accounts.ts | Registro, acceso, salida, contraseña y favoritos |
| Catálogo | apps/api/src/modules/catalog.ts | Búsqueda paginada, divisiones territoriales, pólizas y reseñas |
| Propietarios | apps/api/src/modules/host.ts | Fichas, fotos, temporadas y bloqueo de fechas |
| Tipo de cambio | apps/api/src/modules/exchange.ts | Colones por dólar, con su fecha |
| Correos | apps/api/src/mail.ts | Reservas, recordatorios y contraseñas |
| Navegación | apps/mobile/src/route.ts | Dirección de cada pantalla, historial y enlaces |
| Reservas | apps/api/src/modules/bookings.ts | Disponibilidad, cálculo de precios, confirmación, expiración y cancelación |
| Persistencia | apps/api/src/db.ts | Modelos e índices |
| API | apps/api/src/spec.ts | Definición OpenAPI y autorización Bearer |

## Reservas

Cada documento activo contiene una lista de noches desde la entrada inclusive hasta la salida exclusiva. El rango permitido es de 1 a 30 noches con fecha de Costa Rica y salida dentro de los próximos 365 días. Cada cuenta puede tener 3 reservas pendientes a la vez y crear hasta 10 sin confirmar en 24 horas, contando vencidas y canceladas. Un índice único parcial sobre propertyId y occupied asigna una entrada por noche y propiedad. Dos solicitudes simultáneas pueden leer disponibilidad, pero solo una consigue insertar una reserva que ocupe la misma noche. La otra recibe HTTP 409.

~~~mermaid
stateDiagram-v2
    [*] --> pending
    pending --> confirmed: Confirmación simulada del titular
    pending --> expired: 15 minutos
    pending --> cancelled: Cancelación
    confirmed --> cancelled: Hasta el día de entrada
~~~

El precio se calcula en el servidor en dólares enteros. Cada noche usa el precio de su temporada o el precio base, y desde 7 noches se aplica el descuento semanal. La función quote de packages/shared hace el cálculo en ambos lados. El filtro y el orden por precio usan el precio base. Se suma el seguro una vez. No se acepta un total enviado por el cliente. Al cancelar o vencer una reserva se elimina occupied en la misma actualización. El historial permanece disponible. Un proceso revisa vencimientos cada minuto y la API también los revisa al consultar o modificar reservas.

## Propietarios

Cualquier cuenta puede publicar hasta 20 alojamientos. Solo su titular puede verlos en el panel y modificarlos; para otra cuenta la respuesta es 404. Un alojamiento oculto desaparece del catálogo y no acepta reservas nuevas, pero conserva las existentes. El titular no puede reservar el suyo.

Un bloqueo es un documento de Stay con estado blocked. Usa el mismo índice único por noche que las reservas, por lo que no puede superponerse con ellas.

Las fotos se vuelven a codificar como JPEG de hasta 1600 × 1200, lo que elimina metadatos como la posición GPS. Se guardan en MongoDB, hasta 8 por alojamiento. La ubicación se redondea a dos decimales, cerca de 1 km, antes de guardarla.

Las temporadas de un alojamiento no se superponen. La fecha final de una temporada, un bloqueo o una reserva no se incluye.

## Sesiones y límites

Las contraseñas se guardan con bcrypt. Cada sesión dura 24 horas y la API conserva el resumen del token. El cliente usa SecureStore en móvil. En web el token viaja en una cookie HttpOnly con SameSite Strict y Secure en producción. En sessionStorage se conserva solo un identificador de pestaña que por sí solo no permite autenticarse. La API valida el origen de las modificaciones y requiere el identificador junto con la cookie. El cambio de contraseña invalida las sesiones. El enlace para recuperarla sirve una vez, vence en 30 minutos y lleva el código después de #, para que no quede en registros de servidores. La respuesta no indica si el correo existe. Las rutas de acceso admiten 20 solicitudes por minuto por IP. Además, 10 contraseñas incorrectas en 15 minutos bloquean temporalmente el ingreso de esa cuenta. Los contadores están en memoria: se reinician con el proceso y no se comparten entre instancias. Los favoritos y las reservas se consultan para el titular autenticado. Cada cuenta puede actualizar una reseña por propiedad, después de una estadía confirmada y finalizada.

El filtro de nombre busca coincidencias parciales literales. Los índices principales favorecen consultas por ubicación y precio. Para un catálogo grande habría que medir el coste de la búsqueda textual y la paginación por desplazamiento. El catálogo de ubicaciones solo ofrece lugares que tienen alojamientos cargados.

## Controles de seguridad

- El servidor decide titularidad, precio y estado. Los contratos estrictos rechazan campos adicionales en reservas y alojamientos. Una prueba recorre todas las rutas y exige sesión en las que no están en la lista pública.
- MongoDB no tiene reglas por fila accesibles desde el cliente: solo la API se conecta a la base y filtra por titular en cada consulta.
- Los nombres y textos cortos que aparecen en correos a terceros no admiten dominios, direcciones IP ni caracteres ocultos o invisibles.
- En producción el correo solo sale por una conexión cifrada. Si el servidor SMTP no ofrece TLS, el envío falla y queda registrado.
- La sesión viaja en el encabezado Authorization y no en cookies, por lo que otro sitio no puede usarla en un ataque CSRF. El costo es que un XSS podría leerla, y por eso la CSP solo permite scripts propios.
- Cada IP tiene un límite de 600 solicitudes y 120 cambios por minuto, además de los límites propios de acceso, reservas y fotos.
- Las respuestas de la API no se guardan en caché. Ningún sitio puede mostrar la app dentro de un marco.
- No hay pagos ni suscripciones, y por eso no hay webhooks. En producción las reservas simuladas están bloqueadas.

## Fallos y registros

Si la API rechaza una sesión vencida, el cliente la borra una sola vez y avisa. Las pantallas públicas siguen abiertas y las privadas redirigen a Cuenta y retoman el destino tras ingresar. Un error al dibujar una pantalla muestra un aviso con opción de reintentar y conserva la navegación.

La API escribe un registro JSON por línea para cada solicitud a /api/v1, con identificador, método, ruta, estado y duración. No incluye cuerpos, parámetros de búsqueda, direcciones IP ni mensajes de error, porque pueden contener datos personales. El identificador se devuelve en X-Request-Id y en el cuerpo de los errores 500.

Al recibir SIGTERM o SIGINT, la API deja de aceptar conexiones, espera hasta 8 segundos las solicitudes activas y cierra MongoDB. En Windows esto funciona con Ctrl+C, no al finalizar el proceso desde el Administrador de tareas.

## Pruebas de integración

Las pruebas usan HTTP contra Express y una base MongoDB temporal. Cubren acceso, salida, permisos, contraseña, filtros, favoritos, reseñas, seguros, fechas, concurrencia, liberación de noches y expiración. La concurrencia se prueba enviando dos solicitudes que se solapan parcialmente y comprobando la respuesta de ambas.



## Mensajes, notificaciones y comprobantes

Las conversaciones se identifican por alojamiento, huésped y anfitrión. La API identifica a los participantes mediante la sesión y la ficha publicada. Solo los participantes pueden consultar la conversación y responder. Se muestran los últimos 200 mensajes y se consulta la conversación cada cuatro segundos mientras está abierta. El buzón se actualiza cada 15 segundos. Los avisos internos muestran mensajes sin leer y el último estado de hasta 30 reservas recientes. No requieren notificaciones del sistema.

Los comprobantes PDF se generan en la API para el huésped titular y únicamente mientras la reserva está confirmada. Los archivos indican que el pago es simulado. En web se descargan y en móvil se abre la hoja para compartir.

## Mapa y exploración

La vista de precios utiliza contornos locales de Natural Earth a escala 1:10 millones, extraídos de world-atlas/countries-10m.json con topojson-client. El archivo coast.json contiene los polígonos de Costa Rica, Nicaragua y Panamá en milésimas de grado, con origen en 86,3° O y 11,45° N. La vista inicial agrupa por provincia y toma el menor precio de cada grupo. La ficha individual permite abrir OpenStreetMap bajo demanda.

El historial de sesión conserva hasta ocho fichas y tres búsquedas recientes en memoria. Las sugerencias reutilizan los filtros sin las fechas y se ordenan por valoración. Se pueden borrar desde Inicio. Las cuentas no comparten el historial.
