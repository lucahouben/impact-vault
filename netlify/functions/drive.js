const { parseCookies } = require('./_shared/cookies');
const {
  getAccessToken,
  refresh,
  accessCookie,
  DRIVE_BASE,
  isWithinTree,
  resolveRoot,
} = require('./_shared/gdrive');

const FILES_FIELDS =
  'nextPageToken, files(id, name, mimeType, thumbnailLink, webViewLink, size, modifiedTime)';

function json(statusCode, obj, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(obj),
  };
}

async function listChildren(folderId, token) {
  const q = `'${folderId}' in parents and trashed=false`;
  const url = `${DRIVE_BASE}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(
    FILES_FIELDS
  )}&orderBy=name&pageSize=1000`;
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

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return json(405, { error: 'Method Not Allowed' });
  }

  const cookies = parseCookies(event.headers.cookie);
  if (cookies.iv_auth !== '1') {
    return json(401, { error: 'Not logged in' });
  }

  const rawId = (event.queryStringParameters || {}).id || 'root';

  let token;
  let setCookies = [];
  const tokenResult = await getAccessToken(cookies);
  token = tokenResult.token;
  setCookies = tokenResult.setCookies;

  if (!token) {
    return json(401, { error: 'Google not connected' });
  }

  async function doWork(id, t) {
    const root = await resolveRoot(t);

    let targetId = root.rootId;
    if (id !== 'root') {
      const within = await isWithinTree(id, root.rootId, t);
      if (!within) {
        const err = new Error('Forbidden');
        err.forbidden = true;
        throw err;
      }
      targetId = id;
    }

    const data = await listChildren(targetId, t);
    return { data, root: { id: root.rootId, name: root.name } };
  }

  let data;
  let root;
  try {
    const result = await doWork(rawId, token);
    data = result.data;
    root = result.root;
  } catch (e) {
    if (e.unauthorized && cookies.iv_refresh) {
      try {
        const t = await refresh(cookies.iv_refresh);
        setCookies.push(accessCookie(t.access_token, t.expires_in));
        const result = await doWork(rawId, t.access_token);
        data = result.data;
        root = result.root;
      } catch (e2) {
        if (e2.notFound) return json(404, { error: e2.message });
        if (e2.forbidden) return json(403, { error: e2.message });
        return json(401, { error: 'Google session expired' });
      }
    } else if (e.notFound) {
      return json(404, { error: e.message });
    } else if (e.forbidden) {
      return json(403, { error: e.message });
    } else {
      return json(500, { error: e.message });
    }
  }

  const files = data.files || [];
  const folders = files.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
  const items = files.filter((f) => f.mimeType !== 'application/vnd.google-apps.folder');

  let multiValueHeaders;
  if (setCookies.length) {
    multiValueHeaders = { 'Set-Cookie': setCookies };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    multiValueHeaders,
    body: JSON.stringify({
      root,
      folders,
      files: items,
      nextPageToken: data.nextPageToken || null,
    }),
  };
};
