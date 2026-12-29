# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite. This is the project skeleton: it has no business features yet.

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

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the server and restart it on changes |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types |
| `npm run db:generate` | Generate a migration from the table schemas |

`db:generate` reports "No schema files found" until the first feature adds a table.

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
