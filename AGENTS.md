# 猪小嘻的学习资料（kid-study-material）

给小朋友看的数学讲解 PWA 站点。**修改任何页面/样式前先读完本文件**，特别是「视觉语义系统」——所有条形图必须遵守，保证全站一致。

## 结构

- `index.html` → 系列 → `gaosi/index.html`(书) → `gaosi/3b/index.html`(章) → `gaosi/3b/ch02/`（第2讲：lesson + ex1-6 + practice + homework）
- `index.html` → 系列 → `english/index.html` → `english/sesame/`（英语游戏「芝麻快长大」，见下文专门章节）
- `assets/style.css` + `assets/app.js`：引擎（例题/练习/作业页共用，读页面内 `window.PAGE` JSON 渲染分步条形图动画）
- PWA：`manifest.json` + `sw.js`（HTML network-first、静态 stale-while-revalidate）；**更新内容后 bump sw.js 里的 VERSION**

## 英语游戏「芝麻快长大」（english/sesame/）

Triple Town 式合成 + 听力答题。纯静态、无构建、无依赖。

- `words.js`：**内容唯一入口**（`window.SESAME_DATA`）。`words` 每项 `{w, zh, t, e?, syl?, pic?, ex, exzh}`：有 `syl`（`par|rot`）按音节块拼；没有则按字母拼，所以无 `syl` 的单词 ≤6 个字母。`pic` = `img/pic/<pic>.svg` 文件名（Fluent 没有的词只用 emoji）。`ex`/`exzh` = 例句 + 翻译（例句必须包含单词本身）。`sentences` `{s, zh, wrong[2]}`，`dialogues` `{q, qzh, a, azh, wrong[2]}`。难度对标 KET/PET（太简单的词孩子不要）。
- `engine.js`：纯逻辑（`window.Sesame`，不碰 DOM，Node 下可 require）。棋盘/合成/喂食/清洁/道具/奖惩/出题调度全在这里；所有数值在顶部 `CONFIG`。
- `game.js` + `game.css` + `index.html`：UI、动画、语音、音效、存档。类名一律 `sg-` 前缀（`grid/tile/card/answer` 等全局名已被占用）。
- `img/`：Fluent Emoji 扁平图标（MIT，许可证在 `img/LICENSE`）。`ITEMS[k].icon` = `img/<icon>.svg`。URL 规律 `assets/<Name %20 空格>/Flat/<lower_snake>_flat.svg`（仓库 microsoft/fluentui-emoji），要顺序下载并带 User-Agent。
- 流程：点芝麻 → 弹层出题并朗读（所有屏幕都是盖在变暗棋盘上的弹层：<1000px 底部抽屉，≥1000px 居中对话框）→ 作答 → 结果页（对错都显示答案 + 中文 + 例句 + 🔊；**答案念完之前不能关闭**：`.sg-cont` 显示「🔊 芝麻正在读，听完再继续」，utterance `onend` 或按字数估算的兜底定时器（`estMs`，1.2–9 秒）后变成「👆 点一下继续」，点 🔊 重播会重新锁，静音/文字模式不锁；另外 0.8 秒内点击无效）→ 点一下关闭 → 答错：拉便便飞走；答对：手里拿奖励放到空格（棋盘下方提示条 + 空格高亮，鼠标悬停空格会半透明预览手里的物品，靠 `.sg-board` 上的 `--hand` 变量）→ 自由使用物品 → 再点芝麻出下一题。未答题时点棋盘只会收起弹层（「继续答题」回来）。
- 悬停提示与直接操作：空闲时鼠标移到格子上，`S.hint(s,i)` 的文字显示在棋盘下的 `.sg-tip`，`S.area` 高亮会受影响的格子（`.area`），`S.targets(s).can` 给可点目标加 `.can`（每次 `draw()` / 回到空闲后调 `markTargets()`，注意 `draw()` 会重写 className）。点便便 = 直接用清洁工具：手里的 → 棋盘上的纸巾 → 同行列拖把 → 机器人；手里有魔法棒时直接点食物升级。事件里 `cleaner`/`wand` 为 -1 表示消耗的是手里的（动画不淡出格子）。
- 弹层一屏放完、不出滚动条：题目/结果用 `.sg-sheet`（max-height `min(88vh, 100vh - 48px)`，≥1000px 用 `86vh`）；`.sg-sheet.done` 隐藏字母块/提示/眼睛按钮并压缩选项；结束面板只列 ❌/🔁 的词，✅ 的收成一行标签（≥700px 两列）；高度 ≤720px 时开始/结束面板用紧凑样式。滚动条只是兜底（已隐藏），往弹层里加内容后要在 375×667 / 390×844 / 768×1024 / 1024×768 / 1440×900 五种尺寸量 `scrollHeight <= clientHeight`。
- 规则：
  - 饥饿：成长值开局 10，第二题起每出一题扣 1，扣到 0 输。种子 +1 只能持平，合成才净增长（小米穗 6 / 沙拉 20 / 大餐 60）。
  - 挪动：放好奖励后芝麻往旁边空格走；旁边没空格或 25% 概率直接飞走。答错 = 拉便便并飞走。
  - 合成：3 个同类相邻自动合成；一次合成 4 个奖励纸巾。
  - 清洁：纸巾擦 1 个 → 拖把擦一行一列 → 机器人全擦。
  - 道具（约 12% 的奖励）：魔法棒点一下再点食物/清洁工具升一级；帽子链 鸭舌帽 → 绅士帽 → 王冠，点一下芝麻戴上（+2 成长值，不挪窝）；惊喜盒点开原地变出随机物品。
  - 赢：成长值到 `target`。输：饿扁 / 便便太多没地方飞 / 棋盘满且腾不出格子。
  - 补习（错题本）：每题按 key 记 seen/ok/streak（localStorage `sesame.stats.v1`，`S.mergeStats` 合并）；`S.wrongKeys` = 答错次数多于答对且连对 < `reviewStreak`(2) 的 key。开始页有错题时显示「📖 补习错题 · N 题」→ 错题本面板（✓ ok / seen + 🔊）→ `S.createGame({review:true})` 只出这些 key，每个连对 2 次算补完；HUD「补习 第 N 题」，不扣饥饿值，结束 `wonBy === 'review'` 标题「📖 错题补完啦！」，结束面板每行带 ✓ ok / seen。
- 数值校准（模拟 500 局，`target` 32）：会合成的玩家全对约 12 题、90% 约 21 题、80% 约 36 题通关（胜率 90%），70% 胜率 65%；只吃不合成的玩家 80% 胜率仅 47%，会慢慢饿死。改数值前先重跑模拟。
- 测试：`node --test english/sesame/engine.test.js`（43 个用例；Node 22 直接传目录会失败，必须传文件）。
- 调试：URL 加 `?debug=1` 暴露 `window.__sg`（state/phase/busy/modal/spoken、start()、bird()、answer(correct)、close()、tap(i)、collapse()、expand()、hint()、pose(name, hat, flip)、voices()），用于浏览器自动化；phase 取值 intro/idle/asking/result/closing/book/over。
- 语音：只用系统 TTS（Web Speech）。开始页和「🎙 语音」面板可选声音（优先英式女声）、试听、调音调（默认 1.3），存在 localStorage `sesame.voice.v1`；设备没有英文语音时自动改为显示英文文字。**开发机没有英文语音，听不到，需在 iPad 上人工验声。**
- 芝麻形象：灰白两色的玄凤鹦鹉（白头白冠、灰身灰嘴，**没有黄脸蛋和橙脸颊**）。精灵图 `img/sesame/*.webp` 共 15 张（256×352 画布：站立姿势脚底 y=270、冠顶 y=55，飞行姿势居中），由角色设定图 `sources/zhima.jpeg`（gitignore）生成：`python3 sources/zhima/cut.py sources/zhima.jpeg english/sesame/img/sesame`（投影切格 → 从四边洪水填充去白底、鸟身上的白色保留 → 边缘 1px 反白 → 按脚底对齐缩放 → WebP q92，约 190 KB）。`game.js` 的 `POSE` 表按动作选帧，动画结束回到空闲：空闲 `front-a`；说话 180ms 轮换 `front-a/b`；往右/左走 `side-r-*`/`side-l-*` 三帧；往上走 `back-a/b`（背面），往下走 `front-a/b`；飞行 `fly-a/c/b` 循环 130ms 一帧（`fly-a/b` 是朝左原画，往右飞用 `scaleX(-1)`，`fly-c` 反之）。`#sg-bird` 上的 `p-front/p-side-r/p-side-l/p-back/p-fly` 决定帽子位置（飞行时隐藏帽子）。开始/结束面板大图 `BIG`：开始 `front-a`，赢 `front-open`，饿扁 `front-b`，飞走 `back-open`。换设定图后检查：各视角脚底基线一致、白底去干净、翅膀尖没被裁。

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
