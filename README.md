# prototype-dev

[简体中文](README.zh-CN.md) · [Skill instructions](skills/prototype-dev/SKILL.md) · [Configuration and bridge API](skills/prototype-dev/references/config-and-bridge-api.md)

Build interactive HTML prototypes with an agent, then review them in a browser. Switch devices, walk through a flow, or compare two states of the same page. The preview controls live in `dev.html`, so you can also open the product page on its own.

![Reading List in comparison mode, with a saved book on the left and the empty shelf on the right](docs/reading-list.png)

## Install the skill

Run this in your project with Node.js and npm available. Select your agent when prompted.

```sh
npx skills add ChatTreeNet/prototype-dev --skill prototype-dev
```

Try this prompt in your agent:

> Use prototype-dev to build a reading list in prototype/books. Start with a wireframe. Show the saved and empty states side by side on mobile. Let me remove the last book and undo the action.

## Run the example

With Git, Bash and Python 3, you can try the workbench without an agent or a build step.

```sh
git clone https://github.com/ChatTreeNet/prototype-dev.git
cd prototype-dev
bash skills/prototype-dev/scripts/init-prototype.sh examples/reading-list
python3 -m http.server 8100 --bind 127.0.0.1 --directory examples/reading-list
```

Open [the workbench](http://127.0.0.1:8100/dev.html). Click **Remove from shelf** and watch **Shelf** switch to **Empty** in the sidebar. Click the numbered pin to read the design note. Select **Before and after removal** under **Scenarios** to compare the two states.

The workbench loads Tailwind CSS and Font Awesome from public CDNs. Use sample data for local reviews. Parameters appear in URLs and browser storage.

## Build your own prototype

From the cloned repository, run `bash skills/prototype-dev/scripts/init-prototype.sh prototype/books`. Create `prototype/books/index.html` and include these files:

```html
<link rel="stylesheet" href="./wireframe.css">
<script src="./dev-bridge.js" defer></script>
```

- Define pages, devices, parameters and scenarios in [dev.config.js](examples/reading-list/dev.config.js).
- Bind elements with `data-wf-when` and buttons with `data-wf-set`. See the [example page](examples/reading-list/index.html).
- Serve `prototype/books` as above. When the flow is ready, replace the wireframe styling with your product styles.

Running the initializer again refreshes `dev.html`, `dev-bridge.js` and `wireframe.css`. It preserves `dev.config.js` unless you pass `--force-config`. Keep custom styles in a separate file.
