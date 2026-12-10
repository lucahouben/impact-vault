const { parseCookies } = require('./_shared/cookies');
const { getAccessToken, refresh, accessCookie, DRIVE_BASE } = require('./_shared/gdrive');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const cookies = parseCookies(event.headers.cookie);
  if (cookies.iv_auth !== '1') {
    return { statusCode: 401, body: 'Not logged in' };
  }

  const id = (event.queryStringParameters || {}).id;
  if (!id) {
    return { statusCode: 400, body: 'Missing id' };
  }

  let token;
  let setCookies = [];
  const tokenResult = await getAccessToken(cookies);
  token = tokenResult.token;
  setCookies = tokenResult.setCookies;

  if (!token) {
    return { statusCode: 401, body: 'Google not connected' };
  }

  const doFetch = async (t) =>
    fetch(`${DRIVE_BASE}/files/${id}?alt=media`, {
      headers: { Authorization: `Bearer ${t}` },
    });

  let res = await doFetch(token);
  if (res.status === 401 && cookies.iv_refresh) {
    try {
      const t = await refresh(cookies.iv_refresh);
      setCookies.push(accessCookie(t.access_token, t.expires_in));
      res = await doFetch(t.access_token);
    } catch (e) {
      return { statusCode: 401, body: 'Google session expired' };
    }
  }

  if (!res.ok) {
    return { statusCode: res.status, body: 'Could not fetch file' };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const headers = {
    'Content-Type': res.headers.get('content-type') || 'application/octet-stream',
    'Cache-Control': 'private, max-age=3600',
  };
  if (setCookies.length) headers['Set-Cookie'] = setCookies;

  const response = {
    statusCode: 200,
    headers,
    body: buf.toString('base64'),
    isBase64Encoded: true,
  };
  if (setCookies.length) {
    response.multiValueHeaders = { 'Set-Cookie': setCookies };
  }
  return response;
};
