# Open registration

**Partly superseded by [ADR-0003](0003-admin-confirms-staff.md)**: registration stays open, but Staff can work with the warehouse only after an Admin confirms them.

Anyone who can reach the API can register and immediately gets Staff access to every protected endpoint. This is deliberate: accounts need no approval or invitation. We rejected creating accounts only from the server and requiring an Admin's approval.

## Consequences

- Authentication identifies who makes a request, but does not keep outsiders away from the data. Only restricting network access to the API does that.
- Blocking an Employee would be pointless, because they could register again. It becomes useful only together with Admin approval.
- Registration never accepts a Role. Admin is granted only by a command on the server.
