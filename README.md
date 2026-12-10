# Impact Vault

Band media dashboard. Password-gated login (`kaas`), then a Google Drive
folder browser with inline image / video / audio preview.

## Stack

- Static HTML/JS/CSS (no build step), published from `public/`.
- Netlify Functions for password check, Google OAuth, and Drive API proxying.

## Setup

### 1. Google Cloud project

1. Go to <https://console.cloud.google.com/apis/credentials>.
2. Create an OAuth client ID (type: Web application).
3. Add an authorized redirect URI:

   `https://impact-vault.netlify.app/api/callback`

   (for local dev: `http://localhost:8888/api/callback`)
4. Enable the **Google Drive API**.
5. Copy the client ID and secret.

### 2. Netlify environment variables

In Netlify → Site settings → Environment variables, set:

| Variable              | Value                                             |
| --------------------- | ------------------------------------------------- |
| `SITE_PASSWORD`       | `kaas` (default if unset)                         |
| `GOOGLE_CLIENT_ID`    | your OAuth client ID                              |
| `GOOGLE_CLIENT_SECRET`| your OAuth client secret                          |
| `GOOGLE_REDIRECT_URL` | `https://impact-vault.netlify.app/api/callback`   |

### 3. Local dev

```bash
npm i -g netlify-cli
netlify dev
```

Copy `.env.example` to `.env` and fill in your values; `netlify dev` loads it.

## How it works

- `POST /api/login` checks the password and sets the `iv_auth` cookie.
- `GET /api/auth` starts the Google OAuth flow (scope `drive.readonly`).
- `GET /api/callback` exchanges the code and stores tokens in httpOnly cookies.
- `GET /api/drive?id=<folderId>` lists a folder's subfolders and files.
- `GET /api/media?id=<fileId>` streams file bytes for inline preview.
- `GET /api/logout` clears all cookies.
