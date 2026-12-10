const { buildAuthUrl } = require('./_shared/gdrive');
const { serializeCookie } = require('./_shared/cookies');

exports.handler = async () => {
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const url = buildAuthUrl(state);
  return {
    statusCode: 302,
    headers: {
      Location: url,
      'Set-Cookie': serializeCookie('iv_oauth_state', state, {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: 600,
      }),
    },
  };
};
