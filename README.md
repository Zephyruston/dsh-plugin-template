# dsh-plugin-template

DeepSeek Harness (dsh) 插件开发模板。质量标准对齐 dsh 官方插件(dsh-context 等),内含三个配套 agent skill。

## 选一个形态

| 目录 | 形态 | 适合 |
|---|---|---|
| [`single-package/`](single-package/) | 单包全形态:host tool + HTTP 路由 + 浏览器面板在一个包里(tsdown + vitest,per-file 100% coverage) | 绝大多数插件;官方插件的主流形态 |
| [`monorepo/`](monorepo/) | pnpm 组合包:根 bundle + `packages/host`(Node)+ `packages/panel`(纯 client),esbuild + node:test | 多插件组合发布、大型插件按功能拆分 |

两份模板都是**可安装运行**的完整插件(不是伪代码骨架),示例功能一致:`template_greet` model tool + `/dsh-plugin-template/api/greeting` 路由 + `main` 面板 + `.volatile()` 配置 + zh/en i18n。

## 快速开始

```sh
cd single-package        # 或 monorepo
pnpm install
pnpm run check           # lint + typecheck + coverage 全绿(这是提交门槛)
pnpm run register        # 装进本地 dsh web profile
pnpm run web             # 启动 dsh web,打开打印的 URL
```

改码循环、免构建冒烟、改名 checklist 见各模板的 `CONTRIBUTING.md`;agent 编码规范见各模板 `AGENTS.md`(官方同款英文规范,`CLAUDE.md` 是它的 symlink)。

## 配套 skills(`.agents/skills/`)

| Skill | 何时用 |
|---|---|
| `dsh-plugin-dev` | 开发插件功能:形态选择、tool/route/slot/locale/config 样板、本地调试循环 |
| `dsh-plugin-publish` | 发布:版本与 `engines.dsh` union floors、tag 驱动 release、prerelease dist-tag、发布后验证 |
| `dsh-plugin-quality` | 质量闸门:`pnpm run check`、per-file 100% coverage 政策、编码铁律、测试策略 |

把模板复制成新插件仓库时,连同 `.agents/skills/` 一起带走。

## 对齐了哪些官方精华

- **deepseek-harness 本体**:AGENTS.md 规范(English only、no comments、≤1000 行、registrations are effects、no `as unknown`、fail loud)、lefthook 三段式(pre-commit staged lint `typeAware:false` / pre-push typecheck)、jscpd duplication 门禁、`CLAUDE.md` symlink、本地快闸门 vs CI 穷尽门禁的分层证据哲学
- **dsh-context**:host/client/shared 三分结构、tsdown client 产物协议(ModuleLoader banner + bundle 纯度门)、oxlint type-aware 规则集、tsc 全严格(`noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`)、per-file 100% coverage、**check 盖章机制**(worktree tree-hash + TTL + 竞态保护)、i18n 四重测试(key/死 key/typo/占位符)、manifest lockstep 兼容测试、`engines.dsh` union floors、每请求鉴权 fail-closed、release 走 `dsh-plugin-checker` action 真实安装验证
- **agentero-dsh-plugin**:monorepo 组合包形态、根包只带 patch + workspace 依赖、esbuild externals 纪律 + 产物哨兵(`__ModuleLoader__` 开头 + `node --check`)、全包原子 bump、tag↔版本一致性 CI 门禁
- **dsh-guizang-design**:skill 容器样板(`ctx.skills.registerProvider` + `rank: 600` 让位用户自装)、locale `meta` 元信息
- **dsh-media-desk**:`requestRejection` 每请求鉴权、shape-guard 防御式编程、**dev-sandbox 隔离调试**(独立 `DSH_HOME` 不碰用户 profile)、prepack 发布构建门禁

`reference/` 目录(已 gitignore)存放上述参考仓库原文,供本地对照。

## License

[MIT](single-package/LICENSE)
