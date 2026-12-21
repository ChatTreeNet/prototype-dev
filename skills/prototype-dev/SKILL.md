---
name: prototype-dev
description: >-
  Build or iterate on clickable static HTML prototypes, from wireframes to interactive product flows. Use for device previews, reproducible scenarios, side-by-side comparisons, reviewing scope, PRDs and technical designs in a prototype workbench, and browser acceptance checks.
---

# Prototype Dev

Start with the design question and a user-visible outcome. Inspect the existing pages, configuration, design conventions and tests. When iterating, keep the project's current mode and working links. Use mock data only.

## Choose a starting point

Run the scripts relative to this skill directory. The examples use a target path relative to your project.

| Need | Initialization | Entry point |
| --- | --- | --- |
| One interaction or a quick layout decision | `scripts/init-prototype.sh prototype/demo --plain` | `index.html` |
| A single prototype with device frames, parameters and comparison | `scripts/init-prototype.sh prototype/demo` | `dev.html` |
| Multi-page state, review tools, or several prototypes in one project | Prepare the shared runtime below, then use `--shared` | `dev.html` |
| A journey and a state coverage table | Use `--with-flow` in place of `--shared` | Blueprint in `dev.html` |
| A Markdown technical design with optional iteration filters | Use `--with-architecture` alone or with `--with-flow` | Architecture in `dev.html` |

For a shared workbench, install the runtime once beside the prototype directories. Serve their common parent over HTTP.

```sh
scripts/sync-runtime.sh prototype
scripts/init-prototype.sh prototype/demo --shared
python3 -m http.server 8100 --bind 127.0.0.1 --directory prototype
```

Open `http://127.0.0.1:8100/demo/dev.html`. For standalone mode, serve only the demo directory and open `/dev.html`. Use the [standalone API](references/config-and-bridge-api.md) or [shared API](references/shared-workbench-api.md) for exact imports, devices and configuration.

Initialization preserves authored files. If adding a workbench to existing HTML, add the correct page imports yourself. Use `--refresh` only to replace a standalone runtime and `--force-config` only to replace a configuration. Check the shared runtime with `scripts/sync-runtime.sh prototype --check`. Review local changes before using `--upgrade`, which updates all prototypes sharing that runtime.

## Build the interaction

1. Implement one primary action and a way back. For early wireframes use semantic HTML with the bundled `wireframe.css`. Prefer native buttons, labels, details and dialogs. Once the interaction is agreed, use the product's design tokens and preserve the validated states.
2. Keep presentation controls in the workbench. Split distinct routes into HTML files. Register each in `dev.config.js` with a stable ID and group related pages. Share repeated UI with `ProtoDevBridge.registerSlot`.
3. Put reviewable states in `page.params` and shared choices such as role or locale in `globalParams`. Use `data-wf-when` for visibility, `data-wf-set` for actions and `data-mark` for design notes. Use `onParamsChange` to render complex states and `notifyStateChange` for user actions. Avoid notifying from the render callback.
4. In shared mode use `createDemoStore` for drafts or other mutable data that should survive a journey. Compare two states and confirm they remain independent. Keep real data and credentials out of URLs, storage and notes.
5. For multi-iteration reviews, link requirements to named scenarios, show the current release fallback and verify the path back to a working state. See [Review and handoff](references/prototype-methodology.md). Use Inspect to capture the affected element, viewport and state when a reviewer flags an issue.
6. When a technical proposal accompanies the prototype, keep the design in Markdown and use the [Architecture view](references/shared-workbench-api.md#architecture-and-shared-iteration) to show the selected iteration. Register new views manually in a preserved config. Check the links back to requirements and verify that changing the review iteration leaves business screens alone.

## Verify changes

Run checks only on trusted projects. The checker evaluates the local config. Browser mode also executes an optional `prototype.smoke.cjs` in the prototype directory.

```sh
python3 scripts/check-prototype.py prototype/demo
python3 scripts/check-prototype.py prototype/demo --browser
```

Static checks need Python 3.9+ and Node.js 20+. Browser checks also need Playwright and Chromium. For each changed flow verify the expected outcome, a recovery action, and the smallest supported viewport. After navigation, wait for the destination content before asserting. Report the entry URL, scenario IDs, checks run and any remaining gaps.
