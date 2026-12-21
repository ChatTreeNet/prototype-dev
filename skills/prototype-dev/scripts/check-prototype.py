#!/usr/bin/env python3
"""Check links, scenario references, and JavaScript in a static prototype."""
import argparse
import json
import os
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit


SKILL = Path(__file__).resolve().parent.parent
CONFIG_READER = """
const fs = require('node:fs');
const vm = require('node:vm');
const file = process.argv[1];
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file, timeout: 500 });
console.log(JSON.stringify(sandbox.window.PROTO_DEV_CONFIG));
"""
DESIGN_READER = """
const fs = require('node:fs');
const vm = require('node:vm');
// Load the bundled scripts independently of the host project's package.json module type.
function loadScript(filename) {
  const sandbox = { module: { exports: {} }, exports: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename });
  return sandbox.module.exports;
}
const marked = loadScript('marked.umd.js');
const { readIndex } = loadScript('architecture.js');
const { file, options } = JSON.parse(fs.readFileSync(0, 'utf8'));
const tokens = marked.lexer(fs.readFileSync(file, 'utf8'));
const links = [];
let sections = 0;
marked.walkTokens(tokens, token => {
  if (token.type === 'heading' && token.depth === 2) sections++;
  if (token.type === 'link') links.push(token.href);
});
const index = options.length ? Object.fromEntries(readIndex(tokens, options)) : {};
console.log(JSON.stringify({ sections, index, links }));
"""
PRD_ID = r"(?:DEC|REQ|AC)-\d+[a-z]?"
META_IDS = {"prd": "prd", "blueprint": "flow", "architecture": "architecture"}


class Html(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = []
        self.scripts = []
        self.script = None
        self.feed(path.read_text(encoding="utf-8"))
        self.ids = Counter(attrs["id"] for _, _, attrs in self.tags if "id" in attrs)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        line = self.getpos()[0]
        self.tags.append((line, tag, attrs))
        if tag == "script" and "src" not in attrs:
            kind = attrs.get("type", "")
            if kind in ("", "module", "text/javascript", "application/javascript"):
                self.script = [line, kind, ""]

    def handle_data(self, data):
        if self.script is not None:
            self.script[2] += data

    def handle_endtag(self, tag):
        if tag == "script" and self.script is not None:
            self.scripts.append(self.script)
            self.script = None


def scalar(value):
    return json.dumps(value) if isinstance(value, bool) else str(value)


def verify(root):
    issues = []

    def error(path, line, message):
        issues.append(f"{path}:{line} {message}")

    def check_js(path, line, code, kind=""):
        command = ["node", "--check"]
        if kind == "module":
            command.append("--input-type=module")
        result = subprocess.run([*command, "-"], input=code, text=True, capture_output=True)
        if result.returncode:
            error(path, line, result.stderr.strip())

    def read_config(path):
        if not path.is_file():
            error(path, 1, "workbench config is missing")
            return {}
        result = subprocess.run(["node", "-e", CONFIG_READER, str(path)], text=True, capture_output=True)
        if result.returncode:
            error(path, 1, result.stderr.strip())
            return {}
        try:
            config = json.loads(result.stdout)
        except ValueError:
            config = None
        if not isinstance(config, dict):
            error(path, 1, "expected window.PROTO_DEV_CONFIG")
            return {}
        return config

    def index(items, label):
        mapping = {}
        for item in items:
            key = item.get("id")
            if not key or key in mapping:
                error(config_file, 1, f"missing or duplicate {label} ID {key!r}")
            else:
                mapping[key] = item
        return mapping

    def params_for(page):
        return {**config.get("globalParams", {}), **page.get("params", {})}

    def check_params(page, params, label):
        definitions = params_for(page)
        for key, value in params.items():
            if key not in definitions and key != "scope_view":
                error(config_file, 1, f"{label}: undeclared parameter {key!r}")
            options = definitions.get(key, {}).get("options", [])
            if options and scalar(value) not in {scalar(option["value"]) for option in options}:
                error(config_file, 1, f"{label}: invalid {key}={value!r}")

    def check_view(view, label):
        target = view.get("pageId")
        page = pages.get(target)
        if page is None:
            error(config_file, 1, f"{label}: unknown pageId {target!r}")
            return
        if "device" in view and view["device"] not in devices:
            error(config_file, 1, f"{label}: unknown device {view['device']!r}")
        check_params(page, view.get("params", {}), label)

    def read_design(path, options=()):
        if not path.is_file():
            error(config_file, 1, f"missing architecture source {path}")
            return {}
        result = subprocess.run(["node", "-e", DESIGN_READER], cwd=SKILL / "resources/runtime",
                                input=json.dumps({"file": str(path), "options": options}),
                                text=True, capture_output=True)
        if result.returncode:
            error(path, 1, result.stderr.strip())
            return {}
        document = json.loads(result.stdout)
        if prd.get("sourceMarkdown"):
            for href in document["links"]:
                link = urlsplit(href)
                if link.scheme or link.netloc or not link.fragment:
                    continue
                if ((path.parent / unquote(link.path)).resolve() == (root / prd["sourceMarkdown"]).resolve()
                        and unquote(link.fragment) not in prd_ids):
                    error(path, 1, f"unknown PRD anchor in {href!r}")
        return document

    html = {path: Html(path) for path in sorted(root.rglob("*.html"))
            if "node_modules" not in path.relative_to(root).parts}
    config_file = root / "dev.config.js"
    launcher = root / "dev.html"
    config = read_config(config_file) if launcher in html or config_file.exists() else {}
    pages = index(config.get("pages", []), "page")
    scenarios = index(config.get("scenarios", []), "scenario")
    devices = {device.get("id") if isinstance(device, dict) else device for device in config.get(
        "devices", ["desktop", "tablet", "mobile"]
    )}
    meta = {key: config[key] for key in META_IDS if config.get(key)}
    page_params = {}
    for device in config.get("devices", []):
        if isinstance(device, str) and device not in {"desktop", "client", "tablet", "mobile"}:
            error(config_file, 1, f"unknown device preset {device!r}")
    if launcher in html and not pages:
        error(config_file, 1, "workbench needs at least one page")
    if not html:
        error(root, 1, "no HTML pages found")
    if "defaultPage" in config:
        check_view({"pageId": config["defaultPage"]}, "defaultPage")
    if "defaultDevice" in config and config["defaultDevice"] not in devices:
        error(config_file, 1, f"unknown defaultDevice {config['defaultDevice']!r}")
    for side, view in config.get("comparisonDefaults", {}).items():
        check_view(view, f"comparisonDefaults.{side}")

    meta_by_id = {}
    for label, view in meta.items():
        key = view.get("id", META_IDS[label])
        if key in pages or key in meta_by_id:
            error(config_file, 1, f"{label} view duplicates a page ID")
        meta_by_id[key] = label
    used_files = set()
    for page in [*pages.values(), *meta.values()]:
        path = (root / page.get("file", "")).resolve()
        if path in used_files:
            error(config_file, 1, f"duplicate page file {page.get('file')!r}")
        used_files.add(path)
        page_params[path] = params_for(page)
        if path not in html:
            error(config_file, 1, f"page {page.get('id')!r}: missing HTML file {page.get('file')!r}")
        for key, definition in page_params[path].items():
            if "default" in definition:
                check_params(page, {key: definition["default"]}, f"page {page.get('id')}")

    prd = meta.get("prd", {})
    prd_html = html.get((root / prd.get("file", "")).resolve())
    prd_ids = set(prd_html.ids) if prd_html else set()
    architecture = meta.get("architecture", {})
    design_page = html.get((root / architecture.get("file", "")).resolve())
    bundled_design = design_page and any(
        urlsplit(attrs.get("src") or "").path.endswith("/_runtime/architecture.js")
        for _, tag, attrs in design_page.tags if tag == "script"
    )
    iteration = architecture.get("params", {}).get("iteration", {})
    options = iteration.get("options", [])
    default_iteration = iteration.get("default", options[0]["value"] if options else "")
    design_sections = {}
    if architecture.get("sourceMarkdown"):
        source = root / architecture["sourceMarkdown"]
        document = read_design(source, options if bundled_design else [])
        if bundled_design:
            if not options:
                design_sections[""] = document.get("sections", 0)
            for key, entry in document.get("index", {}).items():
                if entry.get("path"):
                    detail = read_design(source.parent / entry["path"])
                    design_sections[key] = detail.get("sections", 0)
    elif bundled_design:
        error(config_file, 1, "architecture.sourceMarkdown is required by the bundled view")

    for sid, scenario in scenarios.items():
        mode = scenario.get("mode") or meta_by_id.get(scenario.get("pageId")) or (
            "comparison" if "comparison" in scenario else "single")
        if mode in META_IDS:
            if mode not in meta:
                error(config_file, 1, f"scenario {sid!r}: {mode} view is missing")
                continue
            check_params(meta[mode], scenario.get("params", {}), f"scenario {sid}")
            anchor = scenario.get("hash", "").lstrip("#")
            page = html.get((root / meta[mode].get("file", "")).resolve())
            section = re.fullmatch(r"section-([1-9]\d*)", anchor) if mode == "architecture" else None
            selected = scalar(scenario.get("params", {}).get("iteration", default_iteration))
            if section and int(section[1]) <= design_sections.get(selected, 0):
                continue
            if anchor and page and anchor not in page.ids:
                error(config_file, 1, f"scenario {sid!r}: unknown anchor {anchor!r}")
        elif mode == "comparison":
            for side in ("left", "right"):
                check_view(scenario.get("comparison", {}).get(side, {}), f"scenario {sid}.{side}")
        elif mode == "single":
            check_view(scenario, f"scenario {sid}")
        else:
            error(config_file, 1, f"scenario {sid!r}: unknown mode {mode!r}")

    if prd.get("sourceMarkdown"):
        source = root / prd["sourceMarkdown"]
        if not source.is_file():
            error(config_file, 1, f"missing PRD source {prd['sourceMarkdown']!r}")
        else:
            ids = set(re.findall(rf"^\s*(?:#+|\|)\s*({PRD_ID})\b", source.read_text(encoding="utf-8"), re.M))
            shown = {key for key in prd_ids if re.fullmatch(PRD_ID, key)}
            if ids != shown:
                error(source, 1, f"PRD IDs differ from workbench: missing {sorted(ids - shown)}, extra {sorted(shown - ids)}")

    for path, page in html.items():
        for anchor, count in page.ids.items():
            if count > 1:
                error(path, 1, f"duplicate anchor {anchor!r}")
        for line, tag, attrs in page.tags:
            if "data-scope" in attrs and attrs["data-scope"] not in ("p0", "p1", "reuse", "mock"):
                error(path, line, f"unknown data-scope {attrs['data-scope']!r}")
            if "data-scope-for" in attrs and attrs["data-scope-for"] != "p0":
                error(path, line, "data-scope-for expects p0")
            sid = attrs.get("data-wf-scenario")
            if sid and sid not in scenarios:
                error(path, line, f"unknown data-wf-scenario {sid!r}")
            if prd_html:
                for req in re.findall(PRD_ID, attrs.get("data-req") or ""):
                    if req not in prd_ids:
                        error(path, line, f"unknown requirement {req!r}")
            for attribute in ("data-wf-when", "data-wf-set", "data-wf-reveal"):
                for clause in (attrs.get(attribute) or "").split(";"):
                    key, equals, values = clause.partition("=")
                    if not clause.strip():
                        continue
                    if not equals or not key.strip() or not values.strip():
                        error(path, line, f"{attribute}: expected key=value in {clause!r}")
                        continue
                    options = page_params.get(path, {}).get(key.strip(), {}).get("options", [])
                    if options:
                        allowed = {scalar(option["value"]) for option in options}
                        for value in values.split(","):
                            if value.strip().removeprefix("!") not in allowed:
                                error(path, line, f"{attribute}: invalid {key.strip()}={value.strip()!r}")
            for attribute in {"a": ("href",), "link": ("href",), "script": ("src",),
                              "img": ("src",), "source": ("src",)}.get(tag, ()):
                raw = attrs.get(attribute)
                if not raw:
                    continue
                link = urlsplit(raw)
                if link.scheme or link.netloc or link.path.startswith("/"):
                    continue
                target = (path.parent / unquote(link.path)).resolve() if link.path else path
                if target.is_dir():
                    target = target / "index.html"
                if not target.is_file():
                    error(path, line, f"missing relative {attribute} {raw!r}")
                elif link.fragment and target in html and unquote(link.fragment) not in html[target].ids:
                    error(path, line, f"unknown anchor in {raw!r}")
        for line, kind, script in page.scripts:
            check_js(path, line, script, kind)
    for path in sorted(root.rglob("*")):
        if "node_modules" in path.relative_to(root).parts:
            continue
        if path.is_file() and path.suffix in (".js", ".mjs", ".cjs"):
            check_js(path, 1, path.read_text(encoding="utf-8"), "module" if path.suffix == ".mjs" else "")

    if launcher in html and any("../_runtime/" in (attrs.get("src") or "")
                                for _, _, attrs in html[launcher].tags):
        check = subprocess.run(["bash", str(SKILL / "scripts/sync-runtime.sh"), str(root.parent), "--check"],
                               text=True, capture_output=True)
        if check.returncode:
            issues.append(check.stderr.strip())

    return issues, len(html), len(scenarios)


def main():
    parser = argparse.ArgumentParser(description=__doc__,
        epilog="Use trusted projects only. Checks evaluate dev.config.js. --browser also runs prototype.smoke.cjs.")
    parser.add_argument("prototype", type=Path)
    parser.add_argument("--browser", action="store_true", help="run the workbench and optional prototype.smoke.cjs checks")
    args = parser.parse_args()
    root = args.prototype.resolve()
    try:
        issues, pages, scenarios = verify(root)
    except (AttributeError, KeyError, TypeError, ValueError) as error:
        parser.exit(1, f"Invalid prototype configuration: {error}\n")
    if issues:
        print("\n".join(issues), file=sys.stderr)
        return 1
    print(f"Checked {pages} HTML files and {scenarios} scenarios in {root.name}.", flush=True)
    if args.browser:
        env = {**os.environ, "PROTOTYPE_CHECK_TARGET": str(root)}
        tests = SKILL / "tests"
        return subprocess.run(["node", "--test", str(tests / "scaffold.test.cjs"), str(tests / "workbench.test.cjs")],
                              env=env).returncode
    return 0


if __name__ == "__main__":
    sys.exit(main())
