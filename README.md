# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite. Employees can register; other business features are not built yet.

## Getting started

Requires Node.js 22.9 or newer.

`better-sqlite3` is kept on version 12 because the prebuilt Linux binary of version 13 needs glibc 2.33 or newer and fails to load on older systems such as Ubuntu 20.04.

```bash
npm install
npm run dev
```

Check that the server is running:

```bash
curl -i http://localhost:3000/health
```

It answers `200 {"status":"ok"}`, or `503 {"status":"error"}` if the database is unavailable.

## API

### `POST /auth/register`

Registers an Employee. It is public and does not log the Employee in.

```bash
curl -i http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"olena","password":"correct horse battery"}'
```

It answers `201 {"id":1,"username":"olena","role":"staff"}`.

- `username`: 3 to 32 characters from Latin letters, digits, `.`, `_` and `-`. It is stored in lowercase and is unique regardless of letter case.
- `password`: 12 to 128 characters of any kind. Only a salted `scrypt` hash is stored.

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | The body is malformed JSON, or a field is missing or breaks the rules |
| `409` | `USERNAME_TAKEN` | The username is already registered |

### Open registration

Anyone who can reach the API can register, without approval or an invitation. Every new Employee gets the Staff Role, and a `role` in the request has no effect. To keep outsiders away from the data, restrict network access to the API. See [ADR-0002](docs/adr/0002-open-registration.md).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the server and restart it on changes |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types |
| `npm run db:generate` | Generate a migration from the table schemas |

## Configuration

Set these as environment variables or in an optional `.env` file (see `.env.example`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite database file, created on first start |

## Structure

```
src/
  features/      one folder per domain: routes, logic, tables and tests
    auth/        Employees and registration
    health/
  shared/        technical code without business logic
    config.ts    environment variables
    db/          database connection and migrations
    http/        error responses
  app.ts         builds the Express app from the features
  server.ts      entry point
drizzle/         generated migrations, applied when the server starts
```

Each feature defines its tables in `<feature>.schema.ts`.

Errors use one format: `{"error":{"code":"...","message":"..."}}`. `/health` keeps its own format.
