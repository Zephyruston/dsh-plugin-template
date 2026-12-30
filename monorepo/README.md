# dsh-plugin-template-monorepo

一个 DeepSeek Harness (dsh) 插件模板:pnpm monorepo 组合包(根 bundle + host 子包 + panel 子包),适合多插件组合发布或大型插件按功能拆分。

> 本目录是模板仓库的一半:用集合仓库根的脚手架生成新插件;生成后的仓库从 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [UPGRADING.md](UPGRADING.md) 开始。直接在本目录里开发也可以(模板维护视角)。

## 这是什么

与模板集合里的单包模板功能等价,但按 agentero 的形态拆分:

- **根包** `dsh-plugin-template-monorepo`:组合 bundle,只携带一份 `cordis.patch.yml` + `dependencies`(两个子包)。用户 `dsh plugin add` 根包,即同时装上全部子插件。
- **`packages/host`**:Node 侧插件——`template_greet` tool、`/dsh-plugin-template/api/greeting` 路由(路由级鉴权 `auth: 'required'`,未认证请求在 handler 之前被拒、fail-closed)、`.volatile()` 配置。
- **`packages/panel`**:纯 client 插件——Node 半是空壳,浏览器半是 `main` 面板 + 侧栏入口,通过 esbuild 打成 `window.__ModuleLoader__.load` 协议的 CJS bundle。
- 子包之间**不互相 import 运行时代码**,只通过 HTTP 契约协作——这是组合包形态的核心纪律。

## 安装

支持 dsh 0.3.0 线与 0.4.0 线(0.3.0 从 alpha.1 起,含 rc.1–rc.5 与终版;0.4.0 从 alpha.1 起,含 alpha.1–alpha.3、rc.1–rc.2 与终版);Node.js ≥ 24.9(dsh 0.4 自身要求 ^24.22.3 || ≥26.13.1)。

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
dsh plugin --profile web add dsh-plugin-template-monorepo              # npm
dsh plugin --profile web add ./dsh-plugin-template-monorepo-0.1.1.tgz  # GitHub Release 的 tgz
```

桌面端用户把 `--profile web` 换成 `--profile desktop`(使用 Desktop 自带的 `dsh` 命令,先完全退出 Desktop),或在 Desktop 插件页添加同名包/tgz。

## 升级 dsh 版本线

`compatibility.json` 是支持的 dsh 版本的唯一事实源:分线范围、精确钉版、peer 范围和源码标记都从它校验。新增或调整版本线按 [UPGRADING.md](UPGRADING.md) 执行,`pnpm run check` 的 manifest 闸门会拒绝开区间、钉版不符、peer 不一致或缺少源码标记的改动。升级前先跑 `pnpm run template:check -- --template <模板仓库路径>` 只读检查模板受管文件是否漂移。

## 工程链(与单包模板的差异)

| 维度 | 本模板(monorepo) | 单包模板(single-package) |
|---|---|---|
| 构建 | tsc(NodeNext)+ esbuild(client)+ 哨兵自检 | tsdown 双产物 |
| 测试 | `node --test` 原生跑 TS 源,纯逻辑 | vitest + jsdom,per-file 100% coverage |
| 版本 | `pnpm run bump` 全包原子升版,tag 校验全部 manifest | `npm version` 单包 |
| 发布 | CI 挂 tgz 资产;配置 `NPM_TOKEN` 时 `pnpm -r publish` | CI 挂 tgz 资产;配置 `NPM_TOKEN` 时 `npm publish` |

其余(oxlint type-aware、lefthook、CI、release workflow、AGENTS 规范)两模板完全一致。

## 目录结构

```
├── package.json                 # 根 bundle:dsh.bundle.patch + workspace 依赖 + 钉版 devDeps
├── cordis.patch.yml             # 每个 sub-package 一行 loader 行
├── pnpm-workspace.yaml
├── tsconfig.base.json           # NodeNext + allowImportingTsExtensions/rewrite(可被 node --test 直跑)
├── tsconfig.client.base.json    # Bundler + emitDeclarationOnly
├── scripts/
│   ├── build-all.mjs            # 逐包 tsc → esbuild → 哨兵 + node --check
│   ├── build-client.mjs         # esbuild client bundle(react external + ModuleLoader 协议)
│   ├── bump-version.mjs         # 全包原子升版
│   ├── check-release-version.mjs# tag 与全部 manifest 一致性门禁
│   └── register.sh
├── packages/host/               # Node 侧插件(src/ + tests/)
└── packages/panel/              # 纯 client 插件(src/index.ts 空壳 + src/client/)
```

## 开发

见 [CONTRIBUTING.md](CONTRIBUTING.md);agent 编码规范见 [AGENTS.md](AGENTS.md)。开发/发布/质量三个 skill 在仓库根 `.agents/skills/`。

## 改名

若本仓库是通过模板集合的脚手架生成的,改名已经完成,跳过本节。只有手动复制模板时才需要逐项替换根 `package.json`、`cordis.patch.yml`、两个子包 `package.json`、`src/*/index.ts` 的 `PLUGIN_ID`/`PANEL_ID`、`GREETING_ROUTE`、`scripts/dev-sandbox.sh` 与 locale 元信息中的 `dsh-plugin-template` 等标识,然后 `pnpm run check` 确认。

## License

[MIT](LICENSE)
