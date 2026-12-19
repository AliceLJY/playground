# 碎碎平安 · 闯关版

从腊八走到除夕，十二关年底烦心事：大扫除的杂物、年终总结的纸堆、年货快递、厨房碗碟、亲戚的追问气泡……点一下砸碎，划一下一路切开，按住蓄力松手炸开一片。每清一关三选一强化，越砸越猛；第 6、11 关有要连着砸的大家伙；最后一关砸碎写着你自己烦心事的大红纸签。没有失败、不限时，关卡全部开放随便选。

和 [碎碎平安](../suisui/) 是两件东西：那边是线上多人房间，这边是单人闯关；碎法引擎和「材质决定碎法」的表从那边复制过来，`suisui/` 一个文件没动。

- 规格、关卡表、数值来源和验收条目：[SPEC.md](SPEC.md)
- 规则（不碰页面，Node 也能跑）：`src/core.js`；画：`src/draw.js`；页面：`src/game.js`；声音照搬 `suisui/src/sound.js`
- 自动对局调数值：`node tools/autoplay.cjs --seeds 20`（`--powers none` 看不带强化）
- 测试：在本目录 `node --test tests/*.test.cjs`
- 浏览器检查：`NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <本目录的网址/> <输出目录>`
- 打单文件：`node tools/build-single.cjs`
- 第三方：`vendor/dissolve-atlas.js`（MIT），见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 谁会点开、AI 素材

- 谁会点开：年底被一堆事追着跑、想在手机上砸两分钟出口气的人。
- AI 素材清单：没有 AI 生成的图片、模型、动作或声音，画面全是代码画的，声音是代码合成的；代码由人与 AI 协作完成。
