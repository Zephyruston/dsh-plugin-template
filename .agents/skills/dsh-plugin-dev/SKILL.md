---
name: dsh-plugin-dev
description: 开发 DeepSeek Harness (dsh) 插件:双端架构决策、能力注册(tool/route/slot/locale/config)、本地调试循环。当用户要新建 dsh 插件功能、注册 model tool、添加浏览器面板、写配置项,或问 dsh/cordis 插件 API 怎么用时使用。
---

# dsh-plugin-dev

开发 DeepSeek Harness (dsh) 插件。本仓库是模板:`single-package/` 是单包全形态范例(host + client + tool 同包),`monorepo/` 是组合包范例(根 bundle + 多子包)。改动任何插件代码前,先读对应模板的 `AGENTS.md`。

## 第一步:确定插件形态

| 需求 | 形态 | 范例 |
|---|---|---|
| model tool + HTTP 接口 + 浏览器面板,一个包搞定 | `single-package/` | `src/host/` + `src/client/` |
| 多个子插件组合发布,或大插件按功能拆包 | `monorepo/` | `packages/host` + `packages/panel` |
| 只要给模型挂 skills,不要界面 | 单包,删掉 `src/client/` 与 `dsh.client` 声明 | — |

不新建插件时跳过本节,直接用仓库已有结构。

## 双端架构(每端各一个入口)

- **host 半**(Node,`src/host/index.ts`):导出 `name`、`inject`(硬依赖的 service 数组)、`Config`(schemastery schema)、`apply(ctx, config)`。所有注册包在 `ctx.effect(() => 注册, '标签')` 里,返回 disposer,插件卸载自动逆序清理。
- **client 半**(浏览器,`src/client/index.ts`):导出 `inject` + `apply(ctx)`。构建产物 `lib/client.js` 必须以 `window.__ModuleLoader__.load({ id, factory: (require) => {` 开头——`pnpm build` 后抽查文件头。
- client 侧**不要 import 宿主包的值**(react 除外,构建时 external);service 用 duck-type face(本地 interface + `ctx.get() as Face`),跨插件协作走 cordis service,不走跨包 import。
- package.json 关键声明:`dsh.bundle.patch` 指向 `cordis.patch.yml`;带界面的包加 `dsh.client.platform: "web"`;`exports` 必须含 `.` 与 `./client`;`files` 只带构建产物、patch、locale、icon。

## 能力注册速查

需要哪类能力,抄对应样板(范例见 `single-package/src/host/`):

- **model tool**:`inject: ['tools']`,`ctx.tools.register(defineTool({ name, description, parameters, output: { schema, render }, execute }))`。`render(args, value)` 第二参才是返回值;description 写清路径约定与去重规则;结果截断防上下文爆炸。错误契约(dsh ≥0.2.2-rc.2):预期失败抛带稳定 `code` 的 `HarnessError` 子类——registry 只对它保留 `error.name`/`error.code`,普通 `Error` 一律归为未分类失败;DSL 没表达的参数约束手检后抛 `ToolArgsError`;取消时让 `exec.signal` 的 reason(或依赖抛出的 `AbortError`)原样传播,不要换成别的 `Error`。类与码表见官方 `dsh-error-handling` skill。
- **HTTP 路由**:`inject: ['webServer']`,`ctx.webServer.register({ kind: 'exact' | 'prefix', path, handler(req, res) })`。每个请求先过 `connection.requestRejection({ headers })` 鉴权,失败 fail-closed 返回 403(范例 `src/host/route.ts`)。
- **配置**:`src/host/config.ts` 用 `@deepseek-ai/schemastery`:`z.object({ 字段: z.string().default(...).description(...) })`。用户在设置页改完要立即生效、不重挂插件的字段,加 `.volatile()`,运行时经 `config.字段.get()` 现读。
- **client 面板**:`ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 包名 }, props => h(Panel, props)))`;侧栏入口挂 `'sidebar.panellist'`;向别人声明的槽贡献内容必须用 `ctx.slots.inject(槽名, ...)` 而非裸 `register`。
- **client 文案**:`ctx.locale.register(命名空间, { en: {...}, zh: {...} })` + `ctx.locale.bind(命名空间)` 得到 `t`。zh/en 是源语言,必须有测试保证各语言 key 集一致(范例 `tests/client/i18n.spec.ts`)。
- **skill 容器**(给模型挂 SKILL.md):`inject: ['skills']`,`ctx.skills.registerProvider(...)`,candidate 带 `rank: 600`(让位用户自装同名 skill)。

## 本地调试循环

1. 改 `src/` 代码。
2. `pnpm build`。想免手动重建:`pnpm run watch`(改动即重建产物)。
3. 注册到本地 profile(只需一次):`pnpm run register`,即 `dsh plugin --profile web add .`。
4. 重启 `pnpm run web`(`dsh web --no-open`),打开终端打印的带 token URL。
5. 只改已有 patch 行的 `config` 时 cordis 会热替换;volatile 字段改完保存即生效;改了代码必须重启。

冒烟测试不想装包时,写一份**不提交**的 `dev.patch.yml` 直接加载 TS 源码(patch 里必须绝对路径),然后 `dsh web --patch ./dev.patch.yml --no-open`:

```yaml
- insert:
    - id: dsh-plugin-template
      name: /绝对路径/到/single-package/src/host/index.ts
```

## 硬边界

- 不把本机绝对路径写进会提交的 `cordis.patch.yml`;本机配置写 `~/.dsh/profiles/web/cordis.patch.yml`。
- 依赖钉版:`@deepseek-ai/*` 在 devDependencies 里精确 pin(如 `0.2.2-rc.1`),运行时需要的再进 peerDependencies;npm 上这些包的 `latest` tag 是占位版本,绝不能装 `latest`。
- 改完代码提交前走 dsh-plugin-quality 的 check 闸门,全绿才算完成。
