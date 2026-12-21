# prototype-dev

[English](README.md) · [Skill 说明](skills/prototype-dev/SKILL.md) · [独立版 API](skills/prototype-dev/references/config-and-bridge-api.md) · [共享版 API](skills/prototype-dev/references/shared-workbench-api.md)

用 AI 编程助手生成交互式 HTML 原型，在浏览器中切换设备、走查流程，或并排比较同一页面的两种状态。预览控件都在 `dev.html` 中，单独打开业务页面时只会看到产品界面。

![阅读清单双屏对比，左侧保留一本书，右侧展示移除后的空书架](docs/reading-list.png)

## 安装 Skill

准备好 Node.js 和 npm 后，在目标项目中执行以下命令，按提示选择编程助手。

```sh
npx skills add ChatTreeNet/prototype-dev --skill prototype-dev
```

安装后，可以试试这段提示词。

> 使用 prototype-dev 在 prototype/books 里做一个阅读清单。先画线框图，用两台手机并排展示有书和空书架两种状态。可以移除最后一本书，也可以撤销。

如果还需要结合现有代码和需求撰写或评审技术方案，可以单独安装 [technical-design](skills/technical-design/SKILL.md)。只用 `prototype-dev` 就能在工作台查看方案。

```sh
npx skills add ChatTreeNet/prototype-dev --skill technical-design
```

> 使用 technical-design 评审本轮的草稿恢复方案。沿着 REQ-01 核对现有读写逻辑，说明重试失败后如何恢复，把验收项关联到原型场景。

## 选择模式

| 需求 | 初始化选项 | 预览方式 |
| --- | --- | --- |
| 快速验证一个交互 | `--plain` | 直接打开 `index.html` |
| 在多种设备上预览单个原型 | 默认或 `--standalone` | 以原型目录为服务根目录 |
| 走查场景、跨页草稿和交付范围 | `--shared` | 以包含 `_runtime` 的父目录为服务根目录 |
| 补充用户旅程和状态覆盖表 | `--with-flow` | 在共享工作台打开 Blueprint |
| 查看 Markdown 技术方案 | `--with-architecture` | 在共享工作台打开 Architecture |

## 运行独立版示例

只需 Git、Bash 和 Python 3，就能直接体验预览工作台。

```sh
git clone https://github.com/ChatTreeNet/prototype-dev.git
cd prototype-dev
bash skills/prototype-dev/scripts/init-prototype.sh examples/reading-list
python3 -m http.server 8100 --bind 127.0.0.1 --directory examples/reading-list
```

打开[预览工作台](http://127.0.0.1:8100/dev.html)，点击 **Remove from shelf**，观察侧栏的 **Shelf** 同步切换到 **Empty**。点击数字标记查看设计说明。在 **Scenarios** 中选择 **Before and after removal**，即可并排比较移除前后的书架。

独立工作台通过公共 CDN 加载 Tailwind CSS 和 Font Awesome。参数会出现在网址和浏览器存储中，建议使用模拟数据进行本地评审。

## 创建自己的原型

在克隆的仓库根目录执行 `bash skills/prototype-dev/scripts/init-prototype.sh prototype/books`，再编辑生成的 `prototype/books/index.html`。已有页面可以手动引入样式和桥接脚本。

```html
<link rel="stylesheet" href="./wireframe.css">
<script src="./dev-bridge.js" defer></script>
```

- 在 [dev.config.js](examples/reading-list/dev.config.js) 中声明页面、设备、参数和走查场景。
- 用 `data-wf-when` 控制元素显示，用 `data-wf-set` 绑定按钮操作。可参考[示例页面](examples/reading-list/index.html)。
- 把上面启动命令中的服务目录换成 `prototype/books`。交互流程确定后，再换上产品的视觉样式。

### 更新已有原型

重新初始化现在会保留已有文件。如需更新独立版的 `dev.html`、`dev-bridge.js` 和 `wireframe.css`，检查本地修改后再加 `--refresh`。只有传入 `--force-config` 才会覆盖 `dev.config.js`。从独立版迁移到共享版时，需要一起调整工作台入口和业务页面的资源引用。

## 运行共享版示例

[意见反馈示例](examples/feedback) 使用本地资源，无需公共 CDN。在仓库根目录运行以下命令。

```sh
bash skills/prototype-dev/scripts/sync-runtime.sh examples
bash skills/prototype-dev/scripts/init-prototype.sh examples/feedback --with-architecture
python3 -m http.server 8101 --bind 127.0.0.1 --directory examples
```

打开[需求视图](http://127.0.0.1:8101/feedback/dev.html?mode=prd)，点击 **Try offline recovery**，填写反馈并点击 **Review**，观察断网、重连后草稿是否保留。切换到 **Compare connections**，在左右两屏分别输入文字，检查两份草稿是否独立。

- 按 `S` 切到仅 P0 视图，查看折叠提示如何变为单行提示。按 `I` 定位元素，按 `N` 写笔记，按 `G` 打开指南。
- 打开[带筛选条件的需求链接](http://127.0.0.1:8101/feedback/dev.html?mode=prd&iteration=1#REQ-02)，即使当前迭代隐藏了目标需求，也能自动显示。
- 打开[技术方案索引](http://127.0.0.1:8101/feedback/dev.html?mode=architecture&iteration=all)，进入 **First**，点击 **AC-01** 回到 PRD。选择 **Next** 后切回 **Architecture**，此时只显示第二轮摘要。[Markdown 总览](examples/feedback/technical-design.md)里有[第一轮方案](examples/feedback/technical-design-1.md)的链接。
- 同一父目录下的原型共用一套运行文件。用 `sync-runtime.sh examples --check` 检查差异，核对本地修改后再用 `sync-runtime.sh examples --upgrade` 更新。

新原型可以同时传入 `--with-flow --with-architecture`，再编辑 `technical-design.md`。已有配置会保留，需要手动注册新视图。[共享版 API](skills/prototype-dev/references/shared-workbench-api.md#architecture-and-shared-iteration) 介绍如何在需求、蓝图和技术方案间共享迭代筛选。[评审与交接指南](skills/prototype-dev/references/prototype-methodology.md) 介绍如何划分交付范围、管理场景数据和设计验收用例。

## 验证原型

静态检查需要 Python 3.9+ 和 Node.js 20+，可检查相对链接、锚点、参数值、场景、JavaScript 语法及可选的需求编号。检查器会执行 `dev.config.js`，浏览器模式还会执行项目内可选的 [冒烟测试](examples/feedback/prototype.smoke.cjs)，请仅对可信项目运行。

```sh
python3 skills/prototype-dev/scripts/check-prototype.py examples/feedback
# 可选的浏览器验证
npm install --no-save --package-lock=false playwright
npx playwright install chromium
python3 skills/prototype-dev/scripts/check-prototype.py examples/feedback --browser
```
