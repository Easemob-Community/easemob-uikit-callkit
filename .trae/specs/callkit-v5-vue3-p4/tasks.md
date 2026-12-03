# CallKit V5 Vue3 — P4 任务清单

> 依据：`.trae/specs/callkit-v5-vue3-p4/spec.md`
> 规则：逐项完成后立即勾选；未经用户再次确认不生成 tgz、不发布。

## A. 包元数据

- [x] A1. `package.json` 增加 `sideEffects: ["**/*.css"]`
- [x] A2. `package.json` 增加 `build:pack` 脚本（本阶段不执行）
- [x] A3. 核对 `exports` / `files` / `peerDependencies` 与 vite `external` 一致

## B. 测试工程（playground）

- [x] B1. 新增 `playground/vite.config.ts`：版本常量注入 + source/dist 别名 + 5175 strictPort
- [x] B2. `playground/index.html` 增加 mode / vue3 / core 横幅 badge
- [x] B3. `playground/main.ts` 显示真实 mode 与两个版本
- [x] B4. `package.json` 增加 `dev:dist` 脚本

## C. 事件投影测试

- [x] C1. 新增 `src/composables/useCallKitCore.test.ts`
- [x] C2. 覆盖 callerInfo / calleeInfo 写入、时长与结束归零、单聊/群聊媒体分流、callError、detach

## D. 验证

- [x] D1. `vue-tsc --noEmit --skipLibCheck` 0 报错
- [x] D2. v5 `vitest run` 全绿（含新增用例）
- [x] D3. `vite build` 成功
- [x] D4. core-v5 `vitest run` 不回归（≥149）
- [x] D5. dist 产物检查：`index.js` / `index.d.ts` / `style.css`，版本字面量正确，无测试文件
- [x] D6. playground 启动冒烟（source 与 dist 各一次，确认端口与版本）

## E. 明确不做

- [x] E1. 未修改 `packages/callkit-core-v5`
- [x] E2. 未修改 `packages/callkit-vue3` / `test/`
- [x] E3. 未生成 tgz / 未发布
- [x] E4. 未 commit / push
