# Context

将已生成的 `em-agora-rtc-uts-x.zip` 安装到 `/Users/xuefei/easemob/easemob-agora-rtc-UniappX-demo`，并把该目录整理为可独立提交 DCloud 插件市场的 uni-app x 插件。旧 `em-agora-rtc-uts` 已上架且继续服务 uni-app nvue，因此本项目需完整替换旧目录，避免两个插件重复引入 Agora 原生依赖。

## 实施步骤

1. **安装并迁移插件**
   - 将目标项目现有 `uni_modules/em-agora-rtc-uts` 移到项目外作为备份。
   - 把 `/Users/xuefei/easemob/easemob-agora-UniApp-demo/release/em-agora-rtc-uts-x.zip` 解压到目标项目 `uni_modules`，确保最终路径为 `uni_modules/em-agora-rtc-uts-x/package.json`。
   - 确认新包不包含 Android/iOS 的兼容模式 `index.vue`，且项目中不再同时存在旧 Agora 插件。

2. **迁移 Demo**
   - 修改 `pages/rtc-demo/rtc-demo.uvue` 的模块导入为 `@/uni_modules/em-agora-rtc-uts-x`，保留现有 UTS API、组件和通话逻辑。
   - 将页面预填的测试 App ID 改为空字符串，避免公开发布时携带项目配置。
   - 不修改已正确开启 Vapor 的 `manifest.json`，也不改 `pages.json` 和无关业务代码。

3. **整理独立 x 插件发布内容**
   - 更新新插件 `package.json`：保留新 ID、`vapor=√` 和仅 uni-app x 的平台声明，统一 HBuilderX/uni-app x 版本要求，补充关键词，并移除已不存在的本地日志隐私说明。
   - 删除仅供旧 uni-app JS Facade/Session 使用的 `index.js`、`session*`、`rtc-call-session.*`、`rtc-logger.js`、`rtc-constants.js`、`rtc-errors.js`，避免发布包暴露不可用入口。
   - 重写现有 `index.d.ts`，使其声明真实导出的回调式 UTS API、入房/权限类型和事件回调，而不是旧 Promise Facade。
   - 重写现有 `readme.md` 为纯 uni-app x 文档：安装路径、UTS 直连示例、`agora-video-view` 属性和方法、事件、权限、自定义基座、默认 960×540/24 fps/Adaptive 配置，以及禁止与旧插件同装。
   - 重写现有 `changelog.md` 为新插件首个独立版本，删除旧 nvue 能力和重复条目。

4. **生成最终发布包**
   - 从整理后的目标插件目录重新生成目标项目 `release/em-agora-rtc-uts-x.zip`，ZIP 仅包含一个顶层 `em-agora-rtc-uts-x/` 目录，不包含 Demo 页面、缓存或旧插件。

## 验证

- 静态检查：源码无旧模块导入；新插件无平台 `index.vue`；目录名、插件 ID、文档导入路径一致；`package.json` 可解析；旧 Agora 原生依赖目录已移出项目。
- 使用 `unzip -t` 和归档列表检查最终 ZIP 的完整性、目录结构及排除项。
- 在 HBuilderX 中清理编译缓存，分别验证 Android/iOS 自定义基座和 Vapor 构建；确认不再出现“蒸汽模式不支持 uni-app 兼容模式组件”。
- 真机验证权限、入退房、本地/远端画面、麦克风、摄像头切换和扬声器；该步骤需要用户在 HBuilderX 与设备上完成。
