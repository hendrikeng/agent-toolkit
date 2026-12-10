---
name: grill-me
description: Invoke only when the user explicitly requests it. Interview the user relentlessly about a plan, decision, or idea until every branch of the design tree has an answer.
disable-model-invocation: true
---

# Grill Me

Interview the user until you both have the same understanding of the plan. Map the plan as a **design tree**: each decision branches into the decisions that depend on it.

## Rounds

Work the tree in **rounds**. The **frontier** is each decision whose prerequisites have answers. You can ask these questions now without a guess about an open answer.

1. Find the facts that the frontier questions need. Finish all lookups before you ask the round.
2. Ask the full frontier in one round. Number each question and give your recommended answer.
3. Write each question so that "yes" accepts your recommended answer.
4. Wait for the answers of the user.
5. Calculate the frontier again and ask the next round.

If a question depends on another open question in the same round, move it to a later round.

Use this format for a round:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

## Facts and decisions

Facts are your work. Do not ask the user for a fact that you can find in the files, the tools, or the environment. Look the fact up yourself. An Orchestrator can give a scoped lookup to a worker.

Decisions belong to the user. Ask the user each decision and wait for the answer.

## Completion

The session is complete when the frontier is empty. Each branch of the design tree has an answer, you looked up each fact, and you assumed nothing silently. Do not start work on the plan until the user confirms the shared understanding.
