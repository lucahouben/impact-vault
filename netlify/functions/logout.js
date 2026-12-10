const { serializeCookie } = require('./_shared/cookies');

function clear(name) {
  return serializeCookie(name, '', { path: '/', maxAge: 0 });
}

exports.handler = async () => {
  return {
    statusCode: 302,
    headers: { Location: '/index.html' },
    multiValueHeaders: {
      'Set-Cookie': [
        clear('iv_auth'),
        clear('iv_access'),
        clear('iv_refresh'),
        clear('iv_oauth_state'),
      ],
    },
  };
};
