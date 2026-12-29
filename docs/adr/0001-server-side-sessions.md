# Server-side sessions instead of JWT

Employees authenticate with a random opaque token. SQLite stores only the token's hash and its expiry. We chose this over JWT because logout must take effect immediately, and the API is a single process with a local database, so a lookup on every request is cheap.

## Considered Options

- **Stateless JWT**: needs no lookup, but a token cannot be revoked before it expires without a denylist, which brings the lookup back.
- **Short-lived JWT with a refresh token**: limits the revocation gap, but adds complexity that a single-process API does not need.
