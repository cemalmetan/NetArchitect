# Security Policy

## Supported versions

Security fixes are made on the `main` branch and included in the next release. Please keep your
installation up to date.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report vulnerabilities privately through GitHub:
**Security → Report a vulnerability** on the
[repository page](https://github.com/cemalmetan/NetArchitect/security/advisories/new).

Please include:

- what is affected and how it can be exploited,
- steps to reproduce (a proof of concept if possible),
- the version or commit you tested.

You will get an answer within a few days. Once a fix is ready we will publish it together with a
security advisory and credit you, unless you prefer to stay anonymous.

## Deployment notes

- Keep `APP_DEBUG=false` and `APP_ENV=production` on public servers.
- Serve the app over **HTTPS**; access tokens are sent with every request.
- Back up `APP_KEY` and `JWT_SECRET` and keep them private — project data, including device
  credentials, is encrypted with `APP_KEY`.
- Behind a reverse proxy set `TRUSTED_PROXIES` so failed-login limits see the real client IP.
- Uploaded photos are public to anyone with the link, and the access token is kept in
  `localStorage`; see "Known limitations" in the README.
- The development account `test@example.com` is created only when `APP_ENV=local`.
