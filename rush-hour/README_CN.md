# 打工人早高峰

手机竖屏单手小游戏。八点十二分拎着三样早餐出门，九点前打卡：左右滑躲开转身的大书包，抢一辆坐垫卡在最低的共享单车，看楼层灯猜电梯，最后暴走爬二十八层。每被人挡一次亮一颗委屈星，早餐就是命，糯米鸡有荷叶包着，最后才丢。一局一到两分钟，三关随便选。

- 规格、数值和验收条目：[SPEC.md](SPEC.md)
- 规则（不碰画布，Node 也能跑）：`src/rules.js`。画面：`src/paint.js`（人物道具）、`src/places.js`（场景）、`src/hud.js`（任务栏）。声音：`src/sound.js`。网页层：`src/main.js`
- 看它自己玩一遍：`?demo=1`
- 一帧一帧录：打开 `?demo=1&manual=1`（视口 1080×1920），然后

  ```js
  for (let i = 0, r; !(r = __rush.frame(i, 30)).done; i++) { /* 在这里截图 */ }
  ```

- 测试：在本目录 `node --test tests/*.test.cjs`
- 自动玩家：`node tools/autoplay.cjs`
- 真浏览器检查：`NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <本目录的网址/> <输出目录>`
- 打单文件：`node tools/build-single.cjs`

## 谁会点开、AI 素材

- 谁会点开：早上被挤过、被插过队、到了公司才看见「会议改线上」的人。
- AI 素材清单：没有 AI 生成的图片、模型、动作或声音，画面全是代码画的，声音是代码合成的；代码由人与 AI 协作完成。
