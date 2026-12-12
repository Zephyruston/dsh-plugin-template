# dsh-plugin-template-monorepo

一个 DeepSeek Harness (dsh) 插件模板:pnpm monorepo 组合包(根 bundle + host 子包 + panel 子包),适合多插件组合发布或大型插件按功能拆分。

> 本目录是模板仓库的一半:用模板集合仓库根的 `node scripts/create-plugin.mjs <target> --template mono` 抽成新插件仓库,完整流程见[根仓库 README](../README.md) 的「用模板起步一个新插件」;手动复制整个目录(含隐藏文件)时,改名方式见下文「改名」。直接在本目录里开发也可以(模板维护视角)。

## 这是什么

与模板集合里的单包模板功能等价,但按 agentero 的形态拆分:

- **根包** `dsh-plugin-template-monorepo`:组合 bundle,只携带一份 `cordis.patch.yml` + `dependencies`(两个子包)。用户 `dsh plugin add` 根包,即同时装上全部子插件。
- **`packages/host`**:Node 侧插件——`template_greet` tool、`/dsh-plugin-template/api/greeting` 路由(路由级鉴权 `auth: 'required'`,0.2.x 兼容 `connection.requestRejection` 分支、fail-closed)、`.volatile()` 配置。
- **`packages/panel`**:纯 client 插件——Node 半是空壳,浏览器半是 `main` 面板 + 侧栏入口,通过 esbuild 打成 `window.__ModuleLoader__.load` 协议的 CJS bundle。
- 子包之间**不互相 import 运行时代码**,只通过 HTTP 契约协作——这是组合包形态的核心纪律。

## 安装

支持 dsh 0.2.2 线与 0.3.0 线(alpha.1 起,含 rc.1 与终版);Node.js ≥ 24.9(dsh 0.3 自身要求 ^24.22.3 || ≥26.13.1)。

```sh
pnpm install
pnpm run register     # dsh plugin --profile web add .
pnpm run web          # dsh web --no-open
```

发布后,用户二选一:

```sh
dsh plugin --profile web add dsh-plugin-template-monorepo              # npm
dsh plugin --profile web add ./dsh-plugin-template-monorepo-0.1.1.tgz  # GitHub Release 的 tgz
```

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

把模板变成你的插件:优先用模板集合仓库根目录的 `node scripts/create-plugin.mjs <target> --template mono --name <包名>`,它会复制并一次改好根包、`cordis.patch.yml`、两个子包与脚本里的全部标识。手动复制时才需要逐项替换根 `package.json`、`cordis.patch.yml`、两个子包 `package.json`、`src/*/index.ts` 的 `PLUGIN_ID`/`PANEL_ID`、`GREETING_ROUTE`、`scripts/register.sh` 与 locale 元信息中的 `dsh-plugin-template` 等标识,然后 `pnpm run check` 确认。

## License

[MIT](LICENSE)
