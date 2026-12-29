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

**Confirmed**:
Said of an Employee who is allowed to work with the warehouse. Staff become Confirmed when an Admin confirms them, not by registering, and an Admin can withdraw it. An Admin is always Confirmed.
_Avoid_: Approved, verified, activated

**Product**:
A kind of goods the shop keeps in its warehouse, identified by its SKU and counted in one Unit.
_Avoid_: Item, article, good

**SKU**:
The code the shop gives a Product to tell it apart from every other Product. Letter case does not matter.
_Avoid_: Article number, product code

**Unit**:
What a Product's quantity is measured in, such as pieces or kilograms.
_Avoid_: Measure, UOM

**Movement**:
A permanent record that a quantity of one Product entered or left the warehouse, and of the Employee who recorded it. Every Movement is either a Receipt or a Write-off. A mistake is corrected by an opposite Movement.
_Avoid_: Transaction, operation, stock change

**Receipt**:
A Movement that brings a quantity of a Product into the warehouse.
_Avoid_: Delivery, arrival, income

**Write-off**:
A Movement that takes a quantity of a Product out of the warehouse for any reason, including a sale, not only loss or damage.
_Avoid_: Issue, shipment, disposal

**Stock**:
The quantity of a Product in the warehouse now: all its Receipts minus all its Write-offs. It is never negative.
_Avoid_: Balance, remainder, inventory level
