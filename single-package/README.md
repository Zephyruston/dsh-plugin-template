# dsh-plugin-template

一个 DeepSeek Harness (dsh) 插件模板:单包内含 host 工具、HTTP 路由与浏览器面板。

> 本目录是模板仓库的一半:用集合仓库根的脚手架生成新插件;生成后的仓库从 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [UPGRADING.md](UPGRADING.md) 开始。直接在本目录里开发也可以(模板维护视角)。

## 这是什么

这是一个**可直接安装运行**的模板插件——装进 dsh 后你会得到:

- **model tool** `template_greet`:模型可调用的示例工具(`ctx.tools.register` + `defineTool`,参数校验、输出渲染齐全)
- **HTTP 路由** `/dsh-plugin-template/api/greeting`:路由级鉴权(`WebRoute.auth: 'required'`,未认证请求在 handler 之前被拒,fail-closed)的 JSON 接口
- **浏览器面板**:挂载在 `main` slot 的 React 面板,fetch 上面的路由;侧栏入口挂 `sidebar.panellist`
- **配置 schema**:`greeting` / `uppercase` 常规字段 + `suffix` `.volatile()` 字段(设置页保存即生效,不重挂插件)
- **i18n**:zh/en 双语词典 + key 集一致性测试
- **完整工程链**:tsdown 双产物、oxlint(type-aware)、tsc strict、vitest per-file 100% coverage、lefthook、tag 驱动 npm 发布

把示例改名替换成你的功能,就是一个生产级插件的起点。

## 安装

支持 dsh 0.3.0 线与 0.4.0 线(0.3.0 从 alpha.1 起,含 rc.1–rc.5 与终版;0.4.0 从 alpha.1 起,含 alpha.1–alpha.3、rc.1–rc.2 与终版);Node.js ≥ 24.9(dsh 0.4 自身要求 ^24.22.3 || ≥26.13.1)。

本地开发安装(web):

```sh
pnpm install
pnpm run register web     # dsh plugin --profile web add .
pnpm run web              # dsh web --no-open
pnpm run unregister web   # 卸载本地注册并清理依赖、bundle 选择、锁文件与配置覆盖
```

桌面端(同一份产物,无需单独构建;先打开过一次 DeepSeek Harness Desktop 并完全退出):

```sh
pnpm build
pnpm run register desktop   # 用 Desktop 自带的 dsh 命令装进 desktop profile
# 然后重新打开 DeepSeek Harness Desktop
```

`register desktop` 要求 `dsh` 是 Desktop 安装的命令(菜单 **Manage dsh Command…**;Linux AppImage 即首次提示的 **将 dsh 命令添加到终端**,默认落到 `~/.local/bin/dsh`,脚本会优先使用它,也可用 `DSH_DESKTOP_BIN` 指定);npm 安装的 `dsh` 会拒绝操作 `desktop` profile。不用 CLI 时,可在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径或打包后的 tgz(先 `pnpm build`)。卸载用 `pnpm run unregister desktop`(Desktop 完全退出后)。

发布后,用户二选一:

```sh
dsh plugin --profile web add dsh-plugin-template                 # npm
dsh plugin --profile web add ./dsh-plugin-template-0.1.1.tgz     # GitHub Release 的 tgz
```

桌面端用户把 `--profile web` 换成 `--profile desktop`(使用 Desktop 自带的 `dsh` 命令,先完全退出 Desktop),或在 Desktop 插件页添加同名包/tgz。

## 升级 dsh 版本线

`compatibility.json` 是支持的 dsh 版本的唯一事实源:分线范围、精确钉版、peer 范围和源码标记都从它校验。新增或调整版本线按 [UPGRADING.md](UPGRADING.md) 执行,`pnpm run check` 的 compat 闸门会拒绝开区间、钉版不符、peer 不一致或缺少源码标记的改动。升级前先跑 `pnpm run template:check -- --template <模板仓库路径>` 只读检查模板受管文件是否漂移。

## 使用

装好后:

1. 侧栏出现「Greeting / 问候」入口,点开是示例面板,输入称呼按「问候」会请求 host 路由
2. 对话里对模型说「用 template_greet 跟 Ada 打个招呼」可以触发示例 tool
3. 插件管理页的「配置」里改 `suffix`(volatile 字段)保存后立即生效

## 目录结构

```
├── package.json            # dsh.bundle.patch / dsh.client 声明、exports、files 白名单、钉版依赖
├── cordis.patch.yml        # bundle patch 层(宿主 loader 行)
├── tsdown.config.ts        # host ESM + client CJS(ModuleLoader 协议 + bundle 纯度门)
├── vitest.config.ts        # host/client 双 project + per-file 100% coverage 阈值
├── .oxlintrc.json          # 官方同款 type-aware lint 规则集
├── lefthook.yml            # pre-commit staged lint / pre-push typecheck
├── src/host/               # Node 侧:name/inject/Config/apply + tool + route
├── src/client/             # 浏览器半:i18n + 面板 + slots 注册
├── src/shared/             # 双端共享纯函数
├── tests/                  # host(真 cordis Context)/ client(jsdom kit)/ shared
├── scripts/                # check 闸门 / register / watch / web / publish
└── .github/workflows/      # CI(pr-checks)与 Release(tag → GitHub Release tgz + 可选 npm publish)
```

## 开发

见 [CONTRIBUTING.md](CONTRIBUTING.md);agent 编码规范见 [AGENTS.md](AGENTS.md)。开发/发布/质量三个 skill 在仓库根 `.agents/skills/`。

## 改名

把模板变成你的插件:按 [CONTRIBUTING.md](CONTRIBUTING.md) 末尾的改名 checklist 全局替换 `dsh-plugin-template` 等标识。

## License

[MIT](LICENSE)
