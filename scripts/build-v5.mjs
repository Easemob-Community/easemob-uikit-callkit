#!/usr/bin/env node

/**
 * V5 统一构建与打包。
 *
 * 用法：
 *   node scripts/build-v5.mjs          # 测试、类型检查并构建全部 V5 包
 *   node scripts/build-v5.mjs --pack   # 额外生成 core/Vue3 tgz 到根目录 release/
 */

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const shouldPack = args.includes('--pack')
const help = args.includes('--help') || args.includes('-h')

if (help) {
  console.log(`
V5 统一构建与打包

用法:
  node scripts/build-v5.mjs [--pack]

选项:
  --pack  构建后将 core-v5 和 Vue3 V5 打包到根目录 release/
  -h, --help

所有测试和类型检查均为阻断门禁；UniApp 插件复用 build:plugins 组包与校验。
`)
  process.exit(0)
}

const unknownArgs = args.filter((arg) => arg !== '--pack')
if (unknownArgs.length) {
  console.error(`未知参数: ${unknownArgs.join(', ')}`)
  process.exit(1)
}

function run(command, commandArgs, cwd = root) {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}`)
  execFileSync(command, commandArgs, { cwd, stdio: 'inherit' })
}

function pnpm(...commandArgs) {
  run('pnpm', commandArgs)
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

async function packPackage(packageDir) {
  const manifest = await readJson(path.join(packageDir, 'package.json'))
  const releaseDir = path.join(root, 'release')
  const tgzName = `${manifest.name.replace(/^@/, '').replace('/', '-')}-${manifest.version}.tgz`
  const tgzPath = path.join(releaseDir, tgzName)

  await mkdir(releaseDir, { recursive: true })
  await rm(tgzPath, { force: true })
  run('pnpm', ['pack', '--pack-destination', releaseDir], packageDir)
  if (!existsSync(tgzPath)) throw new Error(`未找到打包产物: ${tgzPath}`)

  console.log(`✓ ${manifest.name}@${manifest.version} -> ${path.relative(root, tgzPath)}`)
  return tgzPath
}

const checks = [
  ['@easemob-community/callkit-core-v5', 'test'],
  ['@easemob-community/callkit-core-v5', 'typecheck'],
  ['@easemob-community/callkit-vue3-v5', 'test'],
  ['@easemob-community/callkit-vue3-v5', 'typecheck'],
  ['@easemob-community/callkit-uniapp-app', 'test'],
  ['@easemob-community/callkit-uniapp-app', 'typecheck'],
  ['callkit-uniappx-app', 'typecheck'],
]

console.log('=====================================')
console.log('V5 发布前检查')
console.log('=====================================')
for (const [name, script] of checks) pnpm('--filter', name, 'run', script)

console.log('\n=====================================')
console.log('V5 统一构建')
console.log('=====================================')
pnpm('build:core:v5')
pnpm('build:vue3:v5')
pnpm('--filter', '@easemob-community/callkit-uniapp-app', 'run', 'build:plugins')

if (shouldPack) {
  console.log('\n=====================================')
  console.log('V5 NPM 包打包')
  console.log('=====================================')
  await packPackage(path.join(root, 'packages/callkit-core-v5'))
  await packPackage(path.join(root, 'packages/callkit-v5-vue3'))
}

console.log('\n✓ V5 构建完成')
console.log('UniApp 插件目录: packages/callkit-uniapp-app/release/')
if (shouldPack) console.log('NPM tgz 目录: release/')
