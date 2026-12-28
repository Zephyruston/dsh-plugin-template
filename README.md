# dsh-plugin-template

DeepSeek Harness (dsh) 插件开发模板。质量标准对齐 dsh 官方插件(dsh-context 等),内含三个配套 agent skill。

## 选一个形态

| 目录 | 形态 | 适合 |
|---|---|---|
| [`single-package/`](single-package/) | 单包全形态:host tool + HTTP 路由 + 浏览器面板在一个包里(tsdown + vitest,per-file 100% coverage) | 绝大多数插件;官方插件的主流形态 |
| [`monorepo/`](monorepo/) | pnpm 组合包:根 bundle + `packages/host`(Node)+ `packages/panel`(纯 client),esbuild + node:test | 多插件组合发布、大型插件按功能拆分 |

两份模板都是**可安装运行**的完整插件(不是伪代码骨架),示例功能一致:`template_greet` model tool + `/dsh-plugin-template/api/greeting` 路由 + `main` 面板 + `.volatile()` 配置 + zh/en i18n。

## 用模板起步一个新插件(主要用法)

模板**不能整仓直接开发**——GitHub Actions 只认仓库根的 `.github/workflows/`,而两套模板的 workflow 在各自子目录里。两种用法等价,任选一种。

### 懒人版:打开 agent 说一句话

```sh
git clone https://github.com/Zephyruston/dsh-plugin-template.git && cd dsh-plugin-template
```

在仓库里打开 agent(它会读根 `AGENTS.md`),说:

> 用这个模板创建一个名为 dsh-xxx 的插件,放到 ~/dsh-workspace/dsh-plugins/dsh-xxx。

agent 会确认单包还是组合包(你没偏好就按单包),然后跑脚手架、装依赖、构建、跑 `check --full`。你只需要给名字和落点。

### 手动版:自己跑一条命令

```sh
node scripts/create-plugin.mjs ~/dsh-workspace/dsh-plugins/my-plugin \
  --template single \
  --name my-dsh-plugin \
  --repo you/my-dsh-plugin

cd ~/dsh-workspace/dsh-plugins/my-plugin
pnpm run check --full
pnpm run register web     # 或 pnpm run sandbox
```

`--template mono` 换成组合包形态。脚本会复制模板与 `.agents/` 里的三个 skill,改写包名(mono 同时派生 `<name>-host` / `<name>-panel`)、tool 名、路由、CSS 前缀、作者与仓库字段,写入 `.dsh-template.json` 来源记录(模板 commit/tag、改名表、skill 哈希),然后 `git init` + 装依赖 + 构建。`--repo` 省略时移除 `repository`/`homepage`/`bugs`;`--tool` 默认 `<name>_greet`;`--author` 默认取 `git config user.name`;`--no-install` 跳过安装与构建。生成仓库的 `UPGRADING.md` 是新增 dsh 版本线的入口。

面板 UI 开发另需按「配套 skills」里的命令,把外部指南项目级装进新仓库(gitignored,不随模板复制)。

之后只剩内容替换:

1. **替换示例**:`src/host/` 的 tool + route、`src/client/` 的面板、对应测试,以及 README / `locale/*.json` 里仍是 greeting 与模板的文案。
2. 每步保持 `pnpm run check` 绿。

> 手动方式(脚本不可用时):`cp -r single-package/. <target>/` 加 `cp -r .agents <target>/.agents`(末尾 `/.` 不能省,靠它带出 `.github`、`.gitignore` 等隐藏文件),再按 `CONTRIBUTING.md` 的改名 checklist 逐项替换。

日常开发循环(详细流程见各模板 `CONTRIBUTING.md`):

```sh
pnpm run check      # 提交门槛:lint + typecheck + duplication + manifest + test 全绿
pnpm run register web    # 首次一次:装进本地 dsh web profile(dsh plugin add .)
pnpm run web             # 启动 dsh web,改码后重启即可看到效果
pnpm run register desktop  # 桌面端:装进 DeepSeek Harness Desktop 的 desktop profile(先完全退出 Desktop)
```

## 运行端(web / desktop)

两套模板产出的插件同时适用于 `dsh web` 与 DeepSeek Harness Desktop:Desktop 是 Electron 壳,内部运行同一套 Web 应用与 client 插件(`dsh.client.platform: "web"`),同一份构建产物两端通用,不需要单独的 desktop 构建。

- `pnpm run register web` / `sandbox` / `web` 只面向 web profile。
- `pnpm run register desktop` 面向 Desktop 独占管理的 `$DSH_HOME/profiles/desktop`:要求已打开过一次 Desktop 并完全退出,且 `dsh` 是 Desktop 安装的命令(菜单 **Manage dsh Command…**;Linux AppImage 首次提示的 **将 dsh 命令添加到终端**,默认装到 `~/.local/bin/dsh`,脚本优先用它并支持 `DSH_DESKTOP_BIN` 覆盖);npm 版 `dsh` 会直接拒绝操作 `desktop` profile。
- 不用 CLI 也可在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径(先 `pnpm build`)或 tgz 安装。
- 桌面端 profile 由 Desktop 独占管理,模板不提供隔离 sandbox;改了代码需重新 `pnpm build` 并重新打开 Desktop。

## 维护本仓库(模板本身)

直接在本仓库内开发/验证模板:

```sh
cd single-package && pnpm install && pnpm run check --full   # monorepo 同理
```

`node scripts/create-plugin.mjs --help` 是脚手架入口。改动它之后,用 `--template single` 与 `--template mono` 各生成一个临时仓库,跑 `pnpm run check --full` 确认基线仍绿。日常维护另有两个只读脚本:

```sh
node scripts/check-template-parity.mjs          # 两模板公共工程件/compatibility/UPGRADING 是否同构
node scripts/fleet-doctor.mjs <插件目录>         # 批量体检生成仓库的来源、兼容声明、skill 与产物闸门
```

`single-package/compatibility.json` 与 `monorepo/compatibility.json`、两份 `UPGRADING.md`、两份 `scripts/template-check.mjs` 必须逐字节一致;parity 脚本会拦住漂移。生成仓库里用 `pnpm run template:check -- --template <模板仓库路径>` 只读检查模板漂移;它报告 `UPGRADING.md`/skills/新增版本线/本地钉版与源码标记差异,不写文件。

`reference/` 存放官方仓库本地 clone(gitignored,只读对照):`cd reference/deepseek-harness && git pull && pnpm install` 更新。**dsh 出新版本时的同步协议(lockstep 清单、`compatibility.json` 闭合分线、验证五连)见根 [AGENTS.md](AGENTS.md)**——那是本仓库维护的入口文件。

## 配套 skills(`.agents/skills/`)

| Skill | 何时用 |
|---|---|
| `dsh-plugin-dev` | 开发插件功能:形态选择、tool/route/slot/locale/config 样板、本地调试循环 |
| `dsh-plugin-publish` | 发布:先选渠道(npm / GitHub Release tgz / GitHub 源码),再打包、挂资产、声明 `engines.dsh` 兼容并做发布后验收 |
| `dsh-plugin-quality` | 质量闸门:`pnpm run check`、per-file 100% coverage 政策、编码铁律、测试策略 |
| [`modern-web-guidance`](https://github.com/GoogleChrome/modern-web-guidance)(外部) | 面板 UI 实现层的现代 web 平台指南,Chrome/Edge/Firefox/MDN 团队维护、eval 校准;**不随模板分发**(gitignored),项目级自装:`npx skills add GoogleChrome/modern-web-guidance -s modern-web-guidance -y` |

> 前三个由本仓库维护、随模板分发;`modern-web-guidance` 是外部引用(gitignored):更新走 `npx skills update`,语料 CC-BY 4.0,遥测可 `DISABLE_TELEMETRY=1` 关闭。`dsh-plugin-dev` 会在面板 UI 工作时路由到它。

## 对齐了哪些官方精华

- **deepseek-harness 本体**:AGENTS.md 规范(English only、no comments、≤1000 行、registrations are effects、no `as unknown`、fail loud)、lefthook 三段式(pre-commit staged lint `typeAware:false` / pre-push typecheck)、jscpd duplication 门禁、`CLAUDE.md` symlink、本地快闸门 vs CI 穷尽门禁的分层证据哲学
- **dsh-context**:host/client/shared 三分结构、tsdown client 产物协议(ModuleLoader banner + bundle 纯度门)、oxlint type-aware 规则集、tsc 全严格(`noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`)、per-file 100% coverage、**check 盖章机制**(worktree tree-hash + TTL + 竞态保护)、i18n 四重测试(key/死 key/typo/占位符)、manifest/compatibility lockstep 兼容测试、`compatibility.json` 闭合分线、路由级鉴权 fail-closed(`WebRoute.auth: 'required'`)、release 走 `dsh-plugin-checker` action 真实安装验证
- **agentero-dsh-plugin**:monorepo 组合包形态、根包只带 patch + workspace 依赖、esbuild externals 纪律 + 产物哨兵(`__ModuleLoader__` 开头 + `node --check`)、全包原子 bump、tag↔版本一致性 CI 门禁
- **dsh-guizang-design**:skill 容器样板(`ctx.skills.registerProvider` + `rank: 600` 让位用户自装)、locale `meta` 元信息
- **dsh-media-desk**:路由级鉴权(`WebRoute.auth`)、shape-guard 防御式编程、**dev-sandbox 隔离调试**(独立 `DSH_HOME` 不碰用户 profile)、prepack 发布构建门禁

## License

[MIT](single-package/LICENSE)
