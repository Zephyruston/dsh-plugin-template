# dsh-plugin-template

本仓库是 **DeepSeek Harness (dsh) 插件开发模板集合**,本身不发布为插件:

- `single-package/` 与 `monorepo/` — 两套独立分发的模板(各自是完整可运行的插件,各有自己的 `AGENTS.md`/`CONTRIBUTING.md`/release workflow)
- `.agents/skills/` — 三个配套 skill(dsh-plugin-dev / dsh-plugin-publish / dsh-plugin-quality),随模板分发给新插件仓库;`modern-web-guidance/` 是外部 skill(gitignored,不提交不分发),面板 UI 开发时由 dsh-plugin-dev 引用,项目级自装 `npx skills add GoogleChrome/modern-web-guidance -s modern-web-guidance -y`、更新 `npx skills update`
- `reference/` — 官方仓库的本地 clone(deepseek-harness + 4 个官方插件),**gitignored,仅作对照,不提交**

维护本仓库(改模板、升级依赖、适配新 dsh 版本)时遵守本文件;给模板内部写码时遵守对应模板的 `AGENTS.md`。

## 用模板起步插件(agent 流程)

用户 clone 本仓库后,常直接说"用这个模板创建一个名为 dsh-xxx 的插件,放到 <目录>"。**不要手工复制目录、也不要逐项改名**,按下面执行:

1. 从请求里取三件事:目标目录、包名、形态(`single` / `mono`)。缺目录或包名就直接问;形态没说清问一次:单包(host + client + tool 同包)还是组合包(根 bundle + 子包),用户不在意就选 `single`。
2. 在仓库根运行:

   ```sh
   node scripts/create-plugin.mjs <目标目录> --template <single|mono> --name <包名> [--repo owner/name] [--author "名字"]
   ```

   脚本负责复制模板与 `.agents/`、改写包名/tool 名/路由/CSS 前缀/作者/仓库字段、写入 `.dsh-template.json` 来源记录、`git init`、`pnpm install`、`pnpm run build`。`--repo` 只在用户给了 GitHub 仓库时传;作者默认取 `git config user.name`,取不到时脚本会报错,此时补 `--author`。目标目录非空、包名不合法时按脚本提示修正,不要绕过。
3. 没有 pnpm 或网络不可用时加 `--no-install`,然后告诉用户自己在生成目录里跑 `pnpm install && pnpm run build`。
4. 装好依赖后,在生成仓库跑 `pnpm run check --full` 确认基线全绿(用了 `--no-install` 就等用户装完再跑),再向用户汇报:插件名、落点、下一步(`pnpm run register web` 或 `pnpm run sandbox`;桌面端用 `pnpm run register desktop` 或 Desktop 插件页),以及仍需替换的示例内容(tool/route/panel、README 与 `locale/*.json` 的文案)。

参数细节见 `node scripts/create-plugin.mjs --help`;它改写的标识清单与两模板 `CONTRIBUTING.md` 的改名说明一致。

## dsh 版本同步(本文件的核心职责)

dsh 处于 developer preview,迭代快且有 breaking changes。每当 deepseek-harness 发布新版本(新 rc 线或 stable),按以下流程同步两套模板。

### 第 0 步:摸清事实,先看再改

1. **npm dist-tags 陷阱**:`@deepseek-ai/dsh-*` 各子包的 `latest` tag 是占位版本(如 `0.0.1-rc.1`),真实版本在 `next`;`@deepseek-ai/dsh`、`@deepseek-ai/cordis`、`@deepseek-ai/schemastery` 的 `latest` 是真的。查版本一律用 dist-tags 原文,不装 `latest`。
2. **cordis/schemasty 的 ground truth 是 dsh 自己的依赖声明**:
   ```sh
   curl -s https://registry.npmjs.org/@deepseek-ai/dsh/<新版本> | jq '.dependencies | with_entries(select(.key | test("cordis|schemastery")))'
   ```
   模板的 devDeps 钉到 dsh 该版本实际依赖的精确版。当前事实:0.3.0 线 → cordis 4.2.1、schemastery 3.20.1(alpha.1 时为 4.2.0-alpha.4、3.20.0-alpha.4,rc.1 转正 4.2.0/3.20.0,rc.3 起 4.2.1/3.20.1);0.4.0 线 → cordis 4.3.0、schemastery 3.21.0(alpha.1–alpha.3、rc.1、rc.2 均如此)。两线同时支持时 devDeps 钉最新线(见第 2 步)。
3. **变更内容**:`cd reference/deepseek-harness && git pull && pnpm install` 后看 git log 与 docs;插件相关重点:
   - `docs/user/develop/`(插件 API:生命周期、config、发布清单)
   - `docs/cookbook/`(tool、settings card 等)
   - `packages/client/`(module table、`PLATFORM_MODULES`、`tsdown.client.ts` 产物协议)
   - `packages/bundle/*/cordis.patch.yml`(patch 行语义)
   - `apps/cli/reference/README.md`(`dsh plugin` 命令行为)
4. 其余官方插件 reference checkout 同理 pull,对照它们如何跟进新版本。

### 第 1 步:lockstep 清单(成对修改,漏一处就会红)

两套模板各自携带同一批"版本事实",改动必须成对:

| 版本事实 | single-package | monorepo |
|---|---|---|
| 支持线、钉版、peer、源码标记、probes | `compatibility.json` | `compatibility.json`(内容必须逐字节一致) |
| 生成仓库升级步骤 | `UPGRADING.md` | `UPGRADING.md`(内容必须逐字节一致) |
| `engines.dsh` 与 peer/devDeps 钉版 | `package.json`(由 `compatibility.json` 驱动) | `package.json`(根与 `packages/host`) |
| 版本线准入/拒绝集合 | `tests/compat/manifest.spec.ts`(读 `compatibility.json`) | `scripts/check-manifest.mjs`(读 `compatibility.json`) |
| cordis/schemastery peer↔pin 一致断言 | `tests/compat/manifest.spec.ts` | `scripts/check-manifest.mjs` |
| client 产物协议(`__ModuleLoader__` banner、purity gate、platform modules externals) | `tsdown.config.ts` + `scripts/check-artifacts.mjs`(banner 前缀 + `node --check` 哨兵) | `scripts/build-client.mjs` + `scripts/build-all.mjs` 哨兵字符串 |
| Node 类型指令、patch、locale 等约定 | 各模板 `AGENTS.md` | 同左 |
| skill 里的闭合分线示例与流程描述 | `.agents/skills/dsh-plugin-publish`、`dsh-plugin-quality` | 同左(仓库根共享一份) |
| 两模板公共工程件与契约同构 | 根 `scripts/check-template-parity.mjs`(含 `scripts/register.sh`、`scripts/unregister.mjs`) | 同左 |
| 生成仓库模板漂移检查 | `scripts/template-check.mjs` + `pnpm run template:check` | 同左 |

### 第 2 步:版本策略(闭合分线)

- semver 范围不跨 prerelease 元组:`">=0.3.0-rc.1"` 匹配不到 `0.4.0-alpha.1`,也匹配不到 `0.4.0-rc.1`。**新线落地时**,在 `compatibility.json` 增加一条闭合 `range`,再把所有 `range` 用 ` || ` 连接,例如 `">=0.3.0-alpha.1 <0.4.0 || >=0.4.0-alpha.1 <0.5.0"`。不要写开区间 `">=0.3.0-alpha.1 || >=0.4.0-alpha.1"`:semver 会 admit `0.5.0`、`1.0.0`,等于静默支持未测试的线。stable 线终版(`0.3.0`、`0.4.0`)必须落在 range 内。
- `engines.dsh` 必须严格等于 `compatibility.json` 的 union;dsh peer 与 `pins` 同步。cordis/schemastery peer 写成 `~4.2.0 || ~4.3.0`(`~4.2.0` 覆盖 0.3 线的 4.2.x 补丁版,`~4.3.0` 覆盖 0.4 线)。
- 支持窗口:dev preview 期默认支持**最新线 + 前一条线**;窗口外的线进入 `probes.refuse`,闭合上界让新线在显式添加前被拒绝。
- devDeps 精确 pin(不带 `^`/`~`)到**最新支持线**的版本,保证 `check --full`/构建真的按新线类型编译;更早的线靠 `lines[].range` 继续准入,行为差异在 host route 用可选分支兜住(本轮窗口 0.3/0.4 无分支,统一 `auth: 'required'`;0.2 的 connection fence 已随窗口移出删除)。

### 第 3 步:验证(缺一不可)

两套模板各自跑完才算同步完成:

```sh
pnpm install            # lockfile 跟随钉版更新
pnpm run check --full   # 全部闸门;manifest 闸门验证新线准入/拒绝
pnpm build              # 产物哨兵(__ModuleLoader__ 前缀 + node --check)
pnpm run publint        # 发布视图闭包(single 需先 build;monorepo 用 pnpm -r exec publint)
pnpm run sandbox        # 隔离 DSH_HOME 真实安装并启动:日志出现插件加载、--dump-config 可见 bundle layer、面板与 tool 可用
node scripts/check-template-parity.mjs  # 两模板公共工程件、compatibility.json、UPGRADING.md 同构
```

CI 的 `dsh-plugin-checker` 只用 `latest` 测一条线;**per-line 验证**用 sandbox 手动做:改 `scripts/dev-sandbox.sh` 里的安装来源为 `@deepseek-ai/dsh@<目标版本>` 逐线跑(对应 dsh-context 的逐线人工 pass)。生成仓库的验证用 `node scripts/fleet-doctor.mjs <目录>` 只读体检,`--strict` 时 contract 错误非零退出。

### 第 4 步:收尾

- 更新根 `README.md` 的"对齐了哪些官方精华"与当前 ground truth 版本描述。
- 两个模板的 `compatibility.json`、`UPGRADING.md`、README/AGENTS/CONTRIBUTING 同步;三个 skill 里出现的版本号、闭合分线示例同步。
- 生成仓库的来源记录 `.dsh-template.json` 由脚手架写入,不要手改;升级时以 `baseCommit`/`baseTag` 为基线。
- **同步 commit 打 dsh 版本 tag**:上游版本同步的 commit 必须同时打 tag,命名跟随上游 lightweight 风格 `dsh-v<版本>`(如 `dsh-v0.2.2-rc.1`、`dsh-v0.2.2-rc.2`),标在该版本线的基线 commit 上;前一条线的 tag 落在它当时的 commit 上,不必回补。这类 tag 是仓库级"支持到哪条线"的标记,与两模板发版的 `v*` tag(触发各自 `release.yml`)互不相干。
- 模板自身发版:两模板独立 bump + tag,走各自 `release.yml`;该 workflow 构建并把 tgz 挂到 GitHub Release,只有配置了 `NPM_TOKEN` 才继续发 npm。

## 硬边界

- 绝不把 `@deepseek-ai/*` 声明为 range 或安装 `latest`;devDeps 一律精确 pin,peer 用闭合分线 union 表达,禁止开区间。
- 生成仓库的 `.dsh-template.json` 只由脚手架写入;不要在生成仓库里改模板来源字段。
- `reference/` 只读对照:只 pull,不提交、不改造,模板代码不得 import 它。
- 两模板的公共工程件(`.oxlintrc.json`/`.oxlintrc.staged.json`、`lefthook.yml`、`.jscpd.json`、AGENTS 铁律、闸门构成)保持同构;改一份必须同步另一份,并在 commit 里体现。
- 新增闸门时,两个模板都要接上才算完成;只对单一形态有意义的闸门,在另一方的 CONTRIBUTING.md 注明原因。
- 脚手架 `scripts/create-plugin.mjs` 改写的标识必须与两模板 `CONTRIBUTING.md`/`README.md` 的改名说明一致;改脚本后按根 `README.md`「维护本仓库」用两种形态各生成一次并跑 `check --full`。

## 完成标准

一次模板维护(无论日常改动还是 dsh 同步)完成的判定:两模板 `check --full` 全绿 + `build` 产物哨兵通过 + `sandbox` 真实加载成功 + `node scripts/check-template-parity.mjs` 通过 + 本清单逐项核对无遗漏 + skill 与 README 的版本事实无过期陈述。新增/变更兼容声明后,对生成仓库跑 `fleet-doctor` 不得出现 contract 错误。
