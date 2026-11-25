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

US-16: Handle a payment timeout (FR-13, Must) As a customer, I want a
payment that times out to be tracked and resolved automatically, so
that my money is never silently lost.
- Given I submitted a payment and the biller does not respond within
  10 seconds, when the timeout fires, then the payment moves to
  Unknown, my funds remain held, and I receive a notification that
  the payment is being processed.
- Given a payment is Unknown, when the system re-queries the biller
  after 1 minute and receives confirmation, then the payment moves to
  Completed, the hold becomes a final charge, and I am notified.
- Given a payment is Unknown and all three retries (at 1, 5 and 15
  minutes) receive no conclusive answer, when the last retry
  completes, then the payment stays Unknown and waits for the nightly
  reconciliation to resolve it.
- Given a payment is Unknown and not yet resolved, when I request a
  refund, then it is refused with a clear message stating the payment
  outcome is still pending.

US-17: Accept asynchronous callbacks from TopUpNet (FR-14, Must) As a
system owner, I want the system to accept TopUpNet's asynchronous
callbacks and ignore duplicates, so that mobile top-up payments are
resolved correctly without polling and without double-processing.
- Given TopUpNet accepted a payment and later calls the callback URL
  with "success", when the callback is received, then the payment
  moves from SentToBiller to Completed, the hold becomes a final
  charge, and the customer is notified.
- Given TopUpNet calls the callback URL with "failed", when the
  callback is received, then the payment moves to Failed, the held
  funds are released automatically, and the customer is notified.
- Given TopUpNet calls the callback URL twice with "success" for the
  same payment reference, when the second callback arrives, then it
  is ignored and logged, and no second charge or state change occurs.
- Given a callback arrives for a payment reference that does not exist
  in the system, when it is received, then it is logged as an unknown
  reference and no action is taken.

US-18: Know the result of a mobile top-up (FR-14, Must) As a customer,
I want to be notified when my mobile top-up is confirmed or fails
asynchronously, so that I know the outcome without having to check
the app repeatedly.
- Given I confirmed a mobile top-up and the payment is SentToBiller,
  when I check my payment status before the callback arrives, then I
  see a "processing" status and my funds remain held.
- Given TopUpNet later confirms the top-up via callback, when the
  payment completes, then I receive an SMS and a push notification
  with the confirmed amount, the mobile number topped up, and the
  payment reference.
- Given TopUpNet later reports the top-up failed via callback, when
  the payment fails, then I receive an SMS explaining the failure
  reason and confirming that my held funds have been released.

US-19: Pay a water bill through AquaCo (FR-15, Must) As a customer, I
want to pay my water bill through AquaCo, so that I can settle my
water utility without visiting a payment office.
- Given I enter a valid account number and AquaCo returns a bill
  amount, when I run an inquiry, then I see the bill amount, the
  fixed 2.50 EGP fee and the total, despite AquaCo's different field
  names and slower response time.
- Given I confirm payment and the amount equals the bill amount, when
  AquaCo accepts it, then the payment completes and I am notified.
- Given I try to pay an amount higher than the bill amount, when
  AquaCo rejects it with its specific error code, then the payment
  moves to Failed, my hold is released, and I see a clear error
  message translating AquaCo's error into plain language.
- Given AquaCo takes between 2 and 4 seconds to respond, when I
  submit the payment, then the system waits up to 10 seconds before
  marking the payment Unknown.

US-20: Pay a mobile top-up through TopUpNet (FR-15, Must) As a
customer, I want to top up a mobile number through TopUpNet, so that
I can recharge phones from my wallet without paying cash at a shop.
- Given I enter a valid mobile number and an amount within the allowed
  range, when I confirm, then the payment is submitted to TopUpNet,
  moves to SentToBiller, and my funds are held.
- Given TopUpNet replies with "accepted" immediately, when the initial
  response arrives, then the payment stays SentToBiller awaiting the
  asynchronous callback; no charge is made yet.
- Given the biller timeout of 10 seconds passes without any response
  from TopUpNet, when the timeout fires, then the payment moves to
  Unknown and I am told my payment is being processed.

US-21: Upload internet payments to NetCo (FR-15, Could) As a system
owner, I want PayLink to upload a daily batch of internet bill payments
to NetCo and process the result file the next morning, so that
internet bills are settled even without a live API.
- Given internet bill payments are submitted during the day, when
  midnight Cairo time (UTC+2) arrives, then the system generates a
  CSV file containing all pending NetCo payments and uploads it to
  NetCo.
- Given NetCo returns a result file the next morning, when the file is
  processed, then each payment is updated to Completed or Failed,
  holds are released accordingly, and customers are notified.
- Given NetCo's result file contains a reference not found in
  PayLink's records, when the file is processed, then the entry is
  flagged in the reconciliation report for support to review.
- Given NetCo is not enabled in configuration, when a customer
  attempts an internet bill payment, then it is rejected with a clear
  "service unavailable" message and no funds are held.

US-22: Calculate fees correctly per service type (FR-16, Must) As a
system owner, I want fees to be calculated according to the configured
rules for each service type using exact decimal arithmetic, so that
PayLink always charges the correct amount and no rounding errors occur.
- Given a customer pays an electricity or water bill of any amount,
  when the fee is calculated, then it is exactly 2.50 EGP.
- Given a customer pays a mobile top-up of 200.00 EGP, when the fee
  is calculated, then it is 1.5% of 200.00 = 3.00 EGP (above the
  1.00 EGP minimum).
- Given a customer pays a mobile top-up of 50.00 EGP, when the fee
  is calculated, then it is max(0.75, 1.00) = 1.00 EGP (minimum
  applies).
- Given a customer pays an internet bill of 150.00 EGP, when the fee
  is calculated, then it is 2.00 EGP (up-to-200 EGP tier).
- Given a customer pays an internet bill of 250.00 EGP, when the fee
  is calculated, then it is 4.00 EGP (above-200 EGP tier).
- Given any fee calculation produces a non-integer result, when the
  total is computed, then exact decimal types are used and no
  floating-point arithmetic is involved at any step.

US-23: Apply a fee promotion for a biller (FR-16, Must) As an admin, I
want to configure a promotion period for a specific biller where the
service fee is waived, so that PayLink can run time-limited promotions
independently for each biller without changing code.
- Given I configure a promotion for ElectroCo from 2026-12-01 to
  2026-12-07, when a customer runs a bill inquiry for ElectroCo on
  2026-12-03, then the fee shown is 0.00 EGP and the total equals
  the bill amount only.
- Given a promotion is active for ElectroCo, when a customer runs a
  bill inquiry for AquaCo on the same date, then AquaCo's normal fee
  of 2.50 EGP still applies (each biller's promotion is independent).
- Given two billers each have their own active promotion configured,
  when customers run inquiries for each, then both correctly show
  0.00 EGP fee.
- Given today is outside the configured promotion period for a biller,
  when a customer runs a bill inquiry, then the normal fee for that
  service type applies.

US-24: Agent pays a bill on behalf of a customer (FR-17, Should) As an
agent, I want to pay a bill on behalf of a registered customer at my
terminal, so that customers who prefer in-person service can still use
PayLink without a smartphone.
- Given I am logged in with the agent role and I select a registered
  customer's account, when I submit a bill payment, then the payment
  follows the same life cycle and fraud checks as a self-service
  payment and is linked to my agent ID.
- Given the payment completes successfully, when the hold becomes a
  final charge, then 40% of the service fee is credited to my agent
  wallet as a ledger entry labelled as commission.
- Given the payment fails or is Rejected, when the hold is released,
  then no commission is credited to my wallet.
- Given I am not logged in with the agent role, when I attempt to pay
  a bill on behalf of a customer, then the request is denied and no
  payment or hold is created.

US-25: Reject payments that exceed single or daily limits (FR-18, Must)
As a customer, I want to receive a clear rejection message when my
payment exceeds an allowed limit, so that I understand exactly why it
was not processed.
- Given I submit a payment where the total (bill amount plus fee) is
  below 5.00 EGP, when the system validates it, then the payment is
  Rejected with a message stating the minimum single payment amount.
- Given I submit a payment where the total exceeds 10,000.00 EGP,
  when the system validates it, then the payment is Rejected with a
  message stating the maximum single payment amount.
- Given I am a basic customer and my completed payments today already
  total 4,800.00 EGP and I submit a new payment with a total of
  300.00 EGP, when the system checks the daily limit at midnight
  Cairo time (UTC+2), then the payment is Rejected with a message
  stating the daily limit for basic accounts has been reached and no
  funds are held.
- Given I am a verified customer and my completed payments today total
  29,900.00 EGP and I submit a payment totalling 200.00 EGP, when
  the system validates it, then the payment is Rejected with a message
  stating the daily limit for verified accounts has been reached.

US-26: Velocity check blocks excessive rapid payments (FR-19, Should)
As a system owner, I want accounts that submit too many payments too
quickly to be temporarily blocked, so that the system is protected
from automated fraud and abuse.
- Given a customer's account has had exactly 5 payments reach the
  FundsHeld state within the last 60 seconds, when a 6th payment is
  attempted, then it is Rejected and the account is blocked for 10
  minutes.
- Given an account is blocked due to the velocity rule, when any
  further payment is attempted before the 10-minute block expires,
  then it is Rejected with a message stating the account is
  temporarily blocked and the approximate time remaining.
- Given 10 minutes have elapsed since the velocity block was applied,
  when the customer submits a new payment, then it is processed
  normally without manual intervention.
- Given payments that were Rejected for insufficient funds or limit
  violations, when counting activity toward the velocity rule, then
  they are not counted (only payments that reached FundsHeld count).

US-27: Support employee looks up a payment by reference (FR-20, Must)
As a support employee, I want to search for any payment by its
reference number and see its full history, so that I can help
customers resolve disputes and investigate reported issues quickly.
- Given I am logged in with the support role and I enter a valid
  payment reference, when I search, then I see the payment's current
  state, every state transition with timestamps, the customer account,
  the biller, the bill amount, the fee, the total, and all associated
  ledger entries.
- Given I enter a reference that does not exist, when I search, then I
  see a "payment not found" message and no customer data is exposed.
- Given I am not logged in with the support role, when I attempt to
  look up a payment by reference, then the request is denied and
  nothing is returned.

US-28: Support employee blocks or unblocks an account (FR-21, Should)
As a support employee, I want to block or unblock a customer account,
so that I can protect customers from fraud and restore service once
the issue is resolved.
- Given I am logged in with the support role, when I block a customer
  account with a mandatory reason, then the account is marked as
  blocked, the action is written to the audit log with my employee ID,
  the timestamp and the reason, and new payments from that account
  are Rejected immediately.
- Given I block an account that has payments already in progress, when
  those payments reach their biller confirmation step, then they
  continue to their natural outcome unaffected.
- Given I unblock a previously blocked account, when the customer
  attempts a new payment, then it is processed normally and the
  unblock action is recorded in the audit log.
- Given I am not logged in with the support role, when I attempt to
  block or unblock an account, then the request is denied and the
  account status is unchanged.

US-29: Receive payment completion and failure notifications (FR-22, Must)
As a customer, I want to receive an SMS and a push notification when
my payment completes or fails, so that I am immediately informed
without having to open the app.
- Given my payment moves to Completed, when the state transition is
  saved, then an SMS and a push notification are sent to my registered
  phone number containing the biller name, the amount charged, the
  fee and the payment reference.
- Given my payment moves to Failed, when the state transition is
  saved, then an SMS and a push notification are sent explaining the
  failure reason and confirming that any held funds have been released
  back to my available balance.
- Given my payment moves to Unknown due to a biller timeout, when the
  state transition is saved, then I receive a notification stating the
  payment is still being processed and that I will be notified of the
  final outcome.

US-30: Retry failed notifications automatically (FR-23, Should) As a
system owner, I want failed SMS or push notifications to be retried
automatically, so that temporary provider outages do not leave
customers permanently uninformed.
- Given a notification provider returns an error on the first attempt,
  when the failure is detected, then the system retries the same
  notification up to 3 more times before giving up.
- Given all 3 retries fail, when the final retry fails, then the
  notification is marked as undelivered and the payment state is
  completely unaffected by the notification failure.
- Given a retry succeeds on the second attempt, when the notification
  is delivered, then no further retries are scheduled.
- Given a notification is marked undelivered, when the provider is
  later restored, then the system does not automatically resend it; a
  support employee must trigger a manual resend if needed.

US-31: Admin updates fee and limit values without redeploying (FR-24,
Should) As an admin, I want to update fee amounts and payment limits
through a REST API endpoint, so that business rules can be adjusted
quickly without a code change or system restart.
- Given I am logged in as admin, when I call the fee configuration
  endpoint with a new fixed fee value for a biller, then all
  subsequent payments to that biller immediately use the new value and
  the change is recorded in the audit log.
- Given I am logged in as admin, when I call the limits configuration
  endpoint to update the daily limit for basic accounts, then new
  payment validations immediately apply the new limit.
- Given the system restarts after a fee or limit update, when it
  comes back online, then the updated values are still in effect
  because they are persisted in the database, not held only in memory.
- Given I am not logged in as admin, when I call a fee or limit
  configuration endpoint, then the request is denied and the values
  are unchanged.

US-32: Audit log for all money movements and admin actions (FR-25, Must)
As a finance team member, I want every money movement and every admin
action to be recorded in a tamper-proof audit log, so that I can
trace exactly what happened, who caused it and when.
- Given any ledger entry is created (top-up, hold, charge, release,
  refund, commission), when it is written, then the audit log records
  the entry type, the amount, the wallet, the actor, the timestamp
  and a reference to the triggering event.
- Given an admin adds, edits or disables a biller or updates a fee or
  limit value, when the action is saved, then the audit log records
  the actor, the field changed, the old value, the new value and the
  timestamp.
- Given a support employee blocks or unblocks an account, when the
  action is saved, then the audit log records the actor, the account
  affected, the reason and the timestamp.
- Given any audit log entry exists, when anyone tries to edit or
  delete it, then the action is refused; a correction can only be
  made by adding a new compensating entry.

US-33: Nightly reconciliation report (FR-26, Should) As a finance
employee, I want the system to produce a daily reconciliation report
comparing PayLink's records with each biller's settlement file, so
that any missing or mismatched payments are caught and can be resolved
before they affect customers.
- Given a biller sends a settlement file at night, when the system
  processes it, then it compares each entry against PayLink's
  Completed payments for that biller for the same day and produces a
  unified report.
- Given a payment appears in PayLink as Completed but is absent from
  the settlement file, when the report is generated, then it is
  flagged as "PayLink-only" with the payment reference, biller and
  amount for support to review.
- Given a payment appears in the settlement file but PayLink has it as
  Failed or Unknown, when the report is generated, then it is flagged
  as "Biller-only" and the held funds remain untouched until a support
  employee resolves the discrepancy.
- Given no discrepancies are found for a biller, when the report is
  generated, then that biller's section shows a "fully matched"
  status.
- Given NetCo is not enabled in configuration, when the nightly
  reconciliation runs, then no NetCo section appears in the report and
  its absence is not treated as a discrepancy.

US-34: Customer requests a refund of a completed payment (FR-27, Could)
As a customer, I want to request a refund for a completed payment and
have a support employee review it, so that I can recover money if I
was charged in error.
- Given my payment is in the Completed state, when I submit a refund
  request with a reason, then the request is recorded with a
  "Pending Review" status and routed to the support queue.
- Given my payment is in any state other than Completed (for example
  Failed, Rejected or Unknown), when I submit a refund request, then
  it is rejected with a clear message explaining that Failed payments
  are refunded automatically and only Completed payments are eligible
  for a manual refund request.
- Given I already have an open refund request for a payment, when I
  submit another refund request for the same payment, then it is
  rejected and the existing open request is unaffected.
- Given a support employee approves the refund request, when the
  approval is saved, then the charged amount is credited to my wallet
  as a ledger entry, the payment state moves to Refunded, and I
  receive a notification.
- Given a support employee rejects the refund request, when the
  rejection is saved, then no money is returned, the payment stays
  Completed, and I receive a notification with the reason.

US-35: Admin views daily business totals (FR-28, Could) As an admin, I
want to view a daily summary of payments, fees earned, commissions
paid and failures broken down by biller, so that I can monitor the
business health and spot unusual patterns quickly.
- Given I am logged in as admin, when I request the daily totals for a
  specific date, then I see the total count of Completed payments,
  total amount processed, total fees earned, total commissions paid
  out, and the count of Failed, Rejected and Unknown payments, all
  broken down by biller.
- Given no payments were processed for a biller on a given date, when
  I request the report for that date, then that biller still appears
  with all values as zero rather than being omitted from the report.
- Given I am not logged in as admin, when I attempt to access the
  daily totals report, then the request is denied and no data is
  returned.

---

# Non-Functional Requirements

NFR-1: Correctness (Must)

Target: Zero double charges and zero negative wallet balances in all
concurrency and duplicate-request scenarios. This is a runtime
invariant enforced by both application logic (idempotency keys,
optimistic locking) and database-level constraints (unique indexes on
idempotency keys, check constraints that prevent negative balances).
It is additionally verified by automated tests on every CI run.

Measure: The concurrency test (Hard Case 4) submits two simultaneous
payments against a wallet whose balance covers only one; the test
asserts that exactly one payment reaches Completed, the other is
Rejected, and the balance never goes negative. The idempotency test
(Hard Case 1) submits the same payment request twice with the same key;
the test asserts exactly one ledger charge entry. Both tests must pass
in CI on every push. A SQL assertion in the same test suite confirms
that no wallet row holds a negative available or held balance after
any test scenario.

NFR-2: Performance (Must)

Target: The system sustains a throughput of at least 100 completed bill
payments per second for a continuous period of 60 seconds, measured
locally using Docker Compose on the documented development machine
(CPU model, RAM and OS recorded in the README so results are
reproducible by any team member or grader on equivalent hardware).

Measure: A load-test script (k6 or Locust) drives concurrent virtual
users each submitting one payment per second against the running mock
billers. The script output must show sustained throughput >= 100
req/s for the full 60-second window, and the payment records must
confirm zero double charges and zero lost payments during the run.
The script, its configuration and a sample output file are committed
to /docs/load-test/.

NFR-3: Resilience (Must)

Target: An outage of one biller (mock server stopped or returning
5xx errors) must not prevent payments to any other biller from being
processed normally. Each biller integration must fail in isolation;
timeouts and errors from one adapter may not propagate to or block
threads serving a different biller.

Measure: An automated integration test stops one mock biller mid-run
and continues submitting payments to the remaining billers. The test
asserts that those payments complete with normal latency and zero
errors, while payments to the stopped biller correctly move to Unknown
or Failed. The pipeline runs this test on every push.

NFR-4: Modifiability (Must)

Target: Adding a new biller to the system requires changes only to
the Biller Integration module (one new adapter class implementing the
biller interface) and the application configuration file. No changes
are permitted in Payment Processing, Fees and Commissions,
Notifications, Reconciliation or any other module.

Measure: The ElectroCo v2 change request (Phase 2 deliverable) serves
as the primary evidence. The git diff for that commit touches only
files inside the Biller Integration package and the configuration; the
CI pipeline report confirms all other modules' tests pass without
recompilation of their source. The Phase 2 report lists the exact
files changed.

NFR-5: Auditability (Must)

Target: 100% of money movements (top-ups, holds, charges, releases,
refunds, commissions) and all admin actions (biller add/edit/disable,
fee and limit updates, account block/unblock) must produce an audit
log entry. Each entry must contain: actor identity, timestamp, action
type, the entity affected, the old value and the new value, and a
reference to the triggering event. Zero money movements may occur
without a corresponding audit entry.

Measure: After running the full integration test suite, an automated
SQL assertion counts all ledger entries of each type and compares the
count against audit log entries of the matching money-movement type.
The ratio must be exactly 1:1 for every type. The CI pipeline runs
this assertion as a named test and fails the build if any ratio
deviates from 1:1.

NFR-6: Testability (Must)

Target: Domain logic (payment processing, wallet and ledger
operations, fee calculation, fraud checks, state machine transitions)
must achieve at least 70% line coverage, reported by the CI pipeline
on every push to any branch.

Measure: The CI pipeline runs the full test suite with an integrated
coverage tool (JaCoCo for Java/Kotlin, Coverage.py for Python,
Istanbul/c8 for Node.js, Coverlet for .NET) scoped to the domain
packages only. The pipeline fails the build if line coverage on those
packages falls below 70%. The coverage report is published as a
pipeline artefact and linked from the README.

NFR-7: Response Time (Should)

Target: 95% of bill inquiry API responses complete within 2,000 ms,
measured from request receipt to response sent at the PayLink
application boundary, excluding upstream biller network latency. 95%
of payment confirmation responses (measured from the moment the biller
answer arrives to the moment the response is sent to the caller)
complete within 500 ms.

Measure: The same load-test script used for NFR-2 records p95
response times separately for the inquiry endpoint and the
confirmation endpoint. The test report asserts p95 <= 2,000 ms for
inquiry and p95 <= 500 ms for confirmation. Results and the test
configuration are saved in /docs/load-test/ alongside the performance
results.

NFR-8: Security (Must)

Target:
(a) Customer and agent passwords are stored using bcrypt with a cost
factor of at least 12. Plaintext passwords are never written to logs,
error messages or any persistent store.
(b) JWT access tokens are signed with a secret that is not committed
to the repository (injected via environment variable). Tokens expire
after a configurable period with a default of 1 hour; expired tokens
are rejected with HTTP 401.
(c) Every API endpoint except registration and login requires a valid
token. Role-based access is enforced at the API gateway/controller
layer: a customer token calling an admin endpoint receives HTTP 403
and nothing changes.

Measure:
(a) A unit test reads a stored password hash from the test database
and asserts that the bcrypt cost factor is >= 12.
(b) A test issues a token, advances the clock past expiry (or uses a
1-second token with a 2-second sleep), and asserts the next request
returns HTTP 401.
(c) The integration test suite calls each protected endpoint without
a token (expects 401) and with a wrong-role token (expects 403). All
three assertions run in CI on every push.

NFR-9: Availability on Restart (Should)

Target: The system must recover from a single application process
restart without losing any in-flight payment. Payments in the Unknown
state at the time of restart must be re-queued into the retry
schedule (at 1, 5 and 15 minutes) automatically on startup. No
payment may be silently dropped or permanently stuck due to a process
restart.

Measure: An automated integration test running in Docker Compose:
(1) creates a payment and drives it to Unknown state,
(2) stops and restarts the application container,
(3) asserts that after restart the retry schedule resumes and the
payment is eventually resolved to Completed or Failed based on the
mock biller's response.
The test must pass in CI against the Docker Compose stack.