# Configurar Supabase para Mi SPAcio

1. En Supabase, abre **Project Settings → API** y copia el **Project URL** y la clave **publishable** (o `anon` si aparece con ese nombre) en `supabase-config.js`.
2. Sustituye `REEMPLAZAR_CORREO_DUENA` por el correo exacto de la dueña.
3. En **Authentication → Users**, crea el usuario de la dueña con correo y contraseña. Usa la misma cuenta en sus dispositivos.
4. La tabla `blocked_slots`, sus políticas RLS y la publicación Realtime se crean con `supabase-schema.sql`. Si ya ejecutaste el SQL en el Dashboard, no lo ejecutes de nuevo.
5. Sirve la página mediante HTTP/HTTPS, no con `file://`. Agrega el dominio de la página en **Authentication → URL Configuration → Site URL / Redirect URLs** si Supabase lo solicita.

La clave publishable/anon es apta para el navegador con RLS configurado. Nunca uses `service_role` ni una clave secret en estos archivos.
