# 第三方组件与素材说明

《网页生化危机---最后45秒》是 DUSKRAIN 变异模式的独立网页版本。项目沿用了 `dust2-web` 的代码，原作者为 the dust2-web contributors。原代码的 [MIT 许可及版权声明](licenses/dust2-web-MIT.txt) 随仓库保留。游戏素材和第三方服务各自的权利归属见下文。

## 运行时组件

| 组件 | 在游戏中的用途 | 许可及署名 |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) 0.185.1 | 3D 渲染、glTF 加载、几何体及骨骼工具 | [MIT · three.js authors](game/assets/three-License.txt) |
| [fflate](https://github.com/101arrowz/fflate) 0.8.2 | 随 Three.js 附带的压缩数据解码模块 | [MIT · Arjun Barrett](licenses/fflate-MIT.txt) |
| [fzstd](https://github.com/101arrowz/fzstd) 0.1.1 | 解压 Zstandard 资源分片 | [MIT · Arjun Barrett](game/assets/fzstd-License.txt) |
| [csgo-sharecode](https://github.com/akiver/csgo-sharecode) 7.0.1 | 解析准星分享代码 | [MIT · AkiVer](licenses/csgo-sharecode-MIT.txt) |

资源包另保留上游项目附带的 [Ian Lucas 版权声明](game/assets/Ian-Lucas-License.txt)。构建工具 Vite 和浏览器测试工具 Playwright 的许可随各自的软件包提供。

## 游戏素材

- **变异地图和角色**来自项目方提供的地图包及已有的变异资源。独立版沿用部分原场景结构、角色模型和动作，并针对网页端重绘部分材质、处理光照、调整碰撞和人机路线。原始素材的权利归各自权利人所有。
- **Counter-Strike 2 相关素材**包括武器、第一人称手臂、部分角色、动画、图标、贴图和枪声。相关权利归 Valve 及相应的原作者所有。本项目为独立制作，未获 Valve 官方背书。
- **脚步采样**沿用上游项目标注的 [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds)，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。

代码的 MIT 许可不授予第三方游戏素材、商标或品牌的使用权。对外分发原始素材、打包资源或含这些内容的作品前，请分别核实使用和分发权限。

## 平台服务

在哔哩哔哩 Toy 页面运行时，游戏按需加载平台提供的 [Toy SDK](https://www.bilibili.com/toy/publish/sdk)，用于适配屏幕安全区域、全屏显示及检测玩家提交的准星代码和触控布局代码。SDK 由平台托管。
