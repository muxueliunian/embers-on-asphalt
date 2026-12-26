# 离线工具

这些脚本用来生成 `game/tex/` 和 `game/geo/` 里的素材。只玩游戏或改玩法的话用不到。

它们是在 Linux 上写的，没有在 Windows 上试过，Windows 建议在 WSL 里跑。

## 准备

- Python：`bpy`（Blender 的 Python 包）、`numpy`、`scipy`、`numba`、`Pillow`、`OpenEXR`、`fonttools`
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
| `GAME_DIR` | `pack.py`、`sub.py` 写入的游戏目录 | 仓库里的 `game/` |
| `PYTHON` | `.sh` 脚本用的 Python | `python3` |
| `HAND_DIR` | 手部网格 `left.glb`、`right.glb` 所在目录 | `node_modules/@webxr-input-profiles/assets/dist/profiles/generic-hand` |
| `INTER_DIR` | `inter_*.woff.js` 所在目录 | `node_modules/@pmndrs/assets/fonts` |

## 注意：座舱脚本比游戏新

`tools/blender/` 里已经有下一版座舱的改动。`game/` 里的座舱是用较早的脚本状态生成的，所以现在重新跑 `geo.py`、`plate.py`，结果会和当前版本不一样。

标了“下一版”的脚本，产物是给新的实时材质座舱用的，当前 `game/js/cockpit.js` 不会读取。

## 脚本

关卡代号：`br08`、`gb20`、`br16`、`ad21`。车型年代：`2008`、`2016`、`2020`、`2021`。

**天空**（先跑，座舱和对手车的光照要用）

- `noise3.py`：生成云用的三维噪声 `noise.bin`
- `sky.js 预设 8192 1536`：大气散射和体积云，预设为 `sun20`、`rain08`、`rain16`、`night21`
- `skyfin.py [预设]`：转成游戏用的 WebP 和烘焙用的环境图；`skyv.py` 看效果

**路面和植被**

- `asph.py`：柏油、混凝土、砾石等可平铺贴图
- `veg.py 种类 种子 采样数`：树、草；`allveg.sh` 一次渲染全部树
- `crowd.py dry|wet 编号 采样数`：看台观众
- `vegfin.py`、`vegpack.py`：把渲染结果打包成贴图；`vegm.py` 看效果

**座舱和车**

- `lib.py`、`tub.py`、`wheel.py`、`wheel2.py`、`prints.py`：公共函数、单体壳、方向盘、面板印刷
- `hand.py`、`glove.py`、`poses.py`、`posew.py`：手部网格、手套、握姿
- `scene.py 关卡`：组装整套座舱并出预览图；`t_glove.py` 只看手套
- `car.py 年代`：对手车几何，对应 `game/geo/car_*.json`
- `geo.py 关卡`：座舱几何，对应 `game/geo/cp_*.json`
- `plate.py 关卡 tub|wheel 缩放 采样数`：渲染座舱贴片；`allplates.sh 缩放 采样数` 一次全跑
- `platefin.py`：把贴片转成 `game/tex/*_tub_*`、`*_wheel_*`

**下一版座舱**

- `asset.py 关卡`（`runall.sh` 一次全跑）、`handasset.py 关卡 尺寸`、`detail.py`
- `pack.py`：把上面三个的产物写进 `game/`

除 `pack.py` 外，产物都要自己从 `out/` 复制到 `game/`。

`tools/images/` 是三个小工具：`crop.py` 裁剪放大，`mont.py` 拼图，`sub.py` 批量替换游戏源码里的文字。
