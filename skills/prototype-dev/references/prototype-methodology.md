# Prototype Methodology

Choose the lightest prototype that answers the design question.

| Need | Approach |
| --- | --- |
| Quick layout or IA sketch | Create a page with `--plain` and open `index.html` directly. Add workbench scenarios when repeatable state switching helps review. |
| Multi-state feature or an existing product iteration | Add a PRD or flow blueprint when decisions or handoff need a durable record. Check existing behavior and define release slices. |
| A novel interaction such as canvas or timeline editing | Build a focused demo in HTML or an isolated sandbox in the target stack. Implement only the interaction the demo needs to validate. |

## Start with a wireframe

For a new flow, validate hierarchy and behavior first. The workbench stylesheet provides grayscale controls and semantic containers. Keep the page free of preview controls. Put state switches, navigation for reviewers and device choices in `dev.html`.

| HTML | Use |
| --- | --- |
| `<article data-featured>` | Emphasize one card or recommended choice. |
| `<fieldset><legend>Title</legend></fieldset>` | Group controls. Use `data-dashed` for a drop zone. |
| `<details><summary>Options</summary></details>` | Reveal advanced settings. |
| `<dialog>` and `<form method="dialog">` | Validate a modal and its cancel path. |
| `<figure><figcaption>Cover</figcaption></figure>` | Reserve room for an image. |
| `<mark data-solid>` | Label a state. |
| `<blockquote data-note="Question">` | Keep a decision visible during review. Use `notes=hide` for a clean preview. |

Move to product typography, real layout constraints, representative mock content and detailed interactions after validating the flow. Keep page IDs and acceptance scenarios stable so reviewers can repeat the same steps.

## Scope and existing behavior

| Tag | Meaning | Review and handoff |
| --- | --- | --- |
| `data-scope="p0"` | Current release slice | Verify the end-to-end flow and its acceptance criteria. |
| `data-scope="p1"` | Deferred slice | Show it when useful. Use `data-scope-for="p0"` for the fallback a user needs in the current release. |
| `data-scope="reuse"` | Existing capability | Show the footprint, entry points and representative items. Link the actual component with `data-scope-note`. Verify detailed parity against production and the PRD. |
| `data-scope="mock"` | Placeholder or simulated dependency | Replace the placeholder with the project's real component, renderer or service where the release requires it. |

Attach `data-req="REQ-01"` where it helps trace a prototype region to a PRD requirement. Review `p0_only` mode with every relevant fallback enabled and confirm that users can still reach completion or exit. Verify representative `DEFAULT`, `EMPTY`, `LOADING`, `ERROR / GATE`, `EXTREME`, and `EXIT / CANCEL` states for core flows. Record states that do not apply and why.

## Sources and lifecycle

- `dev.config.js` defines pages, parameters and scenario presets. Use `data-wf-scenario` for links within the workbench.
- The accepted project PRD owns product decisions, requirements and acceptance criteria. The workbench PRD links to those IDs. The optional `flow.html` owns the journey, state coverage and UX findings.
- A technical design explains how the selected requirements will work. Trace one action to its final readback, identify the owner of each state change, and record what happens on a failed attempt. Keep the detailed design in one Markdown file per iteration and link to it from the overview. The [Architecture view](shared-workbench-api.md#architecture-and-shared-iteration) can display it directly.
- The target repository's source and project guidance establish existing behavior, architecture and design conventions. Confirm intentional behavior changes against the approved PRD.
- After launch, verify the shipped slice, link it from the archived PRD, and use the project's changelog workflow if requested. For a live follow-on slice, promote shipped `P0` to `REUSE` and scope the next batch explicitly. Archive or remove a completed prototype when the project workflow or the user calls for retirement.

## Review a change that spans releases

1. Give each rule a stable ID in Markdown. Keep the same ID when its implementation moves to a later release. Use separate IDs for independently testable outcomes.
2. Keep iteration, priority and delivery status separate. For example, a requirement can be urgent in the next release while the current release still needs a fallback. Reuse an `iteration` parameter with `shared: true` on the review views that follow the same schedule. Let “All” show the design index. Label summary-only iterations and distinguish verified outcomes from planned checks.
3. Link each acceptance path to a scenario using `data-wf-scenario`. Use a direct page URL when testing a bookmark or missing context. Check that deep links reveal the targeted section even if a filter normally hides it.
4. Validate the critical path with future controls hidden. Exercise a failed attempt, retry or cancel, then return to the entry point. Check for duplicate side effects. Use the same start state when comparing revisions.
5. On handoff, record the source requirement ID, scenario, actor, starting state, action, expected outcome and observed gap. State which interactions still rely on simulated data.

## Decide what should persist

| Data | Storage | Check |
| --- | --- | --- |
| Role, locale, connectivity | `globalParams` | Cross a page boundary, then override explicitly in a destination link. |
| Selected tab, open dialog | `page.params` | Navigate to another page with a similar control. Check that it opens in its own state. |
| Draft, selection, simulated record | `createDemoStore(namespace)` | Edit, navigate, use the preview refresh, and verify the change persists. Reset the pane or start a new scenario and verify it clears. |
| Identity-specific actions | A separate key per actor in the demo store | Switch actors and verify the second actor cannot see the first actor's private state. |
| Feedback for implementation | Inspect export or page notes | Reopen the same scenario at the recorded size and reproduce the issue. |

The store isolates panes and runs. It does not implement account permissions. Model those in your prototype when they affect the design.

## Make browser checks repeatable

Write one test per observable outcome. Use an isolated browser context and close it even on failure. A matching HTML element may still contain placeholder text while the destination script loads. Wait for the expected content, then check controls, counts or navigation. Avoid fixed sleeps.

```js
// prototype.smoke.cjs
module.exports = async ({ browser, base, t, waitForText }) => {
    await t.test('AC-01 restores the draft', async child => {
        const page = await browser.newPage();
        child.after(() => page.close());
        await page.goto(base + '/dev.html?scenario=retry');
        const preview = page.frameLocator('#previewIframe1');
        await preview.locator('#message').fill('Larger labels');
        await preview.getByText('Review', { exact: true }).click();
        await waitForText(preview.locator('#preview'), 'Larger labels');
    });
};
```

A static ID match only checks that both documents contain the same identifiers. Verify the meaning of each changed requirement with an acceptance test or manual walkthrough.
