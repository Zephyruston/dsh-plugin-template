# Contributing

感谢参与!本文件描述如何在本地开发、调试和验证这个 dsh 插件。

## 环境要求

- Node.js ≥ 24.9(与宿主 dsh 的 engines 一致;同时让 `node --test` 能原生跑 TS)
- pnpm(corepack 激活):
  ```sh
  corepack enable
  corepack prepare pnpm@12.31.0 --activate
  ```
- dsh CLI(`npm i -g @deepseek-ai/dsh` 或随用 `npx`),一个能启动的 `dsh web`
- 可选:DeepSeek Harness Desktop(验证桌面端时需要;并用菜单 **Manage dsh Command…** 安装它的 `dsh` 命令)

## 仓库形态

根包是组合 bundle,本身只有一份 `cordis.patch.yml`:

| 包 | 角色 |
|---|---|
| `dsh-plugin-template-monorepo`(根) | bundle,声明往 profile 插入哪些 loader 行 |
| `packages/host` | Node 侧插件:`template_greet` tool + `/dsh-plugin-template/api/greeting` 路由 |
| `packages/panel` | 纯 client 插件:Node 半是空壳,浏览器半是 `main` 面板 |

子包之间不互相 import 运行时代码,只通过 HTTP 契约(host 路由 ↔ panel fetch)与 cordis service 协作。

## 日常改码三板斧

1. 改 `packages/<name>/src/`
2. `pnpm build`(逐包 tsc → esbuild → 哨兵检查 + `node --check`)
3. 重启 `pnpm run web`(`dsh web --no-open`)

只改已有 patch 行的 `config` 时 cordis 会热替换该插件;`.volatile()` 字段保存后立即生效;改了代码必须重启进程。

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
    - id: template-host
      name: /绝对路径/到/仓库根/packages/host/src/index.ts
```

```sh
cd /path/to/deepseek-harness
pnpm dsh web --patch /绝对路径/到/仓库根/dev.patch.yml --no-open
```

本机私有配置(vault 路径、密钥等)写 `~/.dsh/profiles/web/cordis.patch.yml`,不进 git。

## 测试

```sh
pnpm test            # node --test 直接跑 packages/*/tests/*.test.mjs,无需构建
pnpm run lint        # oxlint(type-aware)
pnpm run typecheck   # 逐包双 tsconfig
pnpm run duplication # jscpd 克隆检测
pnpm run manifest    # 发布 lockstep:三包同版、@deepseek-ai/* 精确钉版、engines.dsh 等于 compatibility.json union、probes 与源码标记、exports/files 一致
pnpm run check       # lint + typecheck + duplication + manifest + test 并发,提交前必须全绿
pnpm run template:check -- --template <模板仓库路径>  # 只读报告模板受管文件漂移
```

`check` 绿跑会把 worktree tree-hash 盖进 `.tmp/check.stamp`(60 分钟 TTL):内容未变时跳过,`--full` 强制重跑。新增 dsh 版本线按 [UPGRADING.md](UPGRADING.md) 执行。

测试哲学:只测纯逻辑(route 处理、config 解析、URL 构造、i18n 四重断言),把副作用都参数化到可注入的位置。浏览器组件级测试(jsdom + mount kit)见模板集合里的单包模板。本地调试默认走 sandbox:`bash scripts/dev-sandbox.sh`(或 `pnpm run sandbox`)在隔离 `DSH_HOME`(`.tmp/dsh-home`)里装插件并启动,永不触碰 `~/.dsh`;仅当要把插件装进日常使用的 dsh web 验收时,才用 `pnpm run register web` + `pnpm run web`。桌面端用 `pnpm run register desktop` 或 Desktop 插件页,直接写入真实的 `desktop` profile(先退出 Desktop),没有隔离沙盒。

## 提交规范

- Conventional Commits(`feat:` / `fix:` / `chore:`),一次提交只做一件事,不带 emoji
- 提交前 `pnpm run check` 全绿;lefthook 在 pre-commit 重跑 staged lint(`.oxlintrc.staged.json`,免 type-aware 保速度)+ whitespace,pre-push 跑 typecheck;穷尽检查归 CI
- 多个不相关改动分开提交,可用 `git commit --only -m "msg" -- <path>...`

## 发布

```sh
pnpm run check
pnpm run bump 0.1.1            # 根包 + 全部子包原子升版
git commit -am "chore(release): v0.1.1"
git tag v0.1.1
git push --follow-tags         # tag 触发 release.yml
```

CI 校验 tag 与全部 package.json 一致后构建,并把根包 `pnpm pack` 出的 tgz 挂到 GitHub Release;配置了 `NPM_TOKEN` 才继续 `pnpm -r publish`(带 `-` 的版本发 `next` dist-tag)。不发 npm 就不配该 secret。

根包声明了 `bundleDependencies`,子包会被打进同一个 tgz,单 tgz 即可安装;新增 workspace 依赖时必须同步该数组,`pnpm run manifest` 会拦。详见 `.github/workflows/release.yml` 与 dsh-plugin-publish skill。
