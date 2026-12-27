# CroAlquileres v2

Aplicación de demostración para buscar y reservar alojamientos en Costa Rica. Es un proyecto independiente de los cuatro repositorios universitarios. Usa datos ficticios y [fotos ilustrativas](docs/fotos.md). No pide tarjetas ni procesa dinero.

- [Demo local](http://127.0.0.1:4100/) una vez compilada
- [Expo para desarrollo web](http://localhost:8082/)
- [Swagger UI](http://127.0.0.1:4100/docs/) · [OpenAPI](http://127.0.0.1:4100/openapi.json) · [Estado de la API](http://127.0.0.1:4100/health)
- [Arquitectura y reglas de reserva](docs/arquitectura.md)

## Probar la demo

Podés guardar favoritos locales como visitante. Al ingresar se muestra la lista de la cuenta por separado. En Cuenta o Perfil, abrí Configuración para cambiar el idioma, el tema y la moneda. Las fotos, los servicios y las coberturas son ilustrativos.

Ingresá con **ana@demo.test** o **luis@demo.test** y la clave generada en `.local/secure/demo.txt`. También podés crear una cuenta local. No uses contraseñas personales.

1. Elegí fechas disponibles en el calendario de inicio y abrí Casa Brisa. En pantallas pequeñas, los selectores de ubicación se encuentran en Filtros. Tocá la foto de la ficha para abrir la galería.
2. Para una noche de USD 85, el seguro Esencial de USD 12 da un total de USD 97.
3. Elegí fechas, huéspedes y seguro opcional. Confirmá el pago simulado en el resumen. Si quedó pendiente, tenés 15 minutos para confirmar desde Mis viajes.
4. Probá las mismas fechas desde la otra cuenta en una ventana privada. Al cancelar la primera reserva se liberan las noches.
5. Ingresá como Luis y abrí Cuenta, Mis alojamientos. Administra Villa Palma y Casa Arena: podés editar la ficha, subir fotos, definir temporadas y bloquear fechas. Cualquier cuenta puede publicar los suyos.
6. En el inicio, tocá Fechas para ver solo lo disponible. En Cuenta podés cambiar los precios a colones.

En **Mis viajes** podés consultar estadías próximas, en curso, pasadas e inactivas. Cancelar requiere confirmar la acción.

En **Perfil → Mis alojamientos**, la ocupación mensual cuenta las noches confirmadas sobre las noches del mes menos los bloqueos manuales de cada propiedad. Se consideran todas las propiedades propias, incluso las ocultas. Si no hay noches disponibles, se muestra un guion. Los ingresos simulados corresponden al total de las reservas confirmadas con entrada ese mes después de descuentos y sin seguro. Si la estadía cruza de mes, se reparten las noches y se cuenta el ingreso una sola vez.

Para probar **Mensajes**, abrí dos sesiones en navegadores separados. Desde Ana, buscá Villa Palma, tocá Contactar al anfitrión y escribí una consulta. Luis podrá responder desde Mensajes. La campana muestra los mensajes pendientes de lectura y los avisos de las reservas. Los alojamientos sin anfitrión asignado no muestran el botón de contacto.

En Inicio, podés consultar el mapa de precios y filtrar por servicios. Al limpiar los filtros se muestran recomendaciones según la actividad de esta sesión. En Favoritos podés comparar hasta tres alojamientos. En Mis viajes, las reservas confirmadas tienen un comprobante PDF simulado.

Cada pantalla tiene su dirección, por ejemplo /viajes o /alojamiento/ID, así que se puede compartir, recargar y volver con el botón Atrás.

## MongoDB local con autenticación

La aplicación usa la base `cro_v2` en 127.0.0.1, puerto 27031. Los datos y las claves se guardan fuera de Git en `.local/secure`. Conservá esa carpeta protegida y respaldá las claves junto con la base. Las instalaciones anteriores no se sincronizan.

En Windows, desde la raíz del proyecto, iniciá MongoDB Server en una terminal con `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\mongo-secure.ps1`. Dejala abierta. Si ya está en ejecución, pasá directamente a la aplicación.

En una instalación nueva con Node 22.13 o superior ejecutá lo siguiente en otra terminal. Conservá tus archivos de configuración si ya existen. El script de preparación genera claves aleatorias únicamente la primera vez.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
if (!(Test-Path apps/mobile/.env)) { Copy-Item apps/mobile/.env.example apps/mobile/.env }
node scripts/setup-mongo.mjs
npm run seed
npm run seed:demo
npm run build
npm start
```

Para volver a abrir la aplicación compilada basta con iniciar MongoDB y ejecutar `npm start`. Para desarrollar en Expo usá `npm run dev`. La clave demo se aplica a las cuentas sembradas y cada contraseña se guarda con bcrypt.

En Compass creá una conexión a `mongodb://127.0.0.1:27031/cro_v2?authSource=cro_v2&directConnection=true`. En autenticación elegí usuario y contraseña, usá `cro_compass` y la clave de `.local/secure/compass.txt`. Este usuario puede leer toda la base, incluidos los datos privados. Reservá `cro_manager` para administrar usuarios. La API exige el rol `cro_runtime` de `cro_api` para operar en esta base.

## Docker Compose opcional

Con Docker Desktop iniciado y el puerto 4100 libre, ejecutá `node scripts/docker-secrets.mjs` y después `docker compose --profile demo up --build -d --wait`. Esta demo tiene un volumen independiente, genera sus propias claves bajo `.local/docker` y deja MongoDB dentro de la red de Docker. Abrí http://127.0.0.1:4100/ y usá la clave de `.local/docker/demo.txt`. Para detenerla conservando los datos ejecutá `docker compose --profile demo down`.

## Correos y servicios externos

La API envía correos al confirmar o cancelar, el día antes de la entrada y para recuperar la contraseña. Usa el servidor definido en SMTP_URL y arma los enlaces con PUBLIC_URL. En desarrollo, sin SMTP_URL, los guarda como texto en .local/secure/mail. En producción, sin SMTP_URL, no se envían y queda un aviso en el registro.

El tipo de cambio es una referencia de [Exchange Rate API](https://www.exchangerate-api.com), no la del Banco Central. La API lo consulta como máximo cada 6 horas y no envía datos de usuarios. El mapa es de OpenStreetMap y solo se carga cuando alguien lo pide.

## Aplicación móvil

El cliente está en apps/mobile, con Expo SDK 55. Para Android o iOS configurá EXPO_PUBLIC_API_URL en apps/mobile/.env con una URL de la API accesible desde el dispositivo que termine en /api/v1. La dirección 127.0.0.1 pertenece al dispositivo que la usa. En un emulador Android estándar se puede usar http://10.0.2.2:4100/api/v1. Para equipos físicos usá un endpoint HTTPS de desarrollo. No expongas MongoDB.

Con MongoDB y `npm run api` activos, ejecutá `npm run mobile` en otra terminal. Usá un cliente compatible con SDK 55. Con EXPO_PUBLIC_WEB_URL los enlaces compartidos desde el celular abren la web; sin ella usan croalquileres://, que requiere la aplicación instalada. Las variables EXPO_PUBLIC_* se incrustan en el cliente y no deben contener secretos.

## Calidad y publicación

- `npm test` ejecuta Vitest y Supertest contra MongoDB en 127.0.0.1:27029 (iniciá `mongo-local.ps1` solo para pruebas aisladas). Crea una base efímera con nombre aleatorio y elimina únicamente esa base al finalizar.
- `npm run typecheck` comprueba TypeScript estricto. `npm run format` aplica Prettier.
- `npm run build` valida los tipos y exporta la web a apps/mobile/dist.
- GitHub Actions define pruebas y compilación para push y pull request. Se activa al subir el repositorio a GitHub.
- Usá HTTPS para PUBLIC_URL y WEB_ORIGINS en producción y configurá TRUST_PROXY únicamente con el número de proxies de confianza. Serví la web y la API en el mismo sitio. La API exige TLS con certificado válido para MongoDB en producción. Omití parámetros TLS de la URI y definí MONGO_PASSWORD_FILE en el servidor.
- La compilación web revisa variables públicas y archivos exportados. Las únicas variables públicas admitidas son EXPO_PUBLIC_API_URL y EXPO_PUBLIC_WEB_URL. Para verificar una exportación móvil ejecutá `node scripts/check-public.mjs ruta/relativa/de/exportacion`.
- Sin NODE_ENV la API usa producción. Rechaza bases con cuentas demo y deshabilita la semilla, las reservas y los cobros simulados. La documentación interactiva solo se sirve en desarrollo. No hay webhooks ni suscripciones reales.

## Alcance

Se reconstruyeron las funciones principales sobre un esquema nuevo. No se importaron usuarios, pagos, registros históricos ni credenciales de la versión universitaria. Las ubicaciones se obtienen del catálogo y las pólizas son ejemplos locales. Las propiedades iniciales salen de la semilla y las demás se publican desde el panel. No hay verificación de correo, moderación de publicaciones ni conexión con una entidad bancaria.
