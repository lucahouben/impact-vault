document.addEventListener('DOMContentLoaded', () => {
  if (document.cookie.split(';').some((c) => c.trim().startsWith('iv_auth=1'))) {
    location.replace('/dashboard.html');
    return;
  }

  const form = document.getElementById('login-form');
  const error = document.getElementById('error');
  const input = document.getElementById('password');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: input.value }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      location.replace('/dashboard.html');
    } else {
      error.hidden = false;
      input.value = '';
    }
  });
});
