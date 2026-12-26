# 胎痕未冷

*Embers on Asphalt*

第一人称座舱视角的网页赛车游戏，重演四个 F1 历史瞬间，每关约一到两分钟。手机横屏和电脑都能玩。

纯静态页面，没有构建步骤，也不需要安装依赖。原名《最后几公里》，当前版本的页面标题还是旧名。

![2021 阿布扎比](docs/screenshots/电脑最高档-2021阿布扎比.jpg)

## 四关

| 关卡 | 车手 | 目标 |
| --- | --- | --- |
| 2008 巴西，英特拉格斯 | 汉密尔顿 | 雨越下越大，追回 13 秒，终点前超过格洛克，至少第 5 名 |
| 2020 英国，银石 | 汉密尔顿 | 左前胎爆了，在维斯塔潘追上来之前把车开回终点 |
| 2016 巴西，英特拉格斯 | 维斯塔潘 | 雨战，从第 11 名追到第 3 名 |
| 2021 阿布扎比，亚斯码头 | 维斯塔潘 | 最后一圈超过汉密尔顿，并守住他的反击 |

2016 年真实的追赶用了十几圈，这里压缩成一圈。赛道走向用真实数据，高程、路宽、护墙和看台是近似值。游戏里的无线电台词是创作。

## 操作

**手机触屏**（横屏）

- 转向：左下角滑动
- 油门、刹车：右下角两个按钮
- 电能：长按“电能”，只有 2021 阿布扎比这关有

**手机陀螺仪**

在赛前说明页或设置里，把“转向方式”换成“陀螺仪”，像握方向盘一样转动手机。设置里可以校准正中和调灵敏度。读不到数据时会自动换回触屏。浏览器只在 HTTPS 页面里开放陀螺仪，所以手机用局域网 `http://` 地址打开本地版本时用不了。

**电脑键盘**

| 按键 | 作用 |
| --- | --- |
| ← → 或 A D | 转向 |
| ↑ 或 W | 油门 |
| ↓、S 或空格 | 刹车 |
| Shift 或 E | 电能（同时给油门） |
| R | 重新开始 |
| Esc 或 P | 暂停、继续 |
| ← → 和回车 | 在选关页换关、开始 |

设置里还有驾驶辅助（新手、标准、硬核）、自动油门、参考线、声音、镜头晃动和帧数显示。手柄支持还在开发中，当前版本没有。

## 在 Windows 11 本地运行

需要支持 WebGL 2 的浏览器，新版 Edge、Chrome、Firefox 都可以。直接双击 `index.html` 打不开，因为浏览器不允许本地文件读取模型和贴图，要用静态服务器。

在 PowerShell 或 Windows 终端里：

```powershell
git clone https://github.com/muxueliunian/embers-on-asphalt.git
cd embers-on-asphalt
```

装了 Python 的话：

```powershell
py -m http.server 8080 --directory game
```

或者用 Node.js：

```powershell
npx serve -l 8080 game
```

然后打开 <http://localhost:8080>。按 `Ctrl+C` 停止。

笔记本有两块显卡时，可以在 Windows 的“设置 → 系统 → 屏幕 → 显示卡”里给浏览器选独立显卡。游戏设置页会显示实际用的是哪块显卡。

## 画质档

| 档位 | 适合 | 素材 |
| --- | --- | --- |
| 流畅 | 老手机，省电 | `_lo` |
| 均衡 | 一般手机 | `_lo` |
| 精细 | 新手机，轻薄本 | `_lo` |
| 极高 | 中高端独立显卡 | `_hi` |
| 极致 | 按 RTX 4070 这一级准备 | `_hi` |

默认自动选择。极高和极致只在电脑上出现。帧率不够时会先自动降分辨率。每档的具体参数在 `game/js/gfx.js` 开头的 `G.QUALITY`。

## 目录

```text
game/               游戏本体，部署时只需要这个文件夹
  index.html, style.css
  js/               全部代码，按 index.html 里的顺序加载，共用全局对象 G
  tex/              贴图，_lo 给手机，_hi 给电脑
  geo/              座舱和对手车的几何数据
  poster-*.jpg      选关页的背景图
tools/              离线建模和素材生成脚本，说明见 tools/README.md
tests/              测试脚本，说明见 tests/README.md
docs/screenshots/   截图
package.json        只给工具和测试用
LICENSES.txt        第三方许可全文
```

`game/js/` 里的主要文件：

- `levels.js` 四关的史实、文案和参数；`race.js` 规则、对手和胜负判定
- `physics.js` 自行车模型、魔术公式轮胎、下压力、载荷转移和摩擦圆
- `trackdata.js` `tracks.js` 赛道中心线和赛道几何
- `gfx.js` 画质档、素材加载、HDR 画面管线
- `cockpit.js` 座舱；`world.js` `scenery.js` 赛道场景；`car.js` 对手车；`fx.js` 雨、水雾、面罩水珠
- `view.js` 每帧怎么画，以及镜头动态
- `audio.js` 引擎声实时合成；`hud.js` 触屏、键盘和比赛界面；`gyro.js` 陀螺仪转向
- `main.js` 页面流程、横屏、设置、画质自动选择

## 素材来源与许可

除界面字体从 Google Fonts 加载外，素材都在仓库里，不从外部加载。

- 天空、路面、草地、砾石、混凝土、树、观众、座舱外观、对手车：自己建模，用 Blender（Cycles）离线渲染或用程序生成，没有使用照片和现成模型库。
- 引擎声、风噪和胎噪：用 Web Audio 实时合成，没有录音素材。
- 手套下的手部基础网格：[@webxr-input-profiles/assets](https://www.npmjs.com/package/@webxr-input-profiles/assets) 的 generic-hand，MIT，Copyright (c) 2019 Amazon。手套、袖子和姿势是另做的。
- 赛道中心线：[bacinger/f1-circuits](https://github.com/bacinger/f1-circuits)，MIT，Copyright (c) 2019-2025 Tomislav Bacinger。
- 渲染库：[three.js](https://threejs.org) r149，MIT，Copyright 2010-2023 Three.js Authors。
- 方向盘按钮上的小字用 Inter 字体（SIL OFL 1.1）渲染进贴图，仓库里没有字体文件。
- 界面字体：Noto Sans SC、Saira Condensed，均为 SIL OFL 1.1。

MIT 许可全文见 [LICENSES.txt](LICENSES.txt)。车队标志、赞助商和真实涂装都没有使用，车身配色为原创。

以上许可只针对第三方内容。本项目自己的代码和素材还没有选择开源许可证。
