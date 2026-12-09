<!-- Records diagnostic steps for common setup and runtime failures. -->
# Troubleshooting

Internal notes for Damoon engineers running Damoon Customer Panel locally.

## The server exits immediately

- Confirm MongoDB is running and `MONGODB_URI` is reachable.
- Confirm `.env` exists and `DEVELOPER_EMAIL`, `DEVELOPER_USERNAME`, and
  `DEVELOPER_PASSWORD` are set. The developer account is seeded on startup.

## Login redirects forever

- Check that the session cookie is not blocked.
- Confirm `SESSION_SECRET` is set and stable between restarts.
- Confirm the MongoDB `sessions` collection is writable.

## Didar sync returns an error

- Set the Didar API key in **Developer → Panel settings**, not in git.
- Confirm outbound HTTPS to `https://app.didar.me` is allowed.

## CSS or JavaScript looks stale

Run a clean client build:

```bash
npm run css:build
npm run js:build
```

Or use `npm run dev` so both watchers stay active.

## TypeScript errors in CI

Run the same check locally:

```bash
npm run typecheck
```
