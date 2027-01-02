# Mi SPAcio: guía rápida para la dueña

## Publicar cambios

1. Abre la carpeta del sitio en VS Code y edita los archivos.
2. En la terminal ejecuta:

   ```bash
   git add index.html script.js styles.css supabase-schema.sql guia-rapida-duena.md
   git commit -m "Actualizar Mi SPAcio"
   git push origin main
   ```

3. Espera la publicación automática de Vercel y abre el sitio para comprobarlo.

## Preparar el panel seguro y la agenda

1. En Supabase, confirma que existe el usuario de acceso de la dueña con el correo configurado en `supabase-config.js`.
2. Abre **SQL Editor**, copia y ejecuta `supabase-schema.sql`. El script asigna permisos de dueña a ese usuario, protege las acciones en la base de datos y configura la limpieza automática.
3. Comprueba en **Database → Cron Jobs** que existe `expire-booking-holds` (cada minuto). Libera retenciones vencidas y citas de días anteriores según la fecha de Venezuela; las citas de hoy y futuras se conservan. Si el trabajo no aparece, habilita la extensión `pg_cron` y vuelve a ejecutar el bloque de programación del script.
4. No publiques claves `secret` o `service_role`; el navegador debe usar solo una clave `publishable`/`anon`.

## Atender una solicitud

1. La clienta escoge servicio, especialista, día, hora y forma de pago.
2. Al tocar **Reservar cita por WhatsApp**, la base de datos retiene la hora por 15 minutos y guarda de forma privada su nombre, celular, servicio, método de pago, anticipo y código de reserva. El sitio abre WhatsApp con esos datos. Si otra persona ya tomó la hora, debe elegir otra.
3. La clienta paga y envía el comprobante en el chat de WhatsApp antes de que venza el apartado. La solicitud sigue pendiente: una captura no confirma que el dinero llegó.
4. La dueña revisa el código en WhatsApp, comprueba el pago directamente en la cuenta y, en el panel, pulsa **Confirmar cita** en la reserva correspondiente. La hora queda bloqueada hasta que la libere. En las citas confirmadas con celular registrado, puede pulsar **Recordar por WhatsApp** para abrir un mensaje listo al celular de la clienta; debe revisar y enviarlo desde WhatsApp. Las reservas antiguas sin número no tienen ese botón.
5. Las especialistas consultan la agenda pública para ver «Disponible», «Reserva esperando confirmación» o «Reserva confirmada»; esa vista no muestra nombres ni datos de pago. Solo la dueña confirma la cita desde el panel.
6. El panel de la dueña sirve únicamente para confirmar o liberar citas; las solicitudes pendientes aparecen primero. Si la clienta cancela, pulsa **Liberar cita**. Si nadie confirma el pago dentro de los 15 minutos, la retención vence automáticamente. Las citas de fechas pasadas se liberan automáticamente; el cron puede tardar hasta un minuto en limpiar los registros.

## Revisar disponibilidad

Usa **Consultar disponibilidad** al pie del sitio para seleccionar un día y ver el horario público de las tres especialistas. El panel privado permite confirmar o liberar horas.

## Actualizar información del negocio

Antes de publicar, confirma con la dueña los precios, duración, datos de Pago Móvil, nombres y especialidades. Los precios actuales se presentan como referenciales; no se deben inventar duraciones, nombres, fotos ni reseñas. Agrega únicamente fotos y testimonios autorizados.

## Dominio propio (opcional)

En Vercel abre **Project → Settings → Domains**, agrega el dominio comprado por la dueña y configura los registros DNS que Vercel indique en el proveedor del dominio. Espera la validación SSL y luego prueba el sitio con `https://`. No cambies los DNS hasta tener acceso al proveedor y autorización de la dueña.
