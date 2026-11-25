

| ID | Date | Author | Stage | Tool and model | Prompt | Summary of answer | Verdict and why |
|----|------|--------|-------|----------------|--------|-------------------|-----------------|
| 1 | 2026-11-25 | ammen | requirements | sonnet 5.5 | see 1 below | 15 user stories in given/when/then, and 10 ambiguity questions. | fixed: no login story, and unstated assumptions for top-up limits, verification, key lifetime, daily limit counting. the ai listed them as questions and i answered all. |
| 2 | 2026-11-25 | ammen | requirements | sonnet 5.5 | see 2 below | updated 15 stories, stakeholder list, 4 open points. | fixed: the case where the biller's amount rises was left undefined. the ai flagged it and i resolved it in 3. |
| 3 | 2026-11-25 | ammen | requirements | sonnet 5.5 | see 3 below | corrected user story 12 and 13 and daily limit tradeoff note. | accepted with my change of key lifetime to be 24 hours. the rule was inferred from the brief. |

# prompts

### 1: User stories

Role: you're a business analyst on a software project.

Context: we're building PayLink, a bill-payment and wallet backend. The brief is attached. I am responsible for the problem summary and 15 of the 25 user stories. The course is about prompt engineering and AI-augmented development, so I will edit your output by hand.

Task: Write 15 user stories for the requirements pack.

Constraints: Keep a lot of detail. I will abstract and summarize myself, so don't compress it too much, to avoid information loss from two layers of abstracting. Don't write it too many markdown features, just titles and basic lists. Use bold or italic very sparcely, only if really needed. Include priorities like in the brief brief. If anything in the brief is ambiguous, write the stories first and ask me about the ambiguities afterwards.

Output format: The stories first, then a numbered list of questions about ambiguities. 

### 2: Fixin and adding stakeholders

Role: you're a business analyst on a software project.

Context: here are my answers to ambiguity questions:
1. top-up limits are similar to payment limits.
2. a customer becomes verified automatically using otp.
3. add a simple login story with roles like customer, agent , admin.
4. idempotence key is valid for as long as customer convenience needs. my estimate is maybe an hour, but i am not sure.
5. if the bill amount changes between inquiry and payment, the customer must be notified and charged only the amount they were told at inquiry.
6. the daily limit counts completed payments only.
7. a failed payment leads to refunded when the hold is released. must be like the brief.
8. disabling a biller only block new payments. payments in progress continue.
9. transaction history includes held and failed payments and is paginated, yes.
10. i need exactly 15 user stories (more only if absolutely necessary).

Task:
update the user stories accordingly.identify the stakeholders as the pdf requests.

Constraints: keep same format as before.stay at 15 stories if possible. tell me if anything is unclear.

Output format: stakeholder list first then the 15 stories, then any open points

### 3: fixing open points

Role: you're a business analyst on a software project.

Context: reply to the open point: i changed the idempotence key to last 24 hours (i wanted that at first, but wasn't sure whether it would negatively affect the payment system). open points 1 and 2 regarding biller's amount change and in flight payments should be resolved by inferring from the brief. open point 4 about top up is correct as written.

Task: resolve open points.

Constraints: be concise and give only the parts that need to change.

Output format: the changed acceptance criteria, plus a short note for the decisions list.
