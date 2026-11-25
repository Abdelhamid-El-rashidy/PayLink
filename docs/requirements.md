# Summary

PayLink is an Egyptian company that lets people pay utility bills,
like electricity, water, and internet, from a digital wallet.
Customers use a mobile app, or go through small shops that have a
PayLink terminal. PayLink earns money from a small service fee on each
payment, and pays agents a commission.

Correctness matters most. A double charge, or a charge for a payment
the biller never received, would cost the company money, trust and
could attract regulators. The task is to build a new backend that
handles money correctly, can handle busy hours, and is easy to extend.

A payment goes like this: The system identifies the customer and
checks their verification level. It asks the biller for the bill,
shows the amount, PayLink's fee and the total. It runs fraud checks,
moves the total from the customer's available balance to a held
balance. It sends the payment to the biller. When the biller confirms,
the hold becomes a final charge, PayLink records its fee and the agent
commission, and the customer is notified. Each night the biller sends
a settlement file, and PayLink reconciliates & reports any
differences.

Every one of these steps can fail: each payment has states, and only
specific transitions between them are allowed. Money is modelled with
a ledger, and all money uses exact decimal types, not floating point.
The system integrates with four billers that each behave differently.
Business rules are fixed and must be configurable, not hard-coded, and
the project is organised into at least six modules: Accounts and
Wallet, Biller Catalog, Payment Processing, Biller Integration, Fees
and Commissions, and Notifications. There are extra modules too.


# Stakeholders

- Customers: pay bills from their wallet. They need correct charges,
  fast confirmation and clear messages when something fails.
- Agents: small shops with a PayLink terminal who take cash for
  top-ups and pay on behalf of customers. They want reliable terminals
  and their commission credited correctly.
- Billers (ElectroCo, AquaCo, TopUpNet, optionally NetCo): utility and
  service companies that want to be paid quickly and correctly. They
  also set the technical constraints through their different
  protocols, speeds and behaviours.
- PayLink management and the company: earns money from fees, wants a
  system that is correct with money, easy to extend with new billers
  and able to handle the busiest day of the month.
- Admins: manage billers, services, and fee and limit values, and view
  business totals.
- Support employees: look up payments by reference, review
  reconciliation differences, block and unblock accounts, and approve
  refunds.
- Finance and accounting: rely on the ledger, audit log and
  reconciliation reports to know that money adds up.
- Regulators: oversee companies that hold customers' money, so they
  care about auditability, traceability and no lost funds.
- Third-party notification providers (SMS, email, push): external
  services PayLink depends on, which can fail.
- Development team, instructors and TAs: build, review and grade the
  system, including its documentation, tests and pipeline.

# User stories

US-1: Register an account (FR-1, Must) As a new customer, I want to
register with my phone number and a password, so that I get a wallet
and can start paying bills.
- Given I provide valid registration details, when I submit the
  registration, then an account is created with the customer role, a
  basic verification level and an empty wallet showing 0.00 EGP
  available and 0.00 EGP held.
- Given the phone number is already registered, when I submit the
  registration, then it is rejected with a clear error and no second
  account is created.
- Given my password does not meet the password rules, when I submit
  the registration, then it is rejected and I am told what to fix.

US-2: Log in with a role (new, supports all FRs, Must) As a user
(customer, agent, admin or support employee), I want to log in, so
that the system knows who I am and what I am allowed to do.
- Given I am registered and enter correct credentials, when I log in,
  then I receive an access token that identifies me and my role.
- Given I enter wrong credentials, when I log in, then access is
  denied with a generic error that does not say which part was wrong.
- Given I am logged in as a customer, when I call an admin-only
  function, then the request is denied and nothing changes.

US-3: Become verified with an OTP (FR-2, Should) As a basic customer,
I want to verify my account with a one-time password, so that my
limits are raised.
- Given I am a basic customer and request verification, when I enter
  the correct OTP sent to my phone before it expires, then my level
  becomes verified and my daily limit changes from 5,000 EGP to 30,000
  EGP.
- Given I enter a wrong or expired OTP, when I submit it, then my
  level stays basic and I can request a new OTP.
- Given I am already verified, when I request verification again, then
  nothing changes and I am told I am already verified.

US-4: View wallet balance (FR-3, Must) As a customer, I want to see my
available and held balances, so that I know what I can spend and what
is reserved.
- Given I have 1,000.00 EGP in my wallet and 352.50 EGP is held for a
  pending payment, when I open my wallet, then I see 647.50 EGP
  available and 352.50 EGP held.
- Given my wallet has no entries, when I open my wallet, then both
  balances show 0.00 EGP.

US-5: View transaction history (FR-3, Must) As a customer, I want to
see my transaction history, so that I can check where my money went.
- Given I have top-ups, payments, holds and refunds, when I open my
  history, then I see them newest first with date, type, amount and
  status, including held and failed payments.
- Given I have more entries than fit on one page, when I open my
  history, then I get the first page and can request the next pages.
- Given I have no transactions, when I open my history, then I see an
  empty list and no error.

US-6: Top up by card (FR-4, Must) As a customer, I want to top up my
wallet with a card, so that I have funds to pay bills.
- Given I enter an amount between 5 and 10,000 EGP and the simulated
  card is accepted, when the top-up is processed, then my available
  balance increases by that amount and a ledger entry is recorded.
- Given the simulated card is declined, when the top-up is processed,
  then my balance is unchanged and I see the reason.
- Given the amount would take my completed top-ups today above my
  daily limit (5,000 EGP basic, 30,000 EGP verified) or is outside 5
  to 10,000 EGP, when I submit it, then it is rejected with a clear
  reason.

US-7: Top up with cash at an agent (FR-4, Must) As a customer, I want
to give cash to an agent who tops up my wallet, so that I can fund my
wallet without a card.
- Given I am a registered customer and I give an agent 500 EGP, when
  the agent submits the top-up for my account, then my available
  balance increases by 500.00 EGP and the transaction is linked to
  that agent.
- Given the agent is not logged in with the agent role or their
  account is inactive, when they submit a top-up, then it is rejected
  and my balance is unchanged.
- Given the same amount and daily limit rules as card top-ups, when an
  agent top-up exceeds them, then it is rejected with a clear reason.

US-8: Ledger-based balances (FR-5, Must) As a system owner, I want
every balance change recorded as a ledger entry, so that balances can
always be explained and audited.
- Given any operation changes a wallet (top-up, hold, charge, release,
  refund), when it completes, then a ledger entry is created with
  amount, type, wallet, time and a reference to the cause.
- Given a wallet has ledger entries, when its balance is requested,
  then the balance equals the sum of its entries.
- Given a ledger entry exists, when anyone tries to edit or delete it,
  then this is refused, and a correction can only be made by adding a
  new entry.

US-9: Manage billers and services (FR-6, Must) As an admin, I want to
add, edit and disable billers and services, so that the catalog stays
accurate and a faulty biller can be switched off.
- Given I am logged in as admin, when I add a biller with a service,
  its required input fields and its minimum and maximum amounts, then
  it appears in the catalog.
- Given a biller exists, when I edit or disable it, then the change is
  saved and an audit log entry records who changed what and when.
- Given a biller is disabled, when a customer tries to start a new
  payment to it, then the payment is rejected with a clear message and
  no money is held, while payments already in progress continue
  normally.
- Given I am not an admin, when I try to add, edit or disable a
  biller, then the request is denied.

US-10: See billers and required fields (FR-7, Must) As a customer, I
want to see the available billers and the information each needs, so
that I know what to enter.
- Given active billers exist, when I open the biller list, then I see
  each active biller with its services, and disabled ones are not
  offered for payment.
- Given I select the electricity service, when its details load, then
  I see that a meter number is required, and for mobile top-up I see
  that a phone number is required.

US-11: Bill inquiry with fee and total (FR-8, Must) As a customer, I
want to see the bill amount, the fee and the total before I pay, so
that there are no surprises.
- Given I enter a valid meter number, when I run an inquiry and the
  biller returns 350.00 EGP due, then I see the amount 350.00, the fee
  2.50 and the total 352.50 EGP.
- Given the biller cannot find the meter number, when I run the
  inquiry, then I see a clear "bill not found" message and no payment
  is created.
- Given a fee promotion is active for this biller, when I run the
  inquiry, then the fee shown is 0.00 EGP.

US-12: Pay a bill from the wallet (FR-9, Must) As a customer, I want
to pay my bill from my wallet, so that I do not have to queue or carry
cash.
- Given I have 1,000.00 EGP available and an inquiry with a total of
  352.50 EGP, when I confirm and the biller confirms the payment, then
  the payment becomes Completed, my wallet is charged 352.50 EGP and I
  receive a notification.
- Given my available balance is lower than the total, when I confirm,
  then the payment is Rejected with an "insufficient funds" reason and
  my balance is unchanged.
- Given the biller's amount is now higher than the amount shown at my
  inquiry, when I confirm, then the payment is Rejected before any
  funds are held, I am told the amount changed, and I am asked to run
  a new inquiry.
- Given the biller's amount is now lower than the amount shown at my
  inquiry, when I confirm, then I am notified of the change and
  charged only the new lower amount plus the fee.
- Given my completed payments today plus this payment would exceed my
  daily limit, when I confirm, then the payment is Rejected with a
  clear reason.

US-13: Safe repeated requests (FR-10, Must) As a customer on a slow
network, I want a repeated request to be treated as the same payment,
so that I am never charged twice.
- Given I sent a payment with idempotency key K and it was processed,
  when the same request with key K arrives again within the key's
  validity period (configurable, 24 hours by default), then no new
  payment is created and the original result is returned.
- Given two requests with key K arrive at the same moment, when they
  are processed, then only one payment is created and one charge is
  made.
- Given key K is reused with a different amount or biller, when the
  request arrives, then it is rejected as a conflict and no payment is
  created.

US-14: Enforced payment life cycle (FR-11, Must) As a system owner, I
want a payment to follow only the allowed states and transitions, so
that money is never in an inconsistent state.
- Given a payment is SentToBiller, when the biller confirms, then it
  moves to Completed, and when the biller refuses, then it moves to
  Failed.
- Given a payment is Completed, Rejected or Refunded, when any further
  transition is attempted, then it is refused and the state is
  unchanged.
- Given a payment is Unknown, when a refund is attempted before the
  system is sure the biller did not receive it, then it is refused and
  the money stays held.

US-15: Hold funds and release on failure (FR-12, Must) As a customer,
I want my money reserved before the biller is contacted and returned
if the payment fails, so that I never lose money on a failed payment.
- Given a payment passes the checks, when the system prepares to
  contact the biller, then the total moves from available to held
  balance before any request is sent to the biller.
- Given the biller refuses the payment, when the payment becomes
  Failed, then the held amount is released to my available balance
  automatically and the payment becomes Refunded.
- Given my balance covers only one of two simultaneous payments, when
  both are processed, then one succeeds, the other is Rejected, and my
  balance never goes below zero.

