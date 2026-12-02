#!/usr/bin/env node

/**
 * V5 独立发布入口。
 *
 * 默认仅执行 npm publish --dry-run；只有显式传 --publish 才真正发布。
 * 不创建 git tag，不推送远端。
 */

import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const shouldPublish = args.includes('--publish')
const dryRun = !shouldPublish || args.includes('--dry-run')
const help = args.includes('--help') || args.includes('-h')

if (help) {
  console.log(`
V5 发布脚本

用法:
  node scripts/publish-v5.mjs             # 默认 dry-run，不发布
  node scripts/publish-v5.mjs --dry-run   # 显式 dry-run
  node scripts/publish-v5.mjs --publish   # 实际发布到 npm

流程:
  1. 执行 V5 测试、类型检查、统一构建和 tgz 打包
  2. 临时将 Vue3 V5 的 core-v5 workspace 依赖替换为实际版本
  3. 按 core-v5 -> Vue3 V5 顺序执行 npm publish
  4. 恢复 workspace 依赖

不会创建 git tag，也不会执行 git push。
`)
  process.exit(0)
}

const knownArgs = new Set(['--publish', '--dry-run'])
const unknownArgs = args.filter((arg) => !knownArgs.has(arg))
if (unknownArgs.length) {
  console.error(`未知参数: ${unknownArgs.join(', ')}`)
  process.exit(1)
}
if (shouldPublish && args.includes('--dry-run')) {
  console.error('--publish 与 --dry-run 不能同时使用')
  process.exit(1)
}

function run(command, commandArgs) {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}`)
  return execFileSync(command, commandArgs, { cwd: root, stdio: 'inherit' })
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

function assertVersion(manifest) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version || '')) {
    throw new Error(`${manifest.name} 的 version 无效: ${manifest.version || '(空)'}`)
  }
}

const corePkgPath = path.join(root, 'packages/callkit-core-v5/package.json')
const vue3PkgPath = path.join(root, 'packages/callkit-v5-vue3/package.json')
const corePkg = await readJson(corePkgPath)
const vue3Pkg = await readJson(vue3PkgPath)
assertVersion(corePkg)
assertVersion(vue3Pkg)

console.log('=====================================')
console.log('准备发布 V5 scoped CallKit 包')
console.log('=====================================')
console.log(`  ${corePkg.name}: ${corePkg.version}`)
console.log(`  ${vue3Pkg.name}: ${vue3Pkg.version}`)
console.log(`  模式: ${shouldPublish ? '正式发布' : 'dry-run（不会发布）'}`)
console.log('  Git: 不打 tag，不推送')
console.log('=====================================')

if (shouldPublish) run('npm', ['whoami'])

// dry-run 同样执行完整测试和构建；任何失败都阻止后续 npm 包校验。
run(process.execPath, ['scripts/build-v5.mjs', '--pack'])

const dependencyName = '@easemob-community/callkit-core-v5'
const originalCoreDep = vue3Pkg.dependencies?.[dependencyName]
if (!originalCoreDep) throw new Error(`${vue3Pkg.name} 未声明 ${dependencyName} 依赖`)

const needRestore = originalCoreDep === 'workspace:*'
if (needRestore) {
  vue3Pkg.dependencies[dependencyName] = corePkg.version
  await writeFile(vue3PkgPath, `${JSON.stringify(vue3Pkg, null, 2)}\n`)
  console.log(`\n✓ 已临时将 ${dependencyName} 改为 ${corePkg.version}，与 pnpm pack 产物一致`)
}

try {
  for (const packageDir of ['packages/callkit-core-v5', 'packages/callkit-v5-vue3']) {
    const publishArgs = [
      'publish',
      `./${packageDir}`,
      '--access',
      'public',
      '--no-git-checks',
      ...(dryRun ? ['--dry-run'] : []),
    ]
    run('npm', publishArgs)
  }
} finally {
  if (needRestore) {
    vue3Pkg.dependencies[dependencyName] = originalCoreDep
    await writeFile(vue3PkgPath, `${JSON.stringify(vue3Pkg, null, 2)}\n`)
    console.log('\n✓ 已恢复 Vue3 V5 的 workspace:* 依赖')
  }
}

console.log(`\n✓ V5 ${shouldPublish ? '发布' : 'dry-run'} 流程完成`)
