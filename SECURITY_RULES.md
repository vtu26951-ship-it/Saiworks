# Security Rules

Use this checklist before changing or deploying the Stitch app.

## Secrets

- Keep secrets only in `.env`; never put passwords, JWT secrets, database URLs, or private keys in frontend files.
- Keep `.env`, `.env.local`, and `.env.*.local` ignored by git.
- Keep `.env.example` with variable names only and no real secret values.
- In production, use a `JWT_SECRET` of at least 32 characters.

## API Protection

- Auth routes are rate limited to 5 requests per 15 minutes per IP/user.
- General API routes are rate limited to 60 requests per minute per IP/user.
- Upload routes are rate limited to 5 requests per minute.
- Admin-only data routes must keep both `authRequired` and `adminRequired`.

## Input And Database Safety

- Validate required fields on the server, not only in the browser.
- Use parameterized MySQL queries with `?` placeholders for every user-provided value.
- Never concatenate user input into SQL.
- Return `400` for validation errors, `401` for unauthenticated users, and `403` for unauthorized users.

## Uploads

- Only allow `.png`, `.jpg`, `.jpeg`, `.webp`, and `.gif` uploads.
- Enforce the 5MB image size limit.
- Never trust the original filename for storage paths.
- Never serve uploaded files as executable code.

## Browser Security

- Keep security headers enabled in `server.js`.
- In production, set `NODE_ENV=production` and `ALLOWED_ORIGIN` to the exact allowed frontend origin(s).
- Do not use wildcard CORS in production.

## Error Handling

- Do not return stack traces or raw database errors to the browser.
- Log server errors locally and return a generic message to users.

## Deployment Gate

- `.env` is not committed.
- Production `JWT_SECRET` is strong.
- MySQL user has only the permissions the app needs.
- HTTPS is enforced by the hosting layer.
- Rate limiting, upload validation, and CORS restrictions are active.
