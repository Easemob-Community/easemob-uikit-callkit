#!/usr/bin/env node

/**
 * V5 独立发布入口。
 *
 * 默认仅执行 npm publish --dry-run；只有显式传 --publish 才真正发布。
 * pnpm pack 负责改写 workspace 依赖，npm publish 负责浏览器 2FA。
 * 不创建 git tag，不推送远端。
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const npmRegistry = 'https://registry.npmjs.org'
const packages = [
  { dir: 'packages/callkit-core-v5', short: 'core-v5' },
  { dir: 'packages/callkit-v5-vue3', short: 'vue3-v5' },
]
const args = process.argv.slice(2)
const shouldPublish = args.includes('--publish')
const dryRun = !shouldPublish
const help = args.includes('--help') || args.includes('-h')

if (help) {
  console.log(`
V5 发布脚本

用法:
  node scripts/publish-v5.mjs                    # 默认 dry-run，不发布
  node scripts/publish-v5.mjs --only vue3-v5     # 只演练 Vue3 V5
  node scripts/publish-v5.mjs --from vue3-v5     # 从指定包开始按拓扑序演练
  node scripts/publish-v5.mjs --publish          # 实际发布到 npm（需要用户 TTY）

参数:
  --only <包>     只处理指定包，可逗号分隔；短名：core-v5、vue3-v5
  --from <包>     从指定包开始按拓扑顺序处理
  --dry-run       显式演练，不能与 --publish 同用
  --publish       正式发布，npm CLI 会启动浏览器 2FA

流程:
  1. 执行 V5 关联包测试、类型检查和统一构建
  2. 跳过 npm 已存在的版本
  3. 用 pnpm pack 生成已改写 workspace 依赖的临时 tgz
  4. 校验产物 manifest，再按 Core V5 -> Vue3 V5 顺序执行 npm publish
  5. 正式发布后回读 npm latest，确认指向目标版本

不会改写源 package.json，不会创建 git tag，也不会执行 git push。
`)
  process.exit(0)
}

function fail(message) {
  console.error(`[publish:v5] ✗ ${message}`)
  process.exit(1)
}

function readFlagValue(flag) {
  const index = args.indexOf(flag)
  if (index < 0) return ''
  const value = args[index + 1]
  if (!value || value.startsWith('--')) fail(`${flag} 需要一个包名`)
  return value
}

const only = readFlagValue('--only')
const from = readFlagValue('--from')
const flagsWithValues = new Set(['--only', '--from'])
const booleanFlags = new Set(['--publish', '--dry-run', '--help', '-h'])
for (let index = 0; index < args.length; index++) {
  const arg = args[index]
  if (flagsWithValues.has(arg)) {
    index++
  } else if (!booleanFlags.has(arg)) {
    fail(`未知参数: ${arg}`)
  }
}
if (shouldPublish && args.includes('--dry-run')) fail('--publish 与 --dry-run 不能同时使用')
if (only && from) fail('--only 与 --from 不能同时使用')

function run(command, commandArgs) {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}`)
  const result = spawnSync(command, commandArgs, { cwd: root, stdio: 'inherit', shell: false })
  if (result.status !== 0) fail(`${command} ${commandArgs.join(' ')} 退出码 ${result.status ?? 'unknown'}`)
  return result
}

function runCapture(command, commandArgs) {
  return spawnSync(command, commandArgs, { cwd: root, encoding: 'utf8', shell: false })
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function assertVersion(manifest) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version || '')) {
    fail(`${manifest.name} 的 version 无效: ${manifest.version || '(空)'}`)
  }
}

const packageEntries = packages.map((entry) => {
  const manifest = readJson(path.join(root, entry.dir, 'package.json'))
  assertVersion(manifest)
  return { ...entry, name: manifest.name, version: manifest.version }
})

let selected = packageEntries
if (only) {
  const names = only.split(',').map((name) => name.trim()).filter(Boolean)
  selected = selected.filter((pkg) => names.includes(pkg.short) || names.includes(pkg.dir) || names.includes(pkg.name))
  if (selected.length !== names.length) {
    fail(`--only 存在未匹配包：${only}（可选：${packages.map((pkg) => pkg.short).join(', ')}）`)
  }
} else if (from) {
  const index = selected.findIndex((pkg) => pkg.short === from || pkg.dir === from || pkg.name === from)
  if (index < 0) fail(`--from 未匹配到任何包：${from}`)
  selected = selected.slice(index)
}

console.log('=====================================')
console.log('准备发布 V5 scoped CallKit 包')
console.log('=====================================')
console.log(`  模式: ${shouldPublish ? '正式发布（浏览器 2FA）' : 'dry-run（不会发布）'}`)
console.log(`  Registry: ${npmRegistry}`)
console.log(`  待处理包: ${selected.map((pkg) => `${pkg.name}@${pkg.version}`).join(' → ')}`)
console.log('  Git: 不改 manifest，不打 tag，不推送')
console.log('=====================================')

const whoami = runCapture('npm', ['whoami', '--registry', npmRegistry])
if (whoami.status === 0) {
  console.log(`[publish:v5] ✓ npm 已登录：${whoami.stdout.trim()}`)
} else if (shouldPublish) {
  fail(`未登录 npm 官方源，请先执行 npm login --registry ${npmRegistry}`)
} else {
  console.log('[publish:v5] ! npm 未登录，dry-run 可继续')
}

run(process.execPath, ['scripts/build-v5.mjs'])

const packDir = mkdtempSync(path.join(tmpdir(), 'easemob-callkit-v5-publish-'))
let done = 0
let skipped = 0

try {
  for (const pkg of selected) {
    console.log(`\n[publish:v5] ── ${pkg.name}@${pkg.version} ──`)

    const view = runCapture('npm', ['view', `${pkg.name}@${pkg.version}`, 'version', '--registry', npmRegistry])
    if (view.status === 0 && view.stdout.trim()) {
      console.log(`[publish:v5] ↷ registry 已存在，跳过`)
      skipped++
      continue
    }

    run('pnpm', ['--dir', pkg.dir, 'pack', '--pack-destination', packDir])
    const tgzName = readdirSync(packDir).find((file) => file.endsWith('.tgz'))
    if (!tgzName) fail(`${pkg.name} pack 后未找到 tgz 产物`)
    const tgzPath = path.join(packDir, tgzName)

    const manifest = runCapture('tar', ['-xzOf', tgzPath, 'package/package.json'])
    if (manifest.status !== 0) fail(`读取 ${tgzName} 内 package.json 失败`)
    if (manifest.stdout.includes('workspace:')) fail(`${pkg.name} 产物 manifest 仍含 workspace: 协议`)

    const publishArgs = [
      'publish',
      tgzPath,
      '--access',
      'public',
      '--no-git-checks',
      '--registry',
      npmRegistry,
      '--tag',
      'latest',
      ...(dryRun ? ['--dry-run'] : []),
    ]
    run('npm', publishArgs)

    if (shouldPublish) {
      let published = false
      for (let attempt = 1; attempt <= 60; attempt++) {
        const result = runCapture('npm', ['view', `${pkg.name}@latest`, 'version', '--registry', npmRegistry])
        if (result.status === 0 && result.stdout.trim() === pkg.version) {
          published = true
          break
        }
        if (attempt < 60) {
          console.log(`[publish:v5] … npm 元数据尚未指向 ${pkg.version}，5 秒后重试（${attempt}/59）`)
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000)
        }
      }
      if (!published) {
        fail(`${pkg.name}@${pkg.version} 发布后 latest 未在 5 分钟内同步；请勿重复上传，先执行 npm dist-tag ls ${pkg.name} --registry ${npmRegistry}`)
      }
      console.log(`[publish:v5] ✓ latest 已指向 ${pkg.version}`)
    }

    rmSync(tgzPath, { force: true })
    done++
  }
} finally {
  if (existsSync(packDir)) rmSync(packDir, { recursive: true, force: true })
}

console.log(`\n[publish:v5] ✓ ${shouldPublish ? '发布' : 'dry-run'}完成：处理 ${done} 个，跳过 ${skipped} 个`)
if (!shouldPublish) {
  console.log('[publish:v5] 正式发布请在用户终端执行：pnpm release:v5:publish' + (only ? ` --only ${only}` : from ? ` --from ${from}` : ''))
}
