# dsh-plugin-template

DeepSeek Harness (dsh) 插件开发模板。质量标准对齐 dsh 官方插件(dsh-context 等),内含三个配套 agent skill。

## 选一个形态

| 目录 | 形态 | 适合 |
|---|---|---|
| [`single-package/`](single-package/) | 单包全形态:host tool + HTTP 路由 + 浏览器面板在一个包里(tsdown + vitest,per-file 100% coverage) | 绝大多数插件;官方插件的主流形态 |
| [`monorepo/`](monorepo/) | pnpm 组合包:根 bundle + `packages/host`(Node)+ `packages/panel`(纯 client),esbuild + node:test | 多插件组合发布、大型插件按功能拆分 |

两份模板都是**可安装运行**的完整插件(不是伪代码骨架),示例功能一致:`template_greet` model tool + `/dsh-plugin-template/api/greeting` 路由 + `main` 面板 + `.volatile()` 配置 + zh/en i18n。

## 用模板起步一个新插件(主要用法)

模板**不能整仓直接开发**——GitHub Actions 只认仓库根的 `.github/workflows/`,而两套模板的 workflow 在各自子目录里。正确姿势:把选中的形态目录抽走,作为新插件的仓库根。

```sh
git clone https://github.com/Zephyruston/dsh-plugin-template.git dsh-plugin-template && cd dsh-plugin-template

mkdir -p ~/dsh-workspace/dsh-plugins/my-dsh-plugin     # 与你其他 dsh-* 插件并列
cp -r single-package/. ~/dsh-workspace/dsh-plugins/my-dsh-plugin/
cp -r .agents ~/dsh-workspace/dsh-plugins/my-dsh-plugin/.agents
cd ~/dsh-workspace/dsh-plugins/my-dsh-plugin

git init && git add -A && git commit -m "chore: bootstrap from dsh-plugin-template"
```

> `cp -r single-package/.` 末尾的 `/.` 不能省——`.github`、`.gitignore`、`.oxlintrc.json` 等隐藏文件靠它带出;`.agents/` 也要单独复制(三个 skill 随模板分发)。

接下来三步:

1. **改名**:按 [`CONTRIBUTING.md`](single-package/CONTRIBUTING.md) 末尾的改名 checklist,全局替换 `dsh-plugin-template`、`template_greet`、`GREETING_ROUTE` 等标识(monorepo 的清单在其自己的 CONTRIBUTING.md)。
2. **验证基线**:`pnpm install && pnpm run check --full` 全绿(工程链 package.json 的 dsh 声明、tsdown/esbuild、CI、闸门都不用动)。
3. **替换示例**:把 `src/host/` 的 tool + route、`src/client/` 的面板逐个换成你的功能,每步保持 `pnpm run check` 绿。

日常开发循环(详细流程见各模板 `CONTRIBUTING.md`):

```sh
pnpm run check      # 提交门槛:lint + typecheck + duplication + manifest + test 全绿
pnpm run register   # 首次一次:装进本地 dsh web profile(dsh plugin add .)
pnpm run web        # 启动 dsh web,改码后重启即可看到效果
```

### 让 skills 在 ZCode 里自动触发

三个 SKILL.md 放在新仓库的 `.agents/skills/`,仓库内的 agent 能按 AGENTS.md 指引读到;想让 ZCode 把它们当可自动触发的 skill(出现在 skill 列表),链接进个人目录:

```sh
ln -s ~/dsh-workspace/dsh-plugins/my-dsh-plugin/.agents/skills/dsh-plugin-dev ~/.zcode/skills/dsh-plugin-dev
ln -s ~/dsh-workspace/dsh-plugins/my-dsh-plugin/.agents/skills/dsh-plugin-publish ~/.zcode/skills/dsh-plugin-publish
ln -s ~/dsh-workspace/dsh-plugins/my-dsh-plugin/.agents/skills/dsh-plugin-quality ~/.zcode/skills/dsh-plugin-quality
```

> 别混淆两套 skill 体系:这三个是给"开发插件的 agent"用的;插件运行时给"模型"挂的 skill(`ctx.skills.registerProvider`,guizang 那种)是另一回事,见 dsh-plugin-dev skill。

## 维护本仓库(模板本身)

直接在本仓库内开发/验证模板:

```sh
cd single-package && pnpm install && pnpm run check --full   # monorepo 同理
```

`reference/` 存放官方仓库本地 clone(gitignored,只读对照):`cd reference/deepseek-harness && git pull && pnpm install` 更新。**dsh 出新版本时的同步协议(lockstep 清单、union floors、验证五连)见根 [AGENTS.md](AGENTS.md)**——那是本仓库维护的入口文件。

## 配套 skills(`.agents/skills/`)

| Skill | 何时用 |
|---|---|
| `dsh-plugin-dev` | 开发插件功能:形态选择、tool/route/slot/locale/config 样板、本地调试循环 |
| `dsh-plugin-publish` | 发布:版本与 `engines.dsh` union floors、tag 驱动 release、prerelease dist-tag、发布后验证 |
| `dsh-plugin-quality` | 质量闸门:`pnpm run check`、per-file 100% coverage 政策、编码铁律、测试策略 |

## 对齐了哪些官方精华

- **deepseek-harness 本体**:AGENTS.md 规范(English only、no comments、≤1000 行、registrations are effects、no `as unknown`、fail loud)、lefthook 三段式(pre-commit staged lint `typeAware:false` / pre-push typecheck)、jscpd duplication 门禁、`CLAUDE.md` symlink、本地快闸门 vs CI 穷尽门禁的分层证据哲学
- **dsh-context**:host/client/shared 三分结构、tsdown client 产物协议(ModuleLoader banner + bundle 纯度门)、oxlint type-aware 规则集、tsc 全严格(`noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`)、per-file 100% coverage、**check 盖章机制**(worktree tree-hash + TTL + 竞态保护)、i18n 四重测试(key/死 key/typo/占位符)、manifest lockstep 兼容测试、`engines.dsh` union floors、每请求鉴权 fail-closed、release 走 `dsh-plugin-checker` action 真实安装验证
- **agentero-dsh-plugin**:monorepo 组合包形态、根包只带 patch + workspace 依赖、esbuild externals 纪律 + 产物哨兵(`__ModuleLoader__` 开头 + `node --check`)、全包原子 bump、tag↔版本一致性 CI 门禁
- **dsh-guizang-design**:skill 容器样板(`ctx.skills.registerProvider` + `rank: 600` 让位用户自装)、locale `meta` 元信息
- **dsh-media-desk**:`requestRejection` 每请求鉴权、shape-guard 防御式编程、**dev-sandbox 隔离调试**(独立 `DSH_HOME` 不碰用户 profile)、prepack 发布构建门禁

## License

[MIT](single-package/LICENSE)
