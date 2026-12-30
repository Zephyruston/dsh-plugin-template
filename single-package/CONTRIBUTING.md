# Contributing

感谢参与!本文件描述如何在本地开发、调试和验证这个 dsh 插件。

## 环境要求

- Node.js ≥ 24.9(与宿主 dsh 的 engines 一致)
- pnpm(corepack 激活):
  ```sh
  corepack enable
  corepack prepare pnpm@12.31.0 --activate
  ```
- dsh CLI(`npm i -g @deepseek-ai/dsh` 或随用 `npx`),一个能启动的 `dsh web`
- 可选:DeepSeek Harness Desktop(验证桌面端时需要;并用菜单 **Manage dsh Command…** 安装它的 `dsh` 命令)

## 插件在仓库里的形态

一个 npm 包,双端结构:

| 位置 | 角色 |
|---|---|
| `src/host/` | Node 侧 Cordis 插件:`template_greet` tool + `/dsh-plugin-template/api/greeting` 路由 + Config schema |
| `src/client/` | 浏览器半:locale 词典 + `main` 面板 + 侧栏入口,构建为 `lib/client.js`(`window.__ModuleLoader__.load` 协议) |
| `src/shared/` | 双端共享的纯函数与常量 |
| `cordis.patch.yml` | bundle patch 层,安装时把包的 main 入口插进宿主 loader 清单 |
| `locale/*.json` | 插件展示元信息(插件市场按语言读 `meta.title` / `meta.description`) |

## 日常改码三板斧

1. 改 `src/` 代码
2. `pnpm build`(tsdown:host ESM + client CJS,随后 `check-artifacts.mjs` 哨兵:`__ModuleLoader__` 前缀 + `node --check`)
3. 重启 `pnpm run web`(`dsh web --no-open`)

只改已有 patch 行的 `config` 时 cordis 会热替换该插件;`.volatile()` 字段保存后立即生效;改了代码必须重启进程。

想免手动重建:`pnpm run watch`(tsdown `--watch`,改动即重出产物),配合已在运行的 `dsh web` 的 client HMR。

## 装进本地 profile(首次一次)

```sh
pnpm run register web  # 即: dsh plugin --profile web remove ... ; dsh plugin --profile web add .
pnpm run web           # 打开终端打印的带 token URL
```

卸载:`pnpm run unregister web`。它通过 `dsh plugin --profile web remove` 移除依赖与 bundle 选择,并继续清理 node_modules/lockfile 残留、profile 与 home `cordis.patch.yml` 里该插件的配置覆盖、版本豁免和 `allowBuilds` 条目;可重复执行,清理不完整时以非零退出。

## 桌面端(DeepSeek Harness Desktop)

插件本体两端通用:Desktop 是 Electron 壳,加载的是同一套 Web 应用与 client 插件,清单里仍声明 `dsh.client.platform: "web"`,不需要单独的 desktop 构建。

前置:

- 已安装并至少打开过一次 DeepSeek Harness Desktop(初始化 `$DSH_HOME/profiles/desktop`)
- 完全退出 Desktop(⌘Q / Exit),安装期间不要运行
- `dsh` 命令来自 Desktop 菜单 **Manage dsh Command… → Install**(Linux AppImage 首次打开会提示 **将 dsh 命令添加到终端**,装到 `~/.local/bin/dsh`;若 PATH 中还有 npm 安装的 `dsh`,脚本会优先选 `~/.local/bin/dsh`,也可用 `DSH_DESKTOP_BIN` 指定);npm 安装的 `dsh` 会拒绝 `--profile desktop`

```sh
pnpm build
pnpm run register desktop     # dsh plugin --profile desktop remove ... ; add .
# 重新打开 DeepSeek Harness Desktop
```

卸载:`pnpm run unregister desktop`(Desktop 完全退出后;清理内容同 `unregister web`),或在 Desktop 的插件页移除。

不用 CLI 也可以:在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径(先 `pnpm build`)或打包后的 tgz 绝对路径。改了代码需要重新 `pnpm build`,再重新打开 Desktop(或重启 App 与 Host)加载新产物。desktop profile 由 Desktop 独占管理,没有隔离 sandbox;`pnpm run sandbox`、`pnpm run register web`、`pnpm run web` 与下方的 `dev.patch.yml` 都只用于 web。

## 免构建冒烟(dev.patch.yml)

写一份**不提交**的 `dev.patch.yml`(已在 `.gitignore`),用绝对路径直接加载 TS 源码:

```yaml
- insert:
    - id: dsh-plugin-template
      name: /绝对路径/到/仓库根/src/host/index.ts
```

```sh
cd /path/to/deepseek-harness
pnpm dsh web --patch /绝对路径/到/仓库根/dev.patch.yml --no-open
```

本机私有配置写 `~/.dsh/profiles/web/cordis.patch.yml`,不进 git。

## 测试

```sh
pnpm test            # vitest(host / client / compat)+ per-file 100% coverage,失败时打印未覆盖点的 path:line:col
pnpm run lint        # oxlint(type-aware)
pnpm run typecheck   # tsc strict(tests 项目连带检查 src)
pnpm run duplication # jscpd 克隆检测
pnpm run publint     # npm 发布视图闭包检查(需先 build)
pnpm run check       # lint + typecheck + duplication + test 并发,提交前必须全绿
pnpm run template:check -- --template <模板仓库路径>  # 只读报告模板受管文件漂移
```

`check` 绿跑会把 worktree tree-hash 盖进 `.tmp/check.stamp`(60 分钟 TTL):内容未变时跳过,`--full` 强制重跑。`tests/compat/manifest.spec.ts` 是发布 lockstep 门禁:`@deepseek-ai/*` 精确钉版、`engines.dsh` 严格等于 `compatibility.json` 的闭合分线 union、peer/pin 一致、probes 准入/拒绝、每条支持线的源码标记、`files` 白名单覆盖全部 exports 目标。新增 dsh 版本线按 [UPGRADING.md](UPGRADING.md) 执行。

测试策略:

- specs 直接 import `src/`,不 import `lib/`,无需先 build
- host:起真 cordis `Context` + `ctx.provide` fake service,把插件当真插件启动,断言注册与 `fiber.dispose()` 清理
- client:jsdom + 自建 mount/click/typeText kit(`tests/client/harness.ts`),i18n 做四重断言(key 一致 / 无死 key / 无 typo / 占位符一致)

本地调试默认走 sandbox:`bash scripts/dev-sandbox.sh`(或 `pnpm run sandbox`)在隔离 `DSH_HOME`(`.tmp/dsh-home`)里装插件并启动,永不触碰 `~/.dsh`;仅当要把插件装进日常使用的 dsh web 验收时,才用 `pnpm run register web` + `pnpm run web`。桌面端用 `pnpm run register desktop` 或 Desktop 插件页,直接写入真实的 `desktop` profile(先退出 Desktop),没有隔离沙盒。

## 提交规范

- Conventional Commits(`feat:` / `fix:` / `chore:`),一次提交只做一件事,不带 emoji
- 提交前 `pnpm run check` 全绿;lefthook 在 pre-commit 重跑 staged lint(`.oxlintrc.staged.json`,免 type-aware 保速度)+ whitespace,pre-push 跑 typecheck;穷尽检查归 CI
- 多个不相关改动分开提交,可用 `git commit --only -m "msg" -- <path>...`

## 发布

```sh
pnpm run check
npm version patch              # 或 minor / prerelease --preid=rc
git push --follow-tags         # tag 触发 release.yml
```

CI 校验 tag 与 package.json 一致后构建,并把 `pnpm pack` 出的 tgz 挂到 GitHub Release;配置了 `NPM_TOKEN` 才继续发 npm(带 `-` 的版本发 `next` dist-tag)。不发 npm 就不配该 secret,Release 资产照常产出。也可以本地 `pnpm pack --pack-destination dist` + `gh release create vX.Y.Z dist/*.tgz`。详见 `.github/workflows/release.yml` 与 dsh-plugin-publish skill。

tgz 是单包自包含的;monorepo 那个 `bundleDependencies` 闸门不适用(本模板没有 workspace 依赖)。

## 改名 checklist(把模板变成你的插件)

若本仓库是通过模板集合的脚手架生成的,改名已经完成,跳过本节;只有手动复制模板时才需要按下表逐项替换,替换后跑一遍 `pnpm run check` 确认。

| 旧值 | 出现位置 |
|---|---|
| `dsh-plugin-template` | package.json `name`、`cordis.patch.yml`、`src/shared/greeting.ts` 的 `PLUGIN_ID`、`scripts/dev-sandbox.sh`、`scripts/publish.sh`、CI、locale 元信息 |
| `template_greet` | tool 名(`src/host/index.ts`) |
| `/dsh-plugin-template/api/greeting` | `GREETING_ROUTE`(host 与 client 两侧) |
| `styles.ts` 里的 `dsh-plugin-template-panel` / `STYLE_ID` | CSS 类前缀与 style 注入 id |
| `Zephyruston` | LICENSE、package.json `author`/`repository` |
