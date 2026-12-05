const SESSION_DAYS = 30;
// Cloudflare Workers limits PBKDF2 derivations to 100,000 iterations.
const PASSWORD_ITERATIONS = 100000;
const APP_ORIGIN = 'https://ajedres.jhohanguadalupe.workers.dev';
let googleJwkCache = { expiresAt: 0, keys: [] };

function responseJson(data, status = 200, origin = APP_ORIGIN) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'access-control-allow-origin': origin,
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'vary': 'Origin'
        }
    });
}

function fail(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function randomId(bytes = 24) {
    const data = crypto.getRandomValues(new Uint8Array(bytes));
    return toBase64Url(data);
}

function toBase64Url(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

async function digest(value) {
    return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

async function passwordHash(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromBase64Url(salt), iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' }, key, 256);
    return toBase64Url(new Uint8Array(bits));
}

function constantTimeEqual(left, right) {
    if (left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    return difference === 0;
}

function allowedOrigin(request) {
    const origin = request.headers.get('origin');
    if (!origin || origin === APP_ORIGIN) return APP_ORIGIN;
    throw fail('Origen no permitido.', 403);
}

async function bodyJson(request) {
    try { return await request.json(); } catch { throw fail('El cuerpo de la solicitud no es válido.'); }
}

function validateUsername(value) {
    const username = String(value || '').trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
        throw fail('El usuario debe tener entre 3 y 20 caracteres: letras, números o guion bajo.');
    }
    return { username, key: username.toLowerCase() };
}

async function createSession(db, userId) {
    const token = randomId(32);
    const expiry = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
    await db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .bind(await digest(token), userId, expiry).run();
    return { token, expiresAt: expiry };
}

async function authenticate(request, db) {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) throw fail('Inicia sesión para continuar.', 401);
    const user = await db.prepare(`SELECT users.id, users.username, sessions.expires_at
        FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?`).bind(await digest(token)).first();
    if (!user || user.expires_at <= Math.floor(Date.now() / 1000)) {
        if (user) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
        throw fail('Tu sesión venció. Inicia sesión otra vez.', 401);
    }
    return user;
}

async function optionalAuthenticate(request, db) {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    return authenticate(request, db);
}

async function googleJwks(forceRefresh = false) {
    if (!forceRefresh && googleJwkCache.expiresAt > Date.now()) return googleJwkCache.keys;
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!response.ok) throw fail('No se pudo validar la respuesta de Google. Inténtalo de nuevo.', 502);
    const data = await response.json();
    const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1] || 3600);
    googleJwkCache = { keys: data.keys || [], expiresAt: Date.now() + Math.max(60, maxAge) * 1000 };
    return googleJwkCache.keys;
}

async function verifyGoogleCredential(credential, clientId) {
    if (!clientId) throw fail('El acceso con Google aún no está configurado en el servidor.', 503);
    const parts = String(credential || '').split('.');
    if (parts.length !== 3) throw fail('La respuesta de Google no es válida.', 401);
    let header, claims;
    try {
        const decoder = new TextDecoder();
        header = JSON.parse(decoder.decode(fromBase64Url(parts[0])));
        claims = JSON.parse(decoder.decode(fromBase64Url(parts[1])));
    } catch { throw fail('La respuesta de Google no es válida.', 401); }
    if (header.alg !== 'RS256' || !header.kid) throw fail('La firma de Google no es válida.', 401);
    let jwk = (await googleJwks()).find(key => key.kid === header.kid);
    if (!jwk) jwk = (await googleJwks(true)).find(key => key.kid === header.kid);
    if (!jwk) throw fail('No se pudo verificar la firma de Google.', 401);
    const publicKey = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const validSignature = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, publicKey, fromBase64Url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    const now = Math.floor(Date.now() / 1000);
    const issuerValid = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
    if (!validSignature || claims.aud !== clientId || !issuerValid || !claims.sub || !claims.exp || claims.exp <= now || (claims.iat && claims.iat > now + 60)) {
        throw fail('No se pudo verificar tu sesión de Google. Vuelve a intentarlo.', 401);
    }
    return claims;
}

function usernameBase(claims) {
    const source = String(claims.name || claims.email?.split('@')[0] || 'Jugador')
        .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]/g, '')
        .slice(0, 20);
    return source.length >= 3 ? source : `Jugador${source}`.slice(0, 20);
}

async function uniqueUsername(db, claims) {
    const base = usernameBase(claims);
    for (let attempt = 0; attempt < 8; attempt++) {
        const suffix = attempt ? `_${randomId(3).slice(0, 4)}` : '';
        const username = `${base.slice(0, 20 - suffix.length)}${suffix}`;
        const exists = await db.prepare('SELECT 1 FROM users WHERE username_key = ?').bind(username.toLowerCase()).first();
        if (!exists) return username;
    }
    throw fail('No se pudo crear un nombre de usuario. Vincula Google desde una cuenta existente.', 409);
}

async function isFriend(db, first, second) {
    const low = first < second ? first : second;
    const high = first < second ? second : first;
    return Boolean(await db.prepare('SELECT 1 FROM friendships WHERE user_low = ? AND user_high = ?')
        .bind(low, high).first());
}

async function route(request, env) {
    const origin = allowedOrigin(request);
    if (request.method === 'OPTIONS') return new Response(null, {
        status: 204,
        headers: {
            'access-control-allow-origin': origin,
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-max-age': '86400',
            'vary': 'Origin'
        }
    });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    const db = env.DB;

    if (path === '/api/register' && request.method === 'POST') {
        const body = await bodyJson(request);
        const { username, key } = validateUsername(body.username);
        const password = String(body.password || '');
        if (password.length < 10 || password.length > 128) throw fail('La contraseña debe tener entre 10 y 128 caracteres.');
        const id = crypto.randomUUID();
        const salt = randomId(16);
        const hash = await passwordHash(password, salt);
        try {
            await db.prepare('INSERT INTO users (id, username, username_key, password_salt, password_hash) VALUES (?, ?, ?, ?, ?)')
                .bind(id, username, key, salt, hash).run();
        } catch (error) {
            if (String(error).includes('UNIQUE')) throw fail('Ese nombre de usuario ya está ocupado.', 409);
            throw error;
        }
        const session = await createSession(db, id);
        return responseJson({ token: session.token, expiresAt: session.expiresAt, user: { id, username } }, 201, origin);
    }

    if (path === '/api/login' && request.method === 'POST') {
        const body = await bodyJson(request);
        const { key } = validateUsername(body.username);
        const password = String(body.password || '');
        if (password.length > 128) throw fail('Usuario o contraseña incorrectos.', 401);
        const clientAddress = request.headers.get('cf-connecting-ip') || 'unknown';
        const loginKey = await digest(`${clientAddress}:${key}`);
        const cutoff = Math.floor(Date.now() / 1000) - 600;
        await db.prepare('DELETE FROM login_attempts WHERE created_at < ?').bind(cutoff).run();
        const attempts = await db.prepare('SELECT COUNT(*) AS total FROM login_attempts WHERE login_key = ? AND created_at >= ?')
            .bind(loginKey, cutoff).first();
        if (attempts.total >= 10) throw fail('Demasiados intentos. Espera 10 minutos antes de volver a probar.', 429);
        const user = await db.prepare('SELECT id, username, password_salt, password_hash FROM users WHERE username_key = ?')
            .bind(key).first();
        const candidate = await passwordHash(password, user?.password_salt || 'AAAAAAAAAAAAAAAAAAAAAA');
        if (!user || !constantTimeEqual(candidate, user.password_hash)) {
            await db.prepare('INSERT INTO login_attempts (login_key, created_at) VALUES (?, ?)')
                .bind(loginKey, Math.floor(Date.now() / 1000)).run();
            throw fail('Usuario o contraseña incorrectos.', 401);
        }
        await db.prepare('DELETE FROM login_attempts WHERE login_key = ?').bind(loginKey).run();
        const session = await createSession(db, user.id);
        return responseJson({ token: session.token, expiresAt: session.expiresAt, user: { id: user.id, username: user.username } }, 200, origin);
    }

    if (path === '/api/google/login' && request.method === 'POST') {
        const body = await bodyJson(request);
        const claims = await verifyGoogleCredential(body.credential, env.GOOGLE_CLIENT_ID);
        const currentUser = await optionalAuthenticate(request, db);
        const linked = await db.prepare(`SELECT users.id, users.username FROM google_accounts
            JOIN users ON users.id = google_accounts.user_id WHERE google_accounts.google_sub = ?`)
            .bind(claims.sub).first();

        if (linked && currentUser && linked.id !== currentUser.id) {
            throw fail('Este Google ya está vinculado a otra cuenta de Ajedres. Cierra sesión y entra con esa cuenta.', 409);
        }

        let user = linked;
        let created = false;
        let linkedNow = false;
        if (!user && currentUser) {
            await db.prepare('INSERT INTO google_accounts (google_sub, user_id) VALUES (?, ?)')
                .bind(claims.sub, currentUser.id).run();
            user = currentUser;
            linkedNow = true;
        } else if (!user) {
            const id = crypto.randomUUID();
            const username = await uniqueUsername(db, claims);
            const salt = randomId(16);
            const unusablePasswordHash = await passwordHash(randomId(32), salt);
            await db.batch([
                db.prepare('INSERT INTO users (id, username, username_key, password_salt, password_hash) VALUES (?, ?, ?, ?, ?)')
                    .bind(id, username, username.toLowerCase(), salt, unusablePasswordHash),
                db.prepare('INSERT INTO google_accounts (google_sub, user_id) VALUES (?, ?)').bind(claims.sub, id)
            ]);
            user = { id, username };
            created = true;
        }

        const session = await createSession(db, user.id);
        return responseJson({
            token: session.token,
            expiresAt: session.expiresAt,
            user: { id: user.id, username: user.username, googleLinked: true },
            created,
            linked: linkedNow
        }, created ? 201 : 200, origin);
    }

    const user = await authenticate(request, db);

    if (path === '/api/logout' && request.method === 'POST') {
        const token = request.headers.get('authorization').replace(/^Bearer\s+/i, '').trim();
        await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
        return responseJson({ ok: true }, 200, origin);
    }

    if (path === '/api/me' && request.method === 'GET') {
        const friends = await db.prepare(`SELECT users.id, users.username FROM friendships
            JOIN users ON users.id = CASE WHEN friendships.user_low = ? THEN friendships.user_high ELSE friendships.user_low END
            WHERE friendships.user_low = ? OR friendships.user_high = ? ORDER BY users.username_key`)
            .bind(user.id, user.id, user.id).all();
        const googleAccount = await db.prepare('SELECT 1 FROM google_accounts WHERE user_id = ?').bind(user.id).first();
        return responseJson({ user: { id: user.id, username: user.username, googleLinked: Boolean(googleAccount) }, friends: friends.results }, 200, origin);
    }

    if (path === '/api/users/search' && request.method === 'GET') {
        const query = String(url.searchParams.get('q') || '').trim().toLowerCase();
        if (query.length < 2 || query.length > 20) return responseJson({ users: [] }, 200, origin);
        const matches = await db.prepare(`SELECT id, username FROM users
            WHERE username_key LIKE ? ESCAPE '\\' AND id != ? ORDER BY username_key LIMIT 10`)
            .bind(query.replace(/[\\%_]/g, '\\$&') + '%', user.id).all();
        return responseJson({ users: matches.results }, 200, origin);
    }

    if (path === '/api/friends/requests' && request.method === 'POST') {
        const body = await bodyJson(request);
        const { key } = validateUsername(body.username);
        const target = await db.prepare('SELECT id FROM users WHERE username_key = ?').bind(key).first();
        if (!target) throw fail('No encontramos ese usuario.', 404);
        if (target.id === user.id) throw fail('No puedes enviarte una solicitud a ti mismo.');
        if (await isFriend(db, user.id, target.id)) throw fail('Ya son amigos.');
        const reverse = await db.prepare(`SELECT id, status FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`)
            .bind(target.id, user.id).first();
        if (reverse?.status === 'pending') throw fail('Este usuario ya te envió una solicitud. Acéptala desde el buzón.');
        const existing = await db.prepare(`SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND status = 'pending'`)
            .bind(user.id, target.id).first();
        if (existing) throw fail('Ya enviaste una solicitud a este usuario.');
        await db.prepare(`INSERT INTO friend_requests (id, from_user_id, to_user_id, status)
            VALUES (?, ?, ?, 'pending') ON CONFLICT(from_user_id, to_user_id) DO UPDATE SET status = 'pending', id = excluded.id, created_at = CURRENT_TIMESTAMP`)
            .bind(crypto.randomUUID(), user.id, target.id).run();
        return responseJson({ ok: true }, 201, origin);
    }

    if (path === '/api/friends/respond' && request.method === 'POST') {
        const body = await bodyJson(request);
        const accepted = body.accept === true;
        const requestRow = await db.prepare(`SELECT id, from_user_id FROM friend_requests
            WHERE id = ? AND to_user_id = ? AND status = 'pending'`).bind(body.requestId, user.id).first();
        if (!requestRow) throw fail('La solicitud ya no está disponible.', 404);
        if (accepted) {
            const low = user.id < requestRow.from_user_id ? user.id : requestRow.from_user_id;
            const high = user.id < requestRow.from_user_id ? requestRow.from_user_id : user.id;
            await db.batch([
                db.prepare(`UPDATE friend_requests SET status = 'accepted' WHERE id = ?`).bind(requestRow.id),
                db.prepare(`INSERT OR IGNORE INTO friendships (user_low, user_high) VALUES (?, ?)`).bind(low, high)
            ]);
        } else {
            await db.prepare(`UPDATE friend_requests SET status = 'rejected' WHERE id = ?`).bind(requestRow.id).run();
        }
        return responseJson({ ok: true }, 200, origin);
    }

    if (path === '/api/invites' && request.method === 'POST') {
        const body = await bodyJson(request);
        const { key } = validateUsername(body.username);
        const target = await db.prepare('SELECT id FROM users WHERE username_key = ?').bind(key).first();
        if (!target || target.id === user.id) throw fail('No encontramos ese amigo.');
        if (!await isFriend(db, user.id, target.id)) throw fail('Primero deben agregarse como amigos.');
        const roomCode = String(body.roomCode || '').toUpperCase();
        if (!/^[A-Z0-9]{6}$/.test(roomCode)) throw fail('El código de sala no es válido.');
        await db.prepare(`UPDATE game_invites SET status = 'expired' WHERE from_user_id = ? AND status = 'pending'`)
            .bind(user.id).run();
        const id = crypto.randomUUID();
        await db.prepare(`INSERT INTO game_invites (id, from_user_id, to_user_id, room_code) VALUES (?, ?, ?, ?)`)
            .bind(id, user.id, target.id, roomCode).run();
        return responseJson({ ok: true, inviteId: id }, 201, origin);
    }

    if (path === '/api/invites/respond' && request.method === 'POST') {
        const body = await bodyJson(request);
        const invite = await db.prepare(`SELECT id, from_user_id, room_code FROM game_invites
            WHERE id = ? AND to_user_id = ? AND status = 'pending'`).bind(body.inviteId, user.id).first();
        if (!invite) throw fail('La invitación ya no está disponible.', 404);
        const status = body.accept === true ? 'accepted' : 'rejected';
        await db.prepare('UPDATE game_invites SET status = ? WHERE id = ?').bind(status, invite.id).run();
        const sender = await db.prepare('SELECT username FROM users WHERE id = ?').bind(invite.from_user_id).first();
        return responseJson({ ok: true, accepted: status === 'accepted', roomCode: status === 'accepted' ? invite.room_code : null, fromUsername: sender?.username }, 200, origin);
    }

    if (path === '/api/inbox' && request.method === 'GET') {
        const [requests, incoming, outgoing] = await Promise.all([
            db.prepare(`SELECT friend_requests.id, users.username FROM friend_requests
                JOIN users ON users.id = friend_requests.from_user_id
                WHERE friend_requests.to_user_id = ? AND friend_requests.status = 'pending' ORDER BY friend_requests.created_at DESC LIMIT 30`)
                .bind(user.id).all(),
            db.prepare(`SELECT game_invites.id, users.username, game_invites.created_at FROM game_invites
                JOIN users ON users.id = game_invites.from_user_id
                WHERE game_invites.to_user_id = ? AND game_invites.status = 'pending' ORDER BY game_invites.created_at DESC LIMIT 20`)
                .bind(user.id).all(),
            db.prepare(`SELECT game_invites.id, users.username, game_invites.status FROM game_invites
                JOIN users ON users.id = game_invites.to_user_id
                WHERE game_invites.from_user_id = ? AND game_invites.status IN ('accepted', 'rejected')
                ORDER BY game_invites.created_at DESC LIMIT 20`).bind(user.id).all()
        ]);
        return responseJson({ requests: requests.results, incomingInvites: incoming.results, outgoingInvites: outgoing.results }, 200, origin);
    }

    throw fail('Ruta no encontrada.', 404);
}

export default {
    async fetch(request, env) {
        let origin = APP_ORIGIN;
        try {
            origin = allowedOrigin(request);
            return await route(request, env);
        } catch (error) {
            return responseJson({ error: error.message || 'Error interno.' }, error.status || 500, origin);
        }
    }
};
