# 猪小嘻的学习资料（kid-study-material）

给小朋友看的数学讲解 PWA 站点。**修改任何页面/样式前先读完本文件**，特别是「视觉语义系统」——所有条形图必须遵守，保证全站一致。

## 结构

- `index.html` → 系列 → `gaosi/index.html`(书) → `gaosi/3b/index.html`(章) → `gaosi/3b/ch02/`（第2讲：lesson + ex1-6 + practice + homework）
- `index.html` → 系列 → `english/index.html` → `english/sesame/`（英语游戏「芝麻快长大」，见下文专门章节）
- `assets/style.css` + `assets/app.js`：引擎（例题/练习/作业页共用，读页面内 `window.PAGE` JSON 渲染分步条形图动画）
- PWA：`manifest.json` + `sw.js`（HTML network-first、静态 stale-while-revalidate）；**更新内容后 bump sw.js 里的 VERSION**

## 英语游戏「芝麻快长大」（english/sesame/）

Triple Town 式合成 + 听力答题。纯静态、无构建、无依赖。

- `words.js`：**内容唯一入口**（`window.SESAME_DATA`）。`words` 每项 `{w, zh, t, e?, syl?}`：有 `syl`（`par|rot`）按音节块拼；没有则按字母拼，所以无 `syl` 的单词 ≤6 个字母。`sentences` `{s, zh, wrong[2]}`，`dialogues` `{q, a, wrong[2]}`。难度对标 KET/PET（太简单的词孩子不要）。
- `engine.js`：纯逻辑（`window.Sesame`，不碰 DOM，Node 下可 require）。棋盘/合成/喂食/清洁/奖惩/出题调度全在这里；所有数值在顶部 `CONFIG`。
- `game.js` + `game.css`：UI、动画、语音、音效、存档。类名一律 `sg-` 前缀（`grid/tile/card/answer` 等全局名已被占用）。
- 规则：答对 → 手里拿一个物品放到空格（3 个同类相邻自动合成，一次合成 4 个奖励纸巾）；答错 → 芝麻拉便便并飞走；点食物芝麻飞过去吃掉 = 成长值；纸巾擦 1 个 → 拖把擦一行一列 → 机器人全擦。成长值到 `target` 赢；没空格子输。
- 数值校准（模拟 1000 局）：`target` 30 时全对约 17–19 题通关，正确率 90% 约 22–26 题，80% 约 30–33 题；60 时太长（80% 要 66 题）。改 `target` 前先重跑模拟。
- 测试：`node --test english/sesame/engine.test.js`（Node 22 直接传目录会失败，必须传文件）。
- 调试：URL 加 `?debug=1` 暴露 `window.__sg`（state/phase/busy、start()、answer(correct)、tap(i)），用于浏览器自动化。
- 语音：只用系统 TTS（Web Speech，优先 en-GB）；设备没有英文语音时自动改为显示英文文字。**开发机没有英文语音，听不到，需在 iPad 上人工验声。**
- 芝麻形象：灰白两色的玄凤鹦鹉（白头白冠、灰身灰嘴，**没有黄脸蛋和橙脸颊**），内联 SVG 在 game.js 的 `SVG` 常量。

## 生成器（改动例题/练习/作业数据的唯一入口）

- `/tmp/opencode/gen/pagedata.py`（页面数据）+ `/tmp/opencode/gen/build.py`（模板+目录页生成）
- 改数据 → 重跑 `python3 /tmp/opencode/gen/build.py` → 重建 ch02 全部页面
- build.py 会**跳过 lesson.html**（手工页不会被覆盖）；但改 style.css/app.js 需手工同步 lesson.html 内联样式
- /tmp 可能被清：若丢失，从 git 历史的生成页反推或重建

## 视觉语义系统（必须遵守）

每一维度用统一视觉元素，两套体系（引擎 seg 类 / lesson 的 cc- 类）保持一致：

| 语义 | 视觉 | 引擎实现 | lesson 实现 |
|---|---|---|---|
| 份数格 | 实色格，格间统一小缝(gap 3px) | `.c-blue/.c-purple/.c-orange/...` | `.cc-*` |
| 补/加（在份**外**） | 实心、与所在行同主色，与份之间**统一小缝**（不加特殊间距） | 用行主色类（如 `c-purple`），**c-dash 已废弃** | `cc-主色` 实心 |
| 减（在份**内**） | 白底 + 红虚线框，负 margin **紧贴最后一份无缝**（表示从份里挖掉） | `.c-cut`（margin-left:-3px） | `.cc-cut` |
| 窄格文字（w<42px） | 文字**下沉**到格子下方小字 | `.thin` + `.slbl`（app.js 自动判断） | `.seg2.small` + `data-l` 属性 |

下沉规则细节：
- 任一实色格 w<42 → **整行实色格文字全部下沉**（同维度统一，app.js plainThin 逻辑，勿改）
- 补/减段（c-dash/c-cut）永远下沉
- 下沉文字颜色**跟随格子背景色**（app.js getComputedStyle 取色；白/透明背景如 c-cut → 红 #e53935）
- lesson 侧下沉字色用 `--lc` 变量（bar2 或段上设置）

## 关键机制（踩过的坑）

- 步骤索引 **0-based**：`from/to`、`alt.from` 都是 0-based（1-based 第 4 步 = 传 3）
- seg `alt:{'from':n,'text':'...'}`：第 n 步起替换格子文字（如「?」→「18本」）
- lesson 步骤切换必须点击 `#next` 按钮，直接设 `body[data-step]` 无效
- **测试前必须清 Service Worker 缓存**，否则 stale-while-revalidate 给旧资源造成「改了没生效」假象：
  `eval: unregister 所有 SW + caches.keys() 全 delete + reload`，再刷新页面
- 本地预览：`python3 -m http.server 8642`（本环境 curl localhost 需 `--noproxy '*'`）

## 内容约定

- 面向三四年级：**只用算术思路（打包→补差→除以(倍数+1)），不用方程/换元**
- 例题页步骤文案：每步一个动作；note 放灰色小字解释「为什么」
- 每题最后一步必须验算；页面底部有「思路总结」details
