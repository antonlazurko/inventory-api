# Inventory

The inventory of a small shop: its warehouse and the people who work with it through the API.

## Language

**Employee**:
A person registered to work with the inventory. Anyone can register, so being an Employee does not prove that the shop employs the person.
_Avoid_: User, worker, account

**Role**:
What an Employee is trusted to do. Every Employee has exactly one Role: Admin or Staff.

**Staff**:
The Role every Employee has after registering.
_Avoid_: Worker, regular employee

**Admin**:
The Role of an Employee trusted beyond Staff. It is granted by whoever operates the server and never chosen at registration.
_Avoid_: Manager, superuser
