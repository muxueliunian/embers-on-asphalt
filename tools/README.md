# 离线工具

这些脚本用来生成 `game/tex/` 和 `game/geo/` 里的素材。只玩游戏或改玩法的话用不到。

它们是在 Linux 上写的，没有在 Windows 上试过，Windows 建议在 WSL 里跑。

## 准备

- Python：`bpy`（Blender 的 Python 包）、`numpy`、`scipy`、`numba`、`Pillow`、`OpenEXR`、`fonttools`、`fast-simplification`
- Node.js：在仓库根目录运行 `npm install`。会装上 `sky.js` 用的 WebGL 2，以及手部网格和 Inter 字体的来源包
- 所有命令都在 `tools/blender/` 里运行。中间产物写到 `tools/blender/out/`，已被 `.gitignore` 忽略

```bash
cd tools/blender
mkdir -p out/geo out/tex
python fonts.py        # 从 npm 包取出 Inter 字体，给方向盘小字用
```

可以用环境变量改位置：

| 变量 | 作用 | 默认值 |
| --- | --- | --- |
| `GAME_DIR` | `pack.py`、`skid.py`、`sub.py` 写入的游戏目录 | 仓库里的 `game/` |
| `PYTHON` | `.sh` 脚本用的 Python | `python3` |
| `HAND_DIR` | 手部网格 `left.glb`、`right.glb` 所在目录 | `node_modules/@webxr-input-profiles/assets/dist/profiles/generic-hand` |
| `INTER_DIR` | `inter_*.woff.js` 所在目录 | `node_modules/@pmndrs/assets/fonts` |

## 脚本

关卡代号：`br08`、`gb20`、`br16`、`ad21`。车型年代：`2008`、`2016`、`2020`、`2021`。

**天空**（先跑，座舱和对手车的光照要用）

- `noise3.py`：生成云用的三维噪声 `noise.bin`
- `sky.js 预设 8192 1536`：大气散射和体积云，预设为 `sun20`、`rain08`、`rain16`、`night21`
- `skyfin.py [预设]`：转成游戏用的 WebP 和烘焙用的环境图；`skyv.py` 看效果

**路面和植被**

- `asph.py`：柏油、混凝土、砾石等可平铺贴图
- `veg.py 种类 种子 采样数`：树、草；`allveg.sh` 一次渲染全部树
- `vegfin.py`、`vegpack.py`：把渲染结果打包成贴图；`vegm.py` 看效果

**选关页标题**

- `skid.py`：标题下的胎痕，直接写进 `game/tex/skid.webp`

**座舱和车**

- `lib.py`、`tub.py`、`wheel.py`、`wheel2.py`、`prints.py`：公共函数、单体壳、方向盘、面板印刷
- `hand.py`、`glove.py`、`poses.py`、`posew.py`：手部网格、手套、握姿
- `scene.py 关卡`：组装整套座舱并出预览图；`t_glove.py` 只看手套
- `car.py 年代`：对手车几何，对应 `game/geo/car_*.json`
- `handasset.py br08,gb20,br16,ad21 1024`：手套贴图和 UV，先跑一次
- `asset.py 关卡`：座舱几何和方向盘印刷贴图，电脑档与手机档；`runall.sh` 一次跑四关
- `lo.py 关卡...`：由电脑档几何重新生成手机档 `cp_*_lo.json`
- `detail.py`：九层可平铺细节贴图
- `pack.py`：把上面几个的产物写进 `game/`

**前悬挂、后视镜、座舱内饰**（`tools/cockpit/`，不需要 Blender）

只用 `numpy` 和一个 C 编译器（`cc`、gcc 或 clang；Windows 建议在 WSL 里跑）。在 `tools/cockpit/` 里运行：

```bash
python3 build.py            # 四关都做，直接改 game/geo/cp_*.json；也可以只写关卡代号
python3 build.py --check    # 只检查各种行程和转角下，杆件到轮胎和轮辋的间隙
```

- `parts.py`：各年代的硬点和零件，开头写了参考资料；`mesh.py`：建模小工具
- `build.py c26`：2026 座舱 `cp_c26_*`，从 `cp_ad21_*` 起步，换掉前悬挂、车鼻、前翼、刹车风道和后视镜，所以要先有 2021 年那一关的文件
- `car26.py`：2026 对手车 `car_2026.json`，全部用算式建模。前后翼的活动襟翼单独成组，直道模式时绕铰链转动
- `link.py`：连杆解算，和 `cockpit.js` 的 `SuspLink` 是同一套算式；`ray.c`：遮蔽和可见性

手机档的手和袖子也在这一步换成电脑档的网格，所以要先有同一关的 `_hi` 文件。

它要在 `pack.py` 之后跑，因为 `pack.py` 会写回旧的悬挂和后视镜。同一份几何可以重复运行。改了头枕这类大件的外形，要先重新 `pack.py`，或取回 `git checkout cbef544 -- game/geo`，再跑一次。

**进站人员和看台观众**（`tools/people/`，不需要 Blender）

只用一个 C 编译器、`numpy` 和 `Pillow`。在 `tools/people/` 里运行，中间产物放在自己指定的空目录：

```bash
mkdir -p /tmp/people
gcc -O3 -march=native -ffast-math crew.c -o /tmp/people/crew -lm -lpthread
/tmp/people/crew /tmp/people && python3 pack_crew.py /tmp/people ../../game      # 约 15 秒
gcc -O3 -march=native -ffast-math crowd.c -o /tmp/people/crowd -lm -lpthread
/tmp/people/crowd /tmp/people && python3 pack_crowd.py /tmp/people ../../game
```

- `crew.c`：进站人员。先做身体，套上赛服做布料模拟，再把褶皱、头盔、手套和鞋烘到三档低面数网格上，写进 `geo/crew.json` 和 `tex/crew_*.webp`。骨架顺序和 `people.js` 一致，改一处要改两处
- `crowd.c`：看台观众，每人三个朝向的小图。体型、姿势、衣着写在 `crowd_list.h`，写进 `geo/crowd.json` 和 `tex/crowd_*.webp`
- `body.h`：两者共用的数学和人体公式

**旧座舱，已不用**

`geo.py`、`plate.py`、`platefin.py`、`allplates.sh`：早期固定视角的烘焙座舱，产物已从 `game/` 删掉，只留作参考。

除 `pack.py` 和 `skid.py` 外，产物都要自己从 `out/` 复制到 `game/`。

`tools/images/` 是三个小工具：`crop.py` 裁剪放大，`mont.py` 拼图，`sub.py` 批量替换游戏源码里的文字。

## shade：车底阴影图

`node tools/shade/bake.js` 按 `game/geo/car_*.json` 的外形重算 `game/tex/shade_*.png`，默认每点 256 条光线，约一分半钟。改了对手车外形或轮距后要重跑。只需要根目录 `npm install`。
