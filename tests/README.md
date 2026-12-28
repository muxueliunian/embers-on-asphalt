# 测试脚本

默认测试仓库里的 `game/`，截图写到 `tests/out/`。可以用环境变量 `GAME_DIR`、`OUT_DIR`、`CJK_FONT`（中文字体文件）改位置。

## logic：不需要安装依赖

有 Node.js 就能跑，Windows 也可以。只跑物理和规则，不出画面。

```powershell
npm test                          # 先查分层和内容，四关用自动驾驶跑完，再查碰撞、首圈车群、帧率调节、难度、排位赛、赛季和存档
node tests/logic/arch.js          # 分层检查：有没有越层引用、规则里有没有用 Math.random、写死的代号有没有变多
node tests/logic/content.js       # 内容检查：赛道和关卡的字段、引用、素材齐不齐，加了内容先跑它
node tests/logic/contact.js       # 各种撞法：动量、打转、归队、护墙，加 -v 看过程
node tests/logic/field.js         # 一号弯和首圈末的间距、对手有没有重叠或卡住
node tests/logic/pace.js          # 帧率调节：显卡慢、处理器慢、偶尔卡顿、高刷新率各种情况
node tests/logic/diff.js          # 四档难度：配置没配错，九关里一档比一档难，“进阶”能赢
node tests/logic/diffui.js        # 难度在设置、比赛、结算和最好成绩里对不对，不画画面
node tests/logic/quali.js         # 排位赛规则，每个赛季各查一遍：晋级、补跑、作废、跳过、种子，各难度下三种水平的名次，加 -v 看每一场
node tests/logic/qualidrive.js    # 用触屏、陀螺仪、键盘、手柄事件各把一场排位赛从头开到尾
node tests/logic/season.js        # 赛季规则：积分、同分、没完赛、发车顺序，再用自动驾驶跑完一整季，每站都排位
node tests/logic/seasonrun.js     # 一站接一站跑完最新的赛季，看难度：胜场、名次、年度排名。参数：难度编号 水平 种子 off（关掉正赛的迁就）
node tests/logic/season22.js      # 22 辆车的赛季跑完一整季：排位、发车、维修区里有没有叠车或堵死。参数：难度编号 水平 种子 赛季代号
node tests/logic/save.js          # 存档：旧格式升级（save-v1.json 是第 1 版的代码真跑出来的）、坏文件、备份和换回、自动更新文件
node tests/logic/seasonui.js      # 赛季和存档的页面流程：手机点按、键盘、手柄、12 辆车的旧赛季、Chrome 的自动更新文件
node tests/logic/sim2.js br08     # 各档难度在不同水平下的胜负
node tests/logic/human.js br08    # 模拟有反应延迟和抖动的手机玩家
node tests/logic/sprint.js         # 多圈比赛：每条短赛、两场变天、2026 两关，规则不对会以失败退出
node tests/logic/sprint.js br26 1 .85  # 只跑一场：关卡 辅助 水平 圈数 天气 种子
node tests/logic/sprinthuman.js sp_int # 模拟手机玩家跑多圈，关卡 天气 圈数
node tests/logic/aud.js           # 引擎合成声的频谱和接缝
```

`t2.js`、`t3.js`、`t4.js` 是调物理时用的单项检查。`t1.js` 画赛道图，需要先 `npm install`。

`arch.js`、`content.js`、`sprint.js`、`contact.js`、`field.js`、`pace.js`、`diff.js`、`diffui.js`、`quali.js`、`qualidrive.js`、`season.js`、`season22.js`、`save.js` 和 `seasonui.js` 不对就以失败退出，其余脚本只打印数据。

## same：整理代码前后是不是完全一样

不需要安装依赖，要在 git 仓库里跑。把旧提交和当前目录各跑一遍，逐段比对，第一处不同会打印出来。

```powershell
npm run same                           # 和最近一次提交比，约 4 分钟
npm run same -- origin/main            # 和指定提交比
npm run same -- --quick                # 只跑一小部分，约半分钟
npm run same -- --sim                  # 只比规则；--page 只比画面和页面；--only=br16 只跑名字里有 br16 的
```

比的是：每一步的全部比赛状态和赛道几何；页面文字；发给显卡的每条指令、数据和着色器源码；比赛界面的每次绘制；声音的每次调用。画面部分用假的 WebGL 记录指令，所以不受显卡影响，也不会真的画出来。

- 改玩法或画面时本来就会不同，这时用它确认别的地方没跟着变。
- 只比跑到的情况。九关都跑到结算，另外有乱开乱撞、变天、暂停、换画质，但陀螺仪、手柄和触屏手势没有覆盖。
- 着色器只比源码，不检查能不能编译，那要用下面的 render。

## subpath.py：子路径检查

只用 Python 自带的库。把 `game/` 放在 `/embers-on-asphalt/` 下，逐个读取页面、贴图和几何，确认部署到子路径时都能找到。

```powershell
py tests/subpath.py
```

## render：无界面渲染

用 headless-gl（WebGL 2）和 jsdom 跑同一份游戏代码。先在仓库根目录 `npm install`，Linux 上还需要 `xvfb` 和文泉驿正黑字体。没有在 Windows 上试过，建议用 WSL。

```bash
tests/render/run.sh app.js br08 pl win 1 5,20    # 整个页面流程，关卡 设备 方式 难度编号 截图时刻
tests/render/run.sh shot.js ad21 10,30 1280 600 2 # 自动驾驶到指定时刻截图
tests/render/run.sh prof.js sp_int 4 3 1280 600    # 各部分的绘制次数和三角形数，关卡 档位 比赛秒数 宽 高
tests/render/run.sh people.js sp_int 3 1280 720 s0.3,s1.2,g0.2  # 进站人员和看台：停稳后、绿灯后的时刻，用法写在文件开头
tests/render/run.sh crew.js sp_int 3 1             # 进站的人有没有互相穿过去，最后的 1 是对手车队，不写就查自己的
tests/render/run.sh hitch.js sp_int 2 70           # 开跑后有没有临时编译或上传造成的顿挫
python tests/render/layout.py                     # 近似查看界面排版，需要 weasyprint 和 pdftoppm
```

`app.js` 没装 jsdom 时改用自带的 `minidom.js`。可以用环境变量模拟手柄：`PADK=xbox` 或 `PADK=ps`；短赛用 `LAPS`、`SKY=rain`、`TY=S` 选圈数、天气和起步胎；`SNAP=lights,req,box,go` 在起跑灯、请求进站、换胎、绿灯时截图。多圈关卡由 `bot.js` 开车，进站通过真实的触屏、按键或手柄事件。

`sprint.js 关卡 档位 宽 高 时刻或状态` 给多圈比赛截图，能用的状态写在文件开头。

设备：`pp` 手机竖拿，`pl` 手机横拿，`pc` 电脑。方式：`win`、`idle`、`crash`。`states.js 关卡 档位 宽 高 名称` 按状态截图（静止、直线、重刹、转向、路肩、跟车、并排、撕膜、换挡），`full.js 关卡 档位 宽 高 [每几帧画一次]` 用自动驾驶跑完整关并抽帧渲染，着色器报错、GL 错误、全黑帧或连杆算坏都会以失败退出，并打印头部位移的最大值。`prof.js` 和 `tri.js` 统计绘制次数和三角形数量，`dbg.js`、`dbg2.js` 单独看雨和水雾。`keys.js` 导出按键图，`svgt.js` 把它画成图片检查。

渲染测试不等于真实浏览器，也测不出真机帧率。

## legacy：第一版留下的脚本

针对早期的 WebGL 1 版本，引用的 `tex.js`、`carmodel.js`、`cockpitview.js` 已经不在游戏里，现在跑不通，只留作参考。
