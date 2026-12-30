# dsh-plugin-template

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) 插件开发模板集合:两套完整可运行的插件模板、一个脚手架脚本,以及三个随模板分发的 agent skill。

## 模板一览

| 目录 | 形态 | 适合 | 构建 / 测试 |
| --- | --- | --- | --- |
| [`single-package/`](single-package/) | 单包:host tool + HTTP 路由 + 浏览器面板同包 | 绝大多数插件;官方插件的主流形态 | tsdown + vitest(per-file 100% coverage) |
| [`monorepo/`](monorepo/) | pnpm 组合包:根 bundle + `packages/host` + `packages/panel` | 多插件组合发布、大型插件按功能拆分 | tsc + esbuild + `node --test` |

两套模板功能等价,都以同一个可安装运行的示例插件为基线,同时支持 `dsh web` 与 DeepSeek Harness Desktop。支持的 dsh 版本线为 **0.3.0** 与 **0.4.0**,`compatibility.json` 是版本范围、精确钉版与兼容探针的唯一事实源。

## 快速开始

前置条件:

- Node.js ≥ 24.9
- pnpm(`packageManager` 为 `pnpm@12.31.0`;可用 `corepack enable && corepack prepare pnpm@12.31.0 --activate`)
- dsh CLI:`npm i -g @deepseek-ai/dsh`(本地调试与注册需要)

克隆本仓库并生成一个新插件:

```sh
git clone https://github.com/Zephyruston/dsh-plugin-template.git
cd dsh-plugin-template

node scripts/create-plugin.mjs <目标目录> \
  --template <single|mono> \
  --name <包名> \
  --repo <owner/name>
```

- `--template single` 复制 `single-package/`;`--template mono` 复制 `monorepo/`(子包派生 `<包名>-host` / `<包名>-panel`)
- `--name` 默认取目标目录名;tool 名默认由包名派生(如 `<包名>_greet`,可用 `--tool` 覆盖)
- 脚本同时复制 `.agents/skills/` 的三个 skill,改写包名、tool 名、路由、CSS 前缀、作者与仓库字段,写入 `.dsh-template.json` 来源记录,再执行 `git init`、`pnpm install` 与 `pnpm run build`
- `--author` 默认取 `git config user.name`;省略 `--repo` 会移除 `repository` / `homepage` / `bugs`;`--no-install` 跳过安装与构建
- 完整参数:`node scripts/create-plugin.mjs --help`

生成后在插件仓库里执行:

```sh
git add -A && git commit -m "chore: bootstrap from the plugin template"
pnpm run check --full
pnpm run sandbox          # 隔离 DSH_HOME 启动 dsh web;或 pnpm run register web
```

也可以直接在克隆好的本仓库里打开 agent(它会读取根 [`AGENTS.md`](AGENTS.md)),让它按同一流程生成插件。

> [!NOTE]
> 模板仓库本身不是插件包:GitHub Actions 只读取仓库根的 `.github/workflows/`,而两套模板的 workflow 位于各自目录内。新插件请用脚手架复制到独立仓库后开发;只有维护模板本身时才直接在各模板目录里改。

## 模板里有什么

示例插件包含:

- **model tool** `template_greet`:`ctx.tools.register` + `defineTool`,带参数校验与输出渲染
- **HTTP 路由** `/dsh-plugin-template/api/greeting`:路由级鉴权 `WebRoute.auth: 'required'`,未认证请求在 handler 之前被拒
- **浏览器面板**:挂在 `main` slot 的 React 面板 + `sidebar.panellist` 侧栏入口,zh/en 双语 i18n
- **配置 schema**:`greeting` / `uppercase` 字段 + `.volatile()` 的 `suffix` 字段(保存后立即生效)
- **兼容契约**:`compatibility.json` 闭合分线 + 精确钉版 + peer + 兼容探针;`pnpm run check` 校验,新增版本线按各模板 [`UPGRADING.md`](single-package/UPGRADING.md) 执行
- **质量闸门**:`pnpm run check` 并发跑 lint(oxlint type-aware)、typecheck、duplication(jscpd)与测试(single 含 per-file 100% coverage 与 compat 闸门;mono 另含 manifest 闸门);lefthook 负责 pre-commit staged lint 与 pre-push typecheck
- **发布流水线**:推送 `v*` tag 触发 `release.yml`,校验版本后构建并把 tgz 挂到 GitHub Release;配置 `NPM_TOKEN` 才继续发布 npm(预发布版本发 `next`)

替换示例功能、文案与测试就是你的插件;逐项改名清单见各模板的 `CONTRIBUTING.md`。

## 日常开发

两套模板共用的命令(在模板目录或生成仓库内执行):

| 命令 | 作用 |
| --- | --- |
| `pnpm run check` / `pnpm run check --full` | 提交前质量闸门;绿跑写 `.tmp/check.stamp`(60 分钟 TTL),`--full` 强制重跑 |
| `pnpm build` | 构建 host + client 产物并跑产物哨兵(ModuleLoader banner + `node --check`) |
| `pnpm run sandbox` | 装入隔离 `DSH_HOME`(`.tmp/dsh-home`)并启动 `dsh web`,不触碰 `~/.dsh` |
| `pnpm run register web` | 装进本地 `web` profile(`dsh plugin --profile web add .`) |
| `pnpm run register desktop` | 装进 DeepSeek Harness Desktop 管理的 `desktop` profile |
| `pnpm run unregister web` / `pnpm run unregister desktop` | 卸载本地注册并清理残留(依赖、bundle 选择、锁文件、配置覆盖);可重复执行 |
| `pnpm run template:check -- --template <模板仓库路径>` | 只读检查生成仓库相对模板的漂移 |
| `pnpm test` / `pnpm run lint` / `pnpm run typecheck` / `pnpm run duplication` | 单项检查 |

模板差异:

- `single-package`:`pnpm run web` 启动 `dsh web --no-open`,`pnpm run watch` 监听重建,`pnpm run publint` 检查 npm 发布视图
- `monorepo`:`pnpm run manifest` 校验发布 lockstep,`pnpm run bump <version>` 原子升级根包与全部子包,`pnpm -r exec publint` 检查各包发布视图

两套模板产出的是同一份 `platform: "web"` client 包,`dsh web` 与 Desktop(Electron 壳)通用,无需单独构建。Desktop 安装前需先打开过一次并完全退出,且 `dsh` 命令必须来自 Desktop 自带的安装(菜单 **Manage dsh Command…**;npm 安装的 `dsh` 会拒绝 `desktop` profile);Desktop 没有隔离 sandbox。详见各模板 `CONTRIBUTING.md`。

## 发布

`single-package`:

```sh
pnpm run check
npm version patch        # 或 minor / prerelease --preid=rc
git push --follow-tags
```

`monorepo`:

```sh
pnpm run check
pnpm run bump 0.1.1      # 根包与全部子包原子升版
git commit -am "chore(release): v0.1.1"
git tag v0.1.1
git push --follow-tags
```

`v*` tag 触发 `.github/workflows/release.yml`:校验 tag 与包版本一致,构建并把 tgz 挂到 GitHub Release;配置了 `NPM_TOKEN` secret 才继续发布 npm(带 `-` 的版本发 `next` dist-tag)。多渠道发布细节见 `dsh-plugin-publish` skill。

## 配套 skills

`.agents/skills/` 随模板分发给新插件仓库:

| Skill | 用途 |
| --- | --- |
| `dsh-plugin-dev` | 插件类型与双端架构决策,tool / route / slot / locale / config 样板,本地调试循环 |
| `dsh-plugin-publish` | 选择分发渠道(npm / GitHub Release tgz / GitHub 源码),打包、挂资产与发布后验收 |
| `dsh-plugin-quality` | 质量闸门、盖章机制、测试策略与编码铁律 |
| `modern-web-guidance`(外部) | 面板 UI 的现代 web 平台指南;不随模板分发(gitignored),需要时在插件仓库里执行 `npx skills add GoogleChrome/modern-web-guidance -s modern-web-guidance -y`,更新用 `npx skills update` |

## 仓库结构

```text
.
├── single-package/     # 单包模板(完整可运行插件)
├── monorepo/           # 组合包模板(根 bundle + packages/host + packages/panel)
├── scripts/            # create-plugin / check-template-parity / fleet-doctor
├── .agents/skills/     # 随模板分发的三个 skill
├── AGENTS.md           # 模板维护入口(dsh 版本同步协议)
└── LICENSE             # MIT
```

每个模板目录内含各自的 `README.md`、`CONTRIBUTING.md`、`UPGRADING.md` 与 `AGENTS.md`。

## 维护模板

```sh
cd single-package && pnpm install && pnpm run check --full   # monorepo 同理
node scripts/check-template-parity.mjs                       # 两模板公共工程件、compatibility.json、UPGRADING.md 是否同构
node scripts/fleet-doctor.mjs <插件目录> [--strict]          # 只读体检生成仓库的来源、兼容声明、skill 与产物闸门
```

dsh 发布新版本线时的同步协议(lockstep 清单、闭合分线、验证流程)见 [`AGENTS.md`](AGENTS.md)。`reference/` 存放官方仓库的本地 clone(gitignored,只读对照,不提交)。

## License

[MIT](LICENSE)
