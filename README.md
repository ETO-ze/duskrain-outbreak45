# 网页生化危机---最后45秒

![DUSKRAIN 最后45秒](game/assets/keyart.webp)

[在 B 站玩正式版](https://www.bilibili.com/toy/duskrain45/index.html) · [玩法代码](src/scripts/toy/drill/) · [项目署名](THIRD-PARTY-NOTICES.md)

DUSKRAIN 的独立变异模式。对战由一名玩家和 11 名人机参加，先赢 7 局的阵营获胜。终极变异和变异进化在最后 45 秒进入决战，幸存者可以选择近战或远程英雄，母体可以进化。经典感染和单人跑图也可从大厅进入。

## 直接运行

安装 Node.js 22.12 或 24 LTS。Windows 可双击 `启动游戏.cmd`。其他系统在仓库根目录运行以下命令，打开终端里显示的本机地址。

```sh
npm start
```

本机服务只监听 `127.0.0.1`，默认使用 37215 端口。对局结束后按 Ctrl+C 退出。游戏资源都在仓库中，直接玩无需下载 npm 依赖。浏览器需要支持 WebGL 2。请通过本机服务打开，直接双击 HTML 会触发浏览器对模块和本地资源的限制。

键鼠用 WASD 移动、空格跳跃、左键攻击、右键副攻击、R 换弹、G 技能、E 互动、B 背包、Esc 打开菜单。无法锁定鼠标时，按住 Alt 可以把指针移回中心。手机用左侧摇杆移动，右侧滑动转向。设置里可以调整触控按键位置。

**本地与 B 站的区别**　对局和人机均在本机运行。进度保存在当前浏览器。准星码和触控布局码导入需要 [B 站输入检测 SDK](https://www.bilibili.com/toy/publish/sdk#api-checkinputsafety) 通过。本机环境没有平台接口，代码导入会停用，手动调节仍可使用。

## 地图

| 地图 | 地图 | 地图 |
| --- | --- | --- |
| 77号研究所 | 山谷矿区 | 游乐场 |
| 失重山谷 · 低重力 | 生化实验室 | 变异工地 · 升降台 |
| 死亡沙漠 | 死亡基地 | 古城遗迹 |
| 死亡工厂 | 圣诞游乐场 | 风洞训练室 · 风口 |

## 修改和构建

```sh
npm ci
npm run build
npm run verify:build
npm run preview
```

| 目录 | 内容 |
| --- | --- |
| [game](game/) | 可直接运行的正式版 v172496，内含角色、地图、音效和武器。静态资源同时用作新构建的输入 |
| [src/scripts/toy/siege-local/toy](src/scripts/toy/siege-local/toy/) | 大厅、选图、设置与官方 SDK 接口 |
| [src/scripts/toy/drill](src/scripts/toy/drill/) | 对战模拟、感染与进化、武器、人机协防和地图适配 |
| [src/client](src/client/) 和 [src/shared](src/shared/) | 渲染、操作、触屏编辑器和共用计算 |
| [src/catalog](src/catalog/) | 对应此版的装备索引、地图分片和资源校验值 |
| [tools](tools/) 和 [tests](tests/) | 构建、打包、离线服务、玩法测试和浏览器测试 |

源码已经按独立版需要裁剪，含构建时生成的装备和资源清单。构建读取 `game/assets/` 中的固定资源，重新编译 `src/` 并写入 `dist/` 和 `dist.json`，无需原 CS 工程、私人服务器或原始素材包。改完代码请用 `npm run preview` 运行新版本。`npm start` 始终打开仓库内的正式版。

## 检查与打包

```sh
npm run verify
npm test
npm run test:browser
python tools/package.py dist outbreak45.zip
```

- `verify` 检查正式版的完整清单、地图、角色分片和输入检测接口。`verify:build` 检查新构建并报告是否与正式版一致。
- `npm test` 覆盖母体选择、英雄决战、赛制结算、经验和人机行为。
- 浏览器测试需先构建并安装 Chrome。它使用本机文件模拟容器和平台接口，逐图进场并检查输入检测。结果保存在 `.qa/`。
- 打包使用 Python 3.10 或更新版本的标准库。脚本核对内容、相对路径和体积，只写入尚不存在的目标文件。ZIP 根目录会直接包含 `index.html`。若只想导出过审版，把参数 `dist` 换为 `game` 即可。

## 版本与素材

本项目起点是 2026 年 12 月 31 日公开的 B 站 Toy **v172496**。正式包包含 105 个文件，解压后 49,957,901 字节，ZIP 为 48,671,792 字节。原 ZIP 的 SHA-256 为 `f5290d5c8503ed329ba168d661974b02ce4c5db5e8323a9906868cd5485943e3`。其他环境的压缩库可能产生不同的 ZIP 字节，可先以 [game.json](game.json) 核对解压后的文件。

本仓库只包含生化独立游戏及其开发所需内容。CS 合并版、原始地图包、宣传片和线上凭据不在本仓库。第三方代码与素材的出处及使用范围见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
