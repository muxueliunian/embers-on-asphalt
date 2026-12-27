# 对手和碰撞怎么做的

## 起步和首圈对照的真实数据

FIA 每场比赛公布 Race History Chart，里面有每一圈结束时各车落后领头的时间。下面取第 1 圈结束时第 2 到第 12 名的平均值，和短赛的 12 辆车比较。

| 比赛 | 第 2 名 | 第 6 名 | 第 12 名 | 第 2 到 12 名平均 |
| --- | --- | --- | --- | --- |
| [2024 西班牙](https://fia.com/sites/default/files/2024_10_esp_f1_r0_timing_racehistorychart_v01_1.pdf) | 0.6 | 3.5 | 6.6 | 3.8 |
| [2024 英国](https://www.fia.com/sites/default/files/2024_12_gbr_f1_r0_timing_racehistorychart_v01.pdf) | 0.8 | 3.5 | 6.4 | 3.6 |
| [2025 阿布扎比](https://www.fia.com/sites/default/files/2025_24_uae_f1_r0_timing_racehistorychart_v01.pdf) | 1.2 | 3.8 | 6.7 | 4.3 |
| [2026 英国](https://www.fia.com/sites/default/files/2026_09_gbr_f1_r0_timing_racehistorychart_v01.pdf) | 0.6 | 3.0 | 8.8 | 4.6 |

单位是秒。其他依据：

- 发车格前后差 8 米，灯灭后平均约 0.2 秒起步（[Formula1.com](https://www.formula1.com/en/latest/article/rapid-decisions-driver-skills-and-intricate-procedures-why-race-starts-are.3uziERC5iPE5EYOPRmerXU)）。
- 2022、2023 两个赛季 44 场里有 36 场在首圈出过事故，六成多发生在前两个弯（[达特茅斯体育分析](https://sites.dartmouth.edu/sportsanalytics/2024/01/30/lights-out-and-away-we-go-how-race-factors-and-track-conditions-impact-first-lap-incidents-in-formula-1)）。

所以一号弯前会挤，而且常有碰撞，这是真的；但车不会叠在一起，出了头几个弯就该拉成一串。没有找到公开的一号弯通过时间，一号弯首尾 2 到 3 秒这个目标是按车长、弯速和两三辆并排推算的。

## 对手（`brain.js`）

对手在赛道坐标里运动：里程、横向位置、两个方向的速度，加上车头偏航。

- **跟车**：按前车速度、距离和自己此刻的制动力算安全速度。速度越低刹得越慢，所以会提前刹，不会一头扎上去。
- **起步**：反应、起步好坏、偏爱内线还是外线因人而异。到一号弯前各自挑最空的一条线，前面的人越多刹得越早。
- **进攻**：够近、够快、前面有重刹区才动手，优先内线。到刹车点还没并排就收手，过几秒再试。
- **防守**：直道上后车贴近时往内线让半条车道，一条直道只动一次。
- **并排**：给对方留一个车位。落后半个车位的人撑一会儿就收油，进攻欲强的多撑一个弯。
- **失误**：偶尔刹晚跑大，身后有人和路面湿的时候更容易。
- **绕开**：前面有车打转或停住，直接找空当过去。

单圈的四个历史关卡仍按当年的用时走，只共用跟车、横移和被撞后的反应。

## 碰撞（`contact.js`）

每辆车是一个有质量、转动惯量和朝向的矩形，接触时在接触点上算冲量。

- 弹性系数 0.16，车身摩擦 0.28。轮胎碰轮胎时摩擦 0.75，会互相咬住带偏。
- 点到后轮一带，后轴会有一小会儿抓不住地，在弯里很容易横着滑出去。
- 对手失控后由前后轴的侧偏力决定怎么滑，车手会反打方向。救不回来就锁死四轮，停下后等身后没车再掉头归队。撞坏的车会变慢，坏得重就进站修。
- 护墙按四个角算。斜着蹭会被带正，正着撞会停住。
- 追尾的责任算后车，并排时算往对方身上靠的那辆。只有责任在你的重撞才计入罚时。
- 有驾驶辅助时，玩家被撞后的横摆会打折扣：标准八折，新手六折。

系数是按手感和常见范围定的，没有实测数据。

## 检查

`tests/logic/contact.js` 检查各种撞法，`tests/logic/field.js` 检查首圈的间距、重叠和卡死。
