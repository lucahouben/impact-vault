const { serializeCookie } = require('./cookies');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3';

function clientParams() {
  const p = new URLSearchParams();
  p.set('client_id', process.env.GOOGLE_CLIENT_ID);
  p.set('client_secret', process.env.GOOGLE_CLIENT_SECRET);
  return p;
}

function buildAuthUrl(state) {
  const scope = 'https://www.googleapis.com/auth/drive.readonly';
  const qs = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_REDIRECT_URL,
    response_type: 'code',
    scope,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`;
}

async function exchangeCode(code) {
  const p = clientParams();
  p.set('code', code);
  p.set('redirect_uri', process.env.GOOGLE_REDIRECT_URL);
  p.set('grant_type', 'authorization_code');
  const res = await fetch(TOKEN_URL, { method: 'POST', body: p });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || 'token exchange failed');
  }
  return data;
}

async function refresh(refreshToken) {
  const p = clientParams();
  p.set('grant_type', 'refresh_token');
  p.set('refresh_token', refreshToken);
  const res = await fetch(TOKEN_URL, { method: 'POST', body: p });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || 'refresh failed');
  }
  return data;
}

function accessCookie(token, expiresIn) {
  return serializeCookie('iv_access', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: expiresIn || 3600,
  });
}

function refreshCookie(token) {
  return serializeCookie('iv_refresh', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: 60 * 60 * 24 * 365,
  });
}

async function getAccessToken(cookies) {
  const setCookies = [];
  if (cookies.iv_access) {
    return { token: cookies.iv_access, setCookies };
  }
  if (!cookies.iv_refresh) {
    return { token: null, setCookies };
  }
  const t = await refresh(cookies.iv_refresh);
  setCookies.push(accessCookie(t.access_token, t.expires_in));
  return { token: t.access_token, setCookies };
}

const ROOT_NAME = process.env.DRIVE_ROOT_NAME || 'IMPACT';

async function getFileMetadata(id, token) {
  const url = `${DRIVE_BASE}/files/${id}?fields=id,name,parents`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    const err = new Error('unauthorized');
    err.unauthorized = true;
    throw err;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive API ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function findFolderByName(name, token) {
  const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const q = `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `${DRIVE_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=10`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    const err = new Error('unauthorized');
    err.unauthorized = true;
    throw err;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive API ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data.files || [])[0] || null;
}

async function isWithinTree(id, rootId, token) {
  if (id === rootId) return true;
  const seen = new Set();
  let current = id;
  while (current && current !== 'root') {
    if (seen.has(current)) return false;
    seen.add(current);
    const meta = await getFileMetadata(current, token);
    const parents = meta.parents || [];
    if (parents.includes(rootId)) return true;
    if (!parents.length) return false;
    current = parents[0];
  }
  return false;
}

async function resolveRoot(token) {
  let rootId;
  let name;
  if (process.env.DRIVE_ROOT_ID) {
    rootId = process.env.DRIVE_ROOT_ID;
    const meta = await getFileMetadata(rootId, token);
    name = meta.name;
  } else {
    const found = await findFolderByName(ROOT_NAME, token);
    if (!found) {
      const err = new Error(`Folder "${ROOT_NAME}" not found in your Drive`);
      err.notFound = true;
      throw err;
    }
    rootId = found.id;
    name = found.name;
  }
  return { rootId, name };
}

module.exports = {
  TOKEN_URL,
  DRIVE_BASE,
  buildAuthUrl,
  exchangeCode,
  refresh,
  accessCookie,
  refreshCookie,
  getAccessToken,
  getFileMetadata,
  findFolderByName,
  isWithinTree,
  resolveRoot,
};
