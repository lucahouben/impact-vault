const { serializeCookie } = require('./_shared/cookies');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    body = {};
  }

  const expected = process.env.SITE_PASSWORD || 'kaas';

  if (body.password === expected) {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': serializeCookie('iv_auth', '1', {
          path: '/',
          sameSite: 'Lax',
          maxAge: 60 * 60 * 24 * 30,
        }),
      },
      body: JSON.stringify({ ok: true }),
    };
  }

  return {
    statusCode: 401,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ok: false, error: 'Wrong password' }),
  };
};
