const { parseCookies } = require('./_shared/cookies');
const { getAccessToken, refresh, accessCookie, DRIVE_BASE } = require('./_shared/gdrive');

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

  const folderId = (event.queryStringParameters || {}).id || 'root';

  let token;
  let setCookies = [];
  const tokenResult = await getAccessToken(cookies);
  token = tokenResult.token;
  setCookies = tokenResult.setCookies;

  if (!token) {
    return json(401, { error: 'Google not connected' });
  }

  let data;
  try {
    data = await listChildren(folderId, token);
  } catch (e) {
    if (e.unauthorized && cookies.iv_refresh) {
      try {
        const t = await refresh(cookies.iv_refresh);
        setCookies.push(accessCookie(t.access_token, t.expires_in));
        data = await listChildren(folderId, t.access_token);
      } catch (e2) {
        return json(401, { error: 'Google session expired' });
      }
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
      folders,
      files: items,
      nextPageToken: data.nextPageToken || null,
    }),
  };
};
