# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite. Employees can register, log in and log out, and must be Confirmed to use anything else; other business features are not built yet.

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

Registers an Employee. It is public and does not log the Employee in. A new Employee is not Confirmed, see [Confirmation](#confirmation).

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
| `429` | `RATE_LIMITED` | Too many registration requests, see [Rate limits](#rate-limits) |

### `POST /auth/login`

Starts a session for a registered Employee. It is public.

```bash
curl -i http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"olena","password":"correct horse battery"}'
```

It answers `200 {"token":"...","expiresAt":"2026-01-01T20:00:00.000Z"}`.

- The username is accepted in any letter case.
- The token is returned only once, because only its hash is stored.
- A session ends 12 hours after login, and using it does not extend it. An Employee can have several sessions at once.
- Each successful login also deletes all expired sessions from the database.

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | The body is malformed JSON, or a field is missing or breaks the registration rules |
| `401` | `INVALID_CREDENTIALS` | The username is unknown or the password is wrong; the response does not say which |
| `429` | `RATE_LIMITED` | Too many failed logins, see [Rate limits](#rate-limits) |

### `POST /auth/logout`

Ends the session whose token the request uses. The token stops working immediately, and the Employee's other sessions stay active.

```bash
curl -i -X POST http://localhost:3000/auth/logout -H 'Authorization: Bearer <token>'
```

It answers `204` without a body.

### `GET /auth/me`

Returns the Employee who makes the request, and whether they are Confirmed. An unconfirmed Employee can use it too.

```bash
curl -i http://localhost:3000/auth/me -H 'Authorization: Bearer <token>'
```

It answers `200 {"id":1,"username":"olena","role":"staff","confirmed":false}`.

### Authentication

Every endpoint requires authentication except `GET /health`, `POST /auth/register` and `POST /auth/login`. Send the token from login in the `Authorization: Bearer <token>` header.

A missing, invalid, expired or logged-out token answers `401 UNAUTHENTICATED`; log in again to get a new one. Unknown routes also answer `401` to anonymous requests.

### Confirmation

Every endpoint that requires authentication also requires a Confirmed Employee, except `GET /auth/me` and `POST /auth/logout`. Any other request from an unconfirmed Employee answers `403 NOT_CONFIRMED`. That includes unknown routes, which answer `404 NOT_FOUND` only to Confirmed Employees.

An Admin is always Confirmed. New Staff are not, and there is no endpoint to confirm them yet. See [ADR-0003](docs/adr/0003-admin-confirms-staff.md).

### Adding an endpoint

Mount its routes after `requireConfirmation` in `src/app.ts`. They then require a Confirmed Employee without any extra step. Mount routes earlier only if anonymous or unconfirmed callers must be able to use them.

A handler reads the Employee's `id`, `username`, `role` and `confirmed` with `currentEmployee(res)` from `src/features/auth/index.ts`. The Role and the confirmation are read from the database on every request, so a change applies from the Employee's next request.

### Rate limits

Each IP address can make:

- 10 failed logins per 15 minutes. Only logins answered with `401 INVALID_CREDENTIALS` count, so Employees who share an IP address and log in successfully do not use up each other's limit. A login does occupy a slot while it is being processed, so that parallel guesses cannot exceed the limit; many logins at the same moment can therefore briefly answer `429`. After the 10th failure, every login from that address is rejected, even with the right password.
- 5 registration requests per hour, whether or not they succeed.

Further requests answer `429 RATE_LIMITED`. IPv6 addresses in the same /56 network count as one address. A window starts with the first request from an address, and requests are accepted again when it ends. Counters are kept in memory, so they reset when the server restarts and are not shared between processes.

**Behind a reverse proxy**, configure Express's [`trust proxy`](https://expressjs.com/en/guide/behind-proxies.html) in `src/app.ts`, for example `app.set("trust proxy", 1)` for exactly one proxy. Otherwise every request appears to come from the proxy, and all clients share one IP address and one limit. Do not set it to `true` or to more proxies than there are: clients could then forge their IP address and avoid the limits.

### Open registration

Anyone who can reach the API can register without an invitation, but registering gives access only to one's own account until the Employee is Confirmed. Every new Employee gets the Staff Role and is not Confirmed; a `role` or `confirmed` in the request has no effect. See [ADR-0002](docs/adr/0002-open-registration.md) and [ADR-0003](docs/adr/0003-admin-confirms-staff.md).

### Upgrading from a version without confirmation

The first time the server or a command opens an existing database, existing Admins become Confirmed. Existing Staff do not, because any of them could be an outsider: they lose access to everything except their own account until they are Confirmed. If the shop has no Admin yet, appoint one with `employee:set-role`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the server and restart it on changes |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types |
| `npm run db:generate` | Generate a migration from the table schemas |
| `npm run employee:set-role -- <username> <admin\|staff>` | Change an Employee's Role; `admin` also confirms them |
| `npm run employee:reset-password -- <username>` | Reset an Employee's forgotten password |

### Managing Employees

Whoever operates the server manages Employees with commands run in the project folder on the server. They use the same `DATABASE_PATH` as the server, which can keep running. They need the development dependencies, which `npm install` installs by default.

Change a Role, for example to appoint the first Admin:

```bash
npm run employee:set-role -- olena admin
```

The new Role applies to the Employee's next request, without a new login. Granting the Admin Role also confirms the Employee, unless they already are Confirmed. An Admin who becomes Staff again stays Confirmed.

Reset a forgotten password:

```bash
npm run employee:reset-password -- olena
```

The command asks for the new password twice and does not show it. It must be run in a terminal and never accepts the password as an argument, so that the password does not stay in the shell history. The rules are the same as at registration. After a reset, the old password and all of the Employee's sessions stop working.

Usernames are accepted in any letter case. If something is wrong, such as an unknown Employee or an invalid Role, the command prints an error, exits with a non-zero code and changes nothing.

## Configuration

Set these as environment variables or in an optional `.env` file (see `.env.example`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite database file, created when the server or a command first opens it |

## Structure

```
src/
  features/      one folder per domain: routes, logic, tables and tests
    auth/        Employees, registration, sessions, rate limits, the authentication and confirmation checks and the logic behind commands
    health/
  shared/        technical code without business logic
    config.ts    environment variables
    db/          database connection and migrations
    http/        error responses
  commands/      commands for whoever operates the server
  app.ts         builds the Express app from the features
  server.ts      entry point
drizzle/         generated migrations, applied when the server or a command opens the database
```

Each feature defines its tables in `<feature>.schema.ts`.

Errors use one format: `{"error":{"code":"...","message":"..."}}`. `/health` keeps its own format.
