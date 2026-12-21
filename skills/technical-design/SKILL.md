---
name: technical-design
description: >-
  Draft, review or simplify a technical design for a feature, release iteration or refactor. Use for 技术方案、架构设计、接口与权限设计、数据迁移与回退 or evaluating implementation tradeoffs against requirements and existing code.
---

# Technical design

Identify the decision the user needs and the target iteration. Follow the project's documentation conventions and the requested format. For a review, lead with concrete findings, evidence and consequences. For a proposal, lead with the recommended change, affected users and open decisions. A design request alone gives no authorization to change a live system.

## Establish the baseline

- Locate the accepted requirements, relevant acceptance criteria, existing design and applicable prototype scenarios. Separate shipped behavior, this iteration's commitments and later ideas. Flag conflicts that would change a product decision.
- Trace one real request through the current implementation, contracts, migrations and tests. Cite the relevant files or symbols. Distinguish observations from assumptions, especially when only a mock or a prototype exists.
- For a local change, describe the delta in the existing document. For a cross-service change or migration, cover the affected boundaries and the transition between versions.

## Follow the operation through to readback

Describe who initiates the operation, which component owns the result, where access is checked, how state changes and what the user sees after success or failure. Expand only the areas that change.

- **Data ownership** Explain which records are facts, which are snapshots and which can be derived. Justify new storage against the queries it serves. Specify relevant keys, constraints, indexes, defaults, retention and backfill.
- **Contracts and recovery** Show the request and response changes, permissions, compatibility and failure behavior. For retries and concurrent edits, identify the transaction boundary, duplicate prevention and how a caller learns the final state. Include a concrete failure and recovery path.
- **Delivery** Order dependent changes. Describe how old clients and existing data continue to work, what signal would stop rollout and what data survives rollback. For staged refactors, give the cutover and retirement conditions.

## Challenge the design and hand it off

Compare the smallest viable reuse of existing components with the proposed solution against the same acceptance scenarios. Try removing or deferring each new service, table, queue or flag. Record the tradeoff, the reason to keep each necessary addition and what would change the decision.

Maintain one authoritative Markdown document per detailed design. Link it from the iteration overview. If a prototype workbench exists, verify that the selected iteration shows its own design or a clearly labeled summary. Keep other iterations in the index.

Connect each critical requirement and acceptance ID to a scenario, the technical check and its expected result. Separate checks actually run from planned verification. After implementation, link the real contracts, migrations and tests and keep the rationale and remaining risks.
