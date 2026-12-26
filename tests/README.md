# 测试脚本

默认测试仓库里的 `game/`，截图写到 `tests/out/`。可以用环境变量 `GAME_DIR`、`OUT_DIR`、`CJK_FONT`（中文字体文件）改位置。

## logic：不需要安装依赖

有 Node.js 就能跑，Windows 也可以。只跑物理和规则，不出画面。

```powershell
npm test                          # 等于 node tests/logic/sim.js，四关用自动驾驶跑完
node tests/logic/sim2.js br08     # 各辅助档位在不同水平下的胜负
node tests/logic/human.js br08    # 模拟有反应延迟和抖动的手机玩家
node tests/logic/aud.js           # 引擎合成声的频谱和接缝
```

`t2.js`、`t3.js`、`t4.js` 是调物理时用的单项检查。`t1.js` 画赛道图，需要先 `npm install`。

这些脚本只打印数据，不会自动判断对错。

## subpath.py：子路径检查

只用 Python 自带的库。把 `game/` 放在 `/embers-on-asphalt/` 下，逐个读取页面、贴图和几何，确认部署到子路径时都能找到。

```powershell
py tests/subpath.py
```

## render：无界面渲染

用 headless-gl（WebGL 2）和 jsdom 跑同一份游戏代码。先在仓库根目录 `npm install`，Linux 上还需要 `xvfb` 和文泉驿正黑字体。没有在 Windows 上试过，建议用 WSL。

```bash
tests/render/run.sh app.js br08 pl win 1 5,20    # 整个页面流程，关卡 设备 方式 辅助 截图时刻
tests/render/run.sh shot.js ad21 10,30 1280 600 2 # 自动驾驶到指定时刻截图
python tests/render/layout.py                     # 近似查看界面排版，需要 weasyprint 和 pdftoppm
```

`app.js` 可以用环境变量模拟手柄：`PADK=xbox` 或 `PADK=ps`。

设备：`pp` 手机竖拿，`pl` 手机横拿，`pc` 电脑。方式：`win`、`idle`、`crash`。`states.js 关卡 档位 宽 高 名称` 按状态截图（静止、直线、重刹、转向、路肩、跟车、并排、撕膜、换挡），`full.js 关卡 档位 宽 高 [每几帧画一次]` 用自动驾驶跑完整关并抽帧渲染，着色器报错、GL 错误、全黑帧或连杆算坏都会以失败退出，并打印头部位移的最大值。`prof.js` 和 `tri.js` 统计绘制次数和三角形数量，`dbg.js`、`dbg2.js` 单独看雨和水雾。`keys.js` 导出按键图，`svgt.js` 把它画成图片检查。

渲染测试不等于真实浏览器，也测不出真机帧率。

## legacy：第一版留下的脚本

针对早期的 WebGL 1 版本，引用的 `tex.js`、`carmodel.js`、`cockpitview.js` 已经不在游戏里，现在跑不通，只留作参考。
