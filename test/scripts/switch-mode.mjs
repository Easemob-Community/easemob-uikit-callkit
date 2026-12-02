#!/usr/bin/env node

/**
 * 切换测试模式：源码模式 vs tgz 包模式
 *
 * 用法：
 *   node switch-mode.mjs source    # 切换到源码模式（Vite alias 直连 packages/callkit-vue3/src）
 *   node switch-mode.mjs tgz       # 切换到 tgz 包模式（依赖 release/ 下的 tgz）
 *
 * tgz 文件名中的版本号从 packages/callkit-vue3/package.json 动态读取，
 * 避免每次发版后脚本里的版本号漂移。
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const mode = process.argv[2]
const packageJsonPath = path.resolve(__dirname, '../package.json')
const vue3PackageJsonPath = path.resolve(__dirname, '../../packages/callkit-vue3/package.json')

if (!mode || !['source', 'tgz'].includes(mode)) {
  console.log('Usage: node switch-mode.mjs <source|tgz>')
  process.exit(1)
}

const DEP_NAME = '@easemob-community/callkit-vue3'

const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
const vue3Pkg = JSON.parse(fs.readFileSync(vue3PackageJsonPath, 'utf8'))
const version = vue3Pkg.version
const tgzRelativePath = `file:../release/easemob-community-callkit-vue3-${version}.tgz`
const tgzPath = path.resolve(__dirname, `../../release/easemob-community-callkit-vue3-${version}.tgz`)

const writePackageJson = () => {
  fs.writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n')
}

if (mode === 'source') {
  if (pkg.dependencies && pkg.dependencies[DEP_NAME]) {
    delete pkg.dependencies[DEP_NAME]
    writePackageJson()
    console.log('✓ Switched to SOURCE mode (using Vite alias -> packages/callkit-vue3/src)')
    console.log('  Run "pnpm install" to update dependencies')
  } else {
    console.log('✓ Already in SOURCE mode')
  }
} else if (mode === 'tgz') {
  if (!fs.existsSync(tgzPath)) {
    console.error('✗ Error: tgz file not found at ' + tgzPath)
    console.error('  Please run "pnpm run build:pack" in the project root first')
    process.exit(1)
  }

  pkg.dependencies = pkg.dependencies || {}
  const current = pkg.dependencies[DEP_NAME]
  if (current !== tgzRelativePath) {
    pkg.dependencies[DEP_NAME] = tgzRelativePath
    writePackageJson()
    console.log('✓ Switched to TGZ mode (using ' + path.basename(tgzPath) + ')')
  } else {
    console.log('✓ Already in TGZ mode (' + path.basename(tgzPath) + ')')
  }

  // 强制删除 pnpm 缓存的旧 tgz 包，确保后续安装重新读取最新文件
  const nodeModulesPath = path.resolve(__dirname, '../node_modules')
  const pnpmStorePath = path.join(nodeModulesPath, '.pnpm')
  if (fs.existsSync(pnpmStorePath)) {
    const callkitStorePaths = fs.readdirSync(pnpmStorePath)
      .filter(name => name.startsWith('@easemob+callkit-vue3@'))
      .map(name => path.join(pnpmStorePath, name))

    for (const p of callkitStorePaths) {
      fs.rmSync(p, { recursive: true, force: true })
      console.log('  Cleared old package cache: ' + path.basename(p))
    }
  }

  const callkitDepPath = path.join(nodeModulesPath, '@easemob-community/callkit-vue3')
  if (fs.existsSync(callkitDepPath)) {
    fs.rmSync(callkitDepPath, { recursive: true, force: true })
    console.log('  Cleared old node_modules/@easemob-community/callkit-vue3')
  }

  console.log('  Run "pnpm install" to install the latest tgz package')
}
