# 上架思源集市 · 操作清单

对照 2026-11 的 `siyuan-note/bazaar` 规则（`README.zh-CN.md` + `rules/*.go`）。
首次上架已完成（PR siyuan-note/bazaar#2596，2026-11-27 合并进集市索引），下面每次发版照着勾一遍。

## 一、仓库自身要满足的（一次性，pack.py 会复核）

- [x] 包根有 `README.md`、`plugin.json`、`index.js`（大小写敏感）
- [x] `plugin.json` 的 `url` 正好是 `https://github.com/Paiyunshou/siyuan-plugin-citedb`
- [x] `readme` 是对象且含 `default` 键（只写 `zh_CN`/`en_US` 会被 PR Check 打回）
- [x] `backends` / `frontends` / `kernels` 用枚举值，`"all"` 不与其他值混写
- [x] `icon.png` 160×160、1.8KB（≤64KB）；`preview.png` 1024×768、105KB（≤512KB）
- [x] 三处版本号一致：`plugin.json` / `package.json` / `index.js` 的 `VERSION`

## 二、每次发版前本地跑（全绿才往下走）

- [ ] 改版本号：`plugin.json`、`package.json`、`index.js` 的 `VERSION` 三处同步
- [ ] `CHANGELOG.md` 顶部加一条（版本号 + 变更点，一条一个版本）
- [ ] 交接信息用英文，不加中文提交说明
- [ ] `npm run check`：语法检查 + 40 项单测全通过
- [ ] `python3 tools/pack.py`：打包并按集市规则预检，生成 `package.zip`
- [ ] 看一眼 `package.zip` 包根（`README.md` / `plugin.json` / `index.js` 在顶层的同一个目录里，路径用正斜杠）
- [ ] `package.zip` 不进 git（`.gitignore` 已排除 `*.zip`）
- [ ] 在真实思源里回归一遍（三条联调脚本，各自建临时文档、跑完自删）：
  - [ ] `node tools/test-live-style.js`：三档正文标记来回切 + 法规尾注
  - [ ] `node tools/test-live-bib.js`：刷新参考文献后文末与正文编号一致、双链、连刷不重复
  - [ ] 手工看一眼渲染：`getBlockDOM` 里 `<sup>` 是否保留、圈号是否能跳
- [ ] `tools/deploy.py` 同步到正在跑的思源，确认「已下载」里版本号变新且能启用

## 三、发版（tagname 必须 `v` + 版本号）

- [ ] `git add -A && git commit -m "release: <版本> ..."`（英文摘要）
- [ ] `git push origin main`
- [ ] `git tag v<版本> && git push origin v<版本>`
- [ ] 等 Actions 跑完：校验 tag 与两处版本号一致 → 单测 → 打包 → 检查图片体积 → 建 Release 并附 `package.zip`
- [ ] 在 https://github.com/Paiyunshou/siyuan-plugin-citedb/releases 确认 `v<版本>` 下**有** `package.zip` 资产（没有它集市 PR Check 必挂）

## 四、首次提交集市 PR（已完成的存档，新版本不用再做）

- [x] Fork `siyuan-note/bazaar`，在 `plugins.txt` 末尾追加一行（LF，一个 PR 只加一个包）：`Paiyunshou/siyuan-plugin-citedb`
- [x] 分支名 `add-plugin-siyuan-plugin-citedb`，提交信息 `Add Paiyunshou/siyuan-plugin-citedb`
- [x] PR 到 `siyuan-note/bazaar:main`，标题同提交信息，正文写明插件信息 / 功能简介 / 自查清单
- [x] PR Check 全绿后由维护者合并（#2596 于 2026-11-27 合并，索引同步收录）

PR 正文模板（下次换包或重提时用）：

```markdown
## 插件信息

- 仓库：https://github.com/Paiyunshou/siyuan-plugin-citedb
- 包名：siyuan-plugin-citedb
- 版本：1.0.0
- 作者：Paiyunshou

## 功能简介

从思源数据库（属性视图）插入引注：文献进「参考文献」、法规进「注」，
支持上标编号 / 行内编号 / 著者-出版年三种正文标记，GB/T 7714-2015 格式。
面向财税、法律从业者，引用即双链。

## 自查

- [x] 已发布 Latest Release，附件含 `package.zip`（包根为 README.md / plugin.json / index.js）
- [x] `plugin.json` 的 `url` 与仓库一致，`readme` 含 `default` 键
- [x] `icon.png` 1.8KB、`preview.png` 105KB，均在限制内
- [x] 本地 `npm run check` 与 `tools/pack.py` 预检通过

仓库：https://github.com/Paiyunshou/siyuan-plugin-citedb
```

## 五、上架之后每次发版

- [ ] 不发 PR：改版本号 → 推 tag → Release 里换新 `package.zip`
- [ ] 等 1–3 小时集市索引自动更新，再重启思源刷新集市缓存
- [ ] 重启后到「设置 → 集市」搜「引注 CiteDB」，确认显示的是新版本号
- [ ] 长时间没更新就看 bazaar 带 `stage-fail` 标签的 issue（常见原因：`version` 没提升）
