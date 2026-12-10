const { exchangeCode, accessCookie, refreshCookie } = require('./_shared/gdrive');
const { parseCookies } = require('./_shared/cookies');

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const cookies = parseCookies(event.headers.cookie);

  if (q.error) {
    return {
      statusCode: 302,
      headers: { Location: '/dashboard.html?error=denied' },
    };
  }

  if (!q.code || !q.state || q.state !== cookies.iv_oauth_state) {
    return { statusCode: 400, body: 'Invalid OAuth state' };
  }

  try {
    const t = await exchangeCode(q.code);
    const setCookies = [accessCookie(t.access_token, t.expires_in)];
    if (t.refresh_token) {
      setCookies.push(refreshCookie(t.refresh_token));
    }
    return {
      statusCode: 302,
      headers: { Location: '/dashboard.html' },
      multiValueHeaders: { 'Set-Cookie': setCookies },
    };
  } catch (e) {
    return { statusCode: 500, body: `OAuth failed: ${e.message}` };
  }
};
