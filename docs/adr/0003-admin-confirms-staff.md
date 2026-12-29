# An Admin confirms Staff before they work with the warehouse

Supersedes the part of [ADR-0002](0002-open-registration.md) that gives new Employees immediate access to every protected endpoint.

Anyone who can reach the API can still register and log in, but a new Employee is not Confirmed. Until an Admin confirms them, they can only see their own account and log out; they can neither read nor change warehouse data. We changed this because warehouse data and Movements must come only from people the shop recognises, and restricting network access alone does not tell them apart from anyone else on the network.

## Considered Options

- **Immediate Staff access (ADR-0002)**: needs no Admin action, but anyone who registers can read the shop's data and record Movements.
- **Unconfirmed Employees can read but not write**: exposes Products, Stock and history to anyone who registers.
- **Closed registration, with accounts created only by an Admin**: also keeps outsiders out, but someone other than the Employee has to choose and hand over the first password.

## Consequences

- An Admin is always Confirmed. The server command that grants the Admin Role also confirms the Employee, because nobody else could confirm the first Admin. An Admin who becomes Staff again stays Confirmed.
- An Admin can withdraw a Staff member's confirmation, for example when they leave the shop. Registering again does not restore access. Movements they recorded stay in the history.
- Confirming and withdrawing apply from the Employee's next request, without a new login.
- When this is introduced, existing Admins become Confirmed and existing Staff do not, because any of them could have been an outsider. An Admin has to confirm them before they can work with the warehouse.
- Registration still never accepts a Role, and Admin is still granted only by a command on the server.
