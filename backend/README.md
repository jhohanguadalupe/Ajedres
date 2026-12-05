# Backend social de Ajedres

Este Worker guarda las cuentas, sesiones, amistades y notificaciones en D1. Las contraseñas nunca se guardan en texto normal: se derivan con PBKDF2 y un salt aleatorio. El navegador conserva solo un token de sesión revocable durante 30 días.

## Preparación en Cloudflare

1. Instala Node.js si aún no está instalado.
2. Desde esta carpeta ejecuta `npx wrangler login` y autoriza tu cuenta de Cloudflare.
3. Ejecuta `npx wrangler d1 create ajedres-social`.
4. Cloudflare devolverá el `database_id`. Pégalo en `database_id` de `wrangler.toml`.
5. Ejecuta `npx wrangler d1 migrations apply ajedres-social --remote`.
6. Ejecuta `npx wrangler deploy`.

El API se publicará como `https://ajedres-social-api.jhohanguadalupe.workers.dev`. El frontend de Ajedres ya apunta a esa dirección. Si Cloudflare ofrece otro subdominio de cuenta, actualiza `SOCIAL_API_URL` al inicio de `game.js`.

La base de datos debe quedar asociada al binding `DB` del Worker. La migración crea las tablas y los índices necesarios.
