# prototype-dev

[English](README.md) · [Skill 说明](skills/prototype-dev/SKILL.md) · [配置与桥接 API](skills/prototype-dev/references/config-and-bridge-api.md)

用 AI 编程助手生成交互式 HTML 原型，在浏览器中切换设备、走查流程，或并排比较同一页面的两种状态。预览控件都在 `dev.html` 中，单独打开业务页面时只会看到产品界面。

![阅读清单双屏对比，左侧保留一本书，右侧展示移除后的空书架](docs/reading-list.png)

## 安装 Skill

准备好 Node.js 和 npm 后，在目标项目中执行以下命令，按提示选择编程助手。

```sh
npx skills add ChatTreeNet/prototype-dev --skill prototype-dev
```

安装后，可以试试这段提示词。

> 使用 prototype-dev 在 prototype/books 里做一个阅读清单。先画线框图，用两台手机并排展示有书和空书架两种状态。可以移除最后一本书，也可以撤销。

## 运行示例

只需 Git、Bash 和 Python 3，就能直接体验预览工作台。

```sh
git clone https://github.com/ChatTreeNet/prototype-dev.git
cd prototype-dev
bash skills/prototype-dev/scripts/init-prototype.sh examples/reading-list
python3 -m http.server 8100 --bind 127.0.0.1 --directory examples/reading-list
```

打开[预览工作台](http://127.0.0.1:8100/dev.html)，点击 **Remove from shelf**，观察侧栏的 **Shelf** 同步切换到 **Empty**。点击数字标记查看设计说明。在 **Scenarios** 中选择 **Before and after removal**，即可并排比较移除前后的书架。

工作台通过公共 CDN 加载 Tailwind CSS 和 Font Awesome。参数会出现在网址和浏览器存储中，建议使用模拟数据进行本地评审。

## 创建自己的原型

在克隆的仓库根目录执行 `bash skills/prototype-dev/scripts/init-prototype.sh prototype/books`，然后创建 `prototype/books/index.html`，引入以下文件。

```html
<link rel="stylesheet" href="./wireframe.css">
<script src="./dev-bridge.js" defer></script>
```

- 在 [dev.config.js](examples/reading-list/dev.config.js) 中声明页面、设备、参数和走查场景。
- 用 `data-wf-when` 控制元素显示，用 `data-wf-set` 绑定按钮操作。可参考[示例页面](examples/reading-list/index.html)。
- 把上面启动命令中的服务目录换成 `prototype/books`。交互流程确定后，再换上产品的视觉样式。

重新运行初始化脚本会更新 `dev.html`、`dev-bridge.js` 和 `wireframe.css`，建议把自定义样式放在单独的文件中。只有传入 `--force-config` 才会覆盖现有的 `dev.config.js`。
