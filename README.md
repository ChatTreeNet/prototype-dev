# prototype-dev

[简体中文](README.zh-CN.md) · [Skill instructions](skills/prototype-dev/SKILL.md) · [Standalone API](skills/prototype-dev/references/config-and-bridge-api.md) · [Shared API](skills/prototype-dev/references/shared-workbench-api.md)

Build interactive HTML prototypes with an agent, then review them in a browser. Switch devices, walk through a flow, or compare two states of the same page. The preview controls live in `dev.html`, so you can also open the product page on its own.

![Reading List in comparison mode, with a saved book on the left and the empty shelf on the right](docs/reading-list.png)

## Install the skill

Run this in your project with Node.js and npm available. Select your agent when prompted.

```sh
npx skills add ChatTreeNet/prototype-dev --skill prototype-dev
```

Try this prompt in your agent:

> Use prototype-dev to build a reading list in prototype/books. Start with a wireframe. Show the saved and empty states side by side on mobile. Let me remove the last book and undo the action.

To draft or review a proposal against existing code and requirements, install the optional [technical-design skill](skills/technical-design/SKILL.md). The Architecture view works with `prototype-dev` alone.

```sh
npx skills add ChatTreeNet/prototype-dev --skill technical-design
```

> Use technical-design to review draft recovery for this iteration. Trace REQ-01 through the existing code, identify what happens if a retry fails, and link each acceptance check to a prototype scenario.

## Choose a mode

| Use case | Initializer option | Preview |
| --- | --- | --- |
| Try one interaction | `--plain` | Open `index.html` directly |
| Preview one prototype on multiple devices | Default or `--standalone` | Serve the prototype directory |
| Review scenarios, drafts and release scope | `--shared` | Serve the parent containing `_runtime` |
| Include a journey and state coverage table | `--with-flow` | Open Blueprint in shared mode |
| Review a Markdown technical design | `--with-architecture` | Open Architecture in shared mode |

## Try the standalone workbench

With Git, Bash and Python 3, you can try the workbench without an agent or a build step.

```sh
git clone https://github.com/ChatTreeNet/prototype-dev.git
cd prototype-dev
bash skills/prototype-dev/scripts/init-prototype.sh examples/reading-list
python3 -m http.server 8100 --bind 127.0.0.1 --directory examples/reading-list
```

Open [the workbench](http://127.0.0.1:8100/dev.html). Click **Remove from shelf** and watch **Shelf** switch to **Empty** in the sidebar. Click the numbered pin to read the design note. Select **Before and after removal** under **Scenarios** to compare the two states.

The standalone workbench loads Tailwind CSS and Font Awesome from public CDNs. Use sample data for local reviews. Parameters appear in URLs and browser storage.

## Build your own prototype

From the cloned repository, run `bash skills/prototype-dev/scripts/init-prototype.sh prototype/books`. Edit the generated `prototype/books/index.html`. For existing pages, include the stylesheet and bridge.

```html
<link rel="stylesheet" href="./wireframe.css">
<script src="./dev-bridge.js" defer></script>
```

- Define pages, devices, parameters and scenarios in [dev.config.js](examples/reading-list/dev.config.js).
- Bind elements with `data-wf-when` and buttons with `data-wf-set`. See the [example page](examples/reading-list/index.html).
- Serve `prototype/books` as above. When the flow is ready, replace the wireframe styling with your product styles.

### Update an existing prototype

The initializer now preserves existing files on reruns. To update the three generated standalone files (`dev.html`, `dev-bridge.js`, `wireframe.css`), review any local edits and run the initializer with `--refresh`. Only `--force-config` replaces `dev.config.js`. Switching between standalone and shared layouts requires migrating the launcher and page imports together.

## Try the shared workbench

The [feedback example](examples/feedback) uses a local runtime and works without public CDNs. Run these commands from the repository root.

```sh
bash skills/prototype-dev/scripts/sync-runtime.sh examples
bash skills/prototype-dev/scripts/init-prototype.sh examples/feedback --with-architecture
python3 -m http.server 8101 --bind 127.0.0.1 --directory examples
```

Open [the requirements](http://127.0.0.1:8101/feedback/dev.html?mode=prd). Choose **Try offline recovery**, write a message and click **Review**. The draft stays available while you reconnect. Choose **Compare connections** and type in each pane to check isolation.

- **Review a release** with `S`. Switch to P0 and watch the expandable tips become an inline hint. Press `I` to inspect an element, `N` for notes or `G` for the guide.
- **Link to a requirement** with [a filtered deep link](http://127.0.0.1:8101/feedback/dev.html?mode=prd&iteration=1#REQ-02). The page reveals the linked item even when its iteration is hidden.
- **Review the [technical design](http://127.0.0.1:8101/feedback/dev.html?mode=architecture&iteration=all)**. Open **First** and follow **AC-01** back to the PRD. Choose **Next**, then **Architecture**. The second iteration has only a summary. The [Markdown overview](examples/feedback/technical-design.md) links to the [first design](examples/feedback/technical-design-1.md).
- **Share one runtime** across sibling prototypes. Run `sync-runtime.sh examples --check` to detect differences and `sync-runtime.sh examples --upgrade` to update the shared copy after reviewing local changes.

For a new prototype, combine `--with-flow --with-architecture` to include both views. Edit `technical-design.md` to replace the starter. If you already have a configuration, register the new view manually. The [shared API](skills/prototype-dev/references/shared-workbench-api.md#architecture-and-shared-iteration) explains how to share iteration filters with the PRD and Blueprint. See [Review and handoff](skills/prototype-dev/references/prototype-methodology.md) for release scope, scenario data and acceptance checks.

## Verify a prototype

Static checks require Python 3.9+ and Node.js 20+. They validate relative links, anchors, parameter values, scenarios, JavaScript syntax and optional requirement IDs. Use trusted local projects only. The checker evaluates `dev.config.js` and browser mode executes the optional [smoke tests](examples/feedback/prototype.smoke.cjs).

```sh
python3 skills/prototype-dev/scripts/check-prototype.py examples/feedback
# Optional browser checks
npm install --no-save --package-lock=false playwright
npx playwright install chromium
python3 skills/prototype-dev/scripts/check-prototype.py examples/feedback --browser
```
