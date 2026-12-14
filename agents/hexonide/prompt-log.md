# me: 
Role: you will be fully and professionally implementing the system as instructed

Context: I have attached all relevant context. I am person 4 in the implementation plan. I am on fedora linux.

Task: We will be building this project where our uni requires AI augmented design.
I do not have any coding agents installed so I attached a snapshot of the current state. I might install the cli agent later, and I might not, but for now, I would much rather continue using the web version. As such, whenever there is necessary context that the agent might need, implementation notes, or caveats, I would like you to create and present an agent-log.md file that I will save under a dir that I will create called agents, as agents/hexonide/agent-log.md. I will initially take from you the distilled context and needed details that will be put there, and whenver needed, you will present what needs to be appended to that file. We are currently in phase 2, today is 14 december, so it ends in a few days. For now, I want you to do the initial step fully so that it's much easier for us to proceed implementing everything very soon without having to restate all this context. Plan out the implementation fully, make sure it is easy to maintain and read. The goal is to make sure we follow the required specs from the student brief while also making sure I will be able to implement the new feature as smoothly and easily as possible later, so the code must be clean, readable and maintainable. I am not familiar with the framework itself but of course I'm quite familiar with coding generally as a 3rd year cairo uni student and linux user


# agent:

I'll write the agent-log with the distilled context, rules, full P4 plan, and discussion playbooks.

Create the agent-log.md context file for the hexonide (P4) workstream
agent-log.md
Presented file

agent-log.md is ready to save as agents/hexonide/agent-log.md. It holds the project rules (no comments, no emojis, exact decimals), a digest of the brief for your part, and the full plan for your modules: biller adapters, the outbox and worker, notifications, and reconciliation. It also has a mock-biller design, data model, config keys, test plan, a day-by-day slice plan for today to Friday, and rehearsal playbooks for the likely discussion changes (new biller, new notification channel).

A few things in it need your attention:

Your clone has only the NestJS hello-world starter. Nothing from teammates is visible, so the plan builds against agreed interfaces ("ports") that I propose in section 7. Those need agreeing with the person doing payments and the person doing accounts and the wallet.
Section 20 flags three conflicts in the existing docs. The pay-bill sequence diagram sends a TopUpNet "accepted" reply to Unknown, while the user stories and state diagram keep it in SentToBiller. User story US-33 flags Unknown payments found in the settlement file, while the brief says they resolve to Completed. The TopUpNet callback also has to be an exception to the "every endpoint needs a token" rule. I picked the brief-consistent option for each.
docker-compose.yml pulls the API image from Docker Hub. Your local code changes won't show up in docker compose up. Run Postgres from compose and the API with npm run start:dev instead.

To start the first slice (shared ports, outbox, mock billers), run git fetch && git log --oneline origin/main -20, then paste that output, the src/ tree, package.json, and any ORM, money, auth or config files teammates have merged. I'll fill in the table in section 4 and write the first files. If you know which of Mohammad and Abdelhamid is P1, P2 or P3, tell me that too.

---
