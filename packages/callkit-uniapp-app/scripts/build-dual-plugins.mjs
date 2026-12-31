import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = fileURLToPath(new URL('../', import.meta.url))
const sourceDir = path.join(packageRoot, 'uni_modules/em-callkit-app')
const releaseDir = path.join(packageRoot, 'release')
const shouldSyncX = process.argv.includes('--sync-x')

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

async function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return []
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const absolute = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await listFiles(absolute, base))
    else files.push(path.relative(base, absolute))
  }
  return files.sort()
}

async function copyTree(relative, destinationDir, accept = () => true) {
  const source = path.join(sourceDir, relative)
  if (!existsSync(source)) return
  const stat = await readdir(path.dirname(source), { withFileTypes: true })
  const entry = stat.find(item => item.name === path.basename(source))
  if (entry?.isFile()) {
    if (!accept(relative)) return
    const target = path.join(destinationDir, relative)
    await mkdir(path.dirname(target), { recursive: true })
    await cp(source, target)
    return
  }
  const files = await listFiles(source, sourceDir)
  for (const file of files) {
    if (!accept(file)) continue
    const target = path.join(destinationDir, file)
    await mkdir(path.dirname(target), { recursive: true })
    await cp(path.join(sourceDir, file), target)
  }
}

function isPublicSource(file) {
  return !file.endsWith('.test.ts') && !file.endsWith('.DS_Store')
}

function syncPlatformExtVersions(node, version) {
  if (!node || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(item => syncPlatformExtVersions(item, version))
  const next = {}
  for (const [key, value] of Object.entries(node)) {
    next[key] = key === 'extVersion' && typeof value === 'string'
      ? version
      : syncPlatformExtVersions(value, version)
  }
  return next
}

function validatePlatformMatrix(node, version, id, trail = 'platforms') {
  if (!node || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    const currentPath = `${trail}.${key}`
    if (typeof value === 'string') {
      if (['y', 'n', 'u', '-'].includes(value)) {
        throw new Error(`${id} ${currentPath} 使用了旧版或未明确平台值 "${value}"，请改用版本对象或 "x"`)
      }
      if (key === 'extVersion' && value !== version) {
        throw new Error(`${id} ${currentPath} (${value}) 与插件版本 (${version}) 不一致`)
      }
    } else if (value && typeof value === 'object') {
      validatePlatformMatrix(value, version, id, currentPath)
    }
  }
}

async function buildPlugin({ id, extension, manifest, platformDir }) {
  const targetDir = path.join(releaseDir, id)
  await rm(targetDir, { recursive: true, force: true })
  await mkdir(targetDir, { recursive: true })

  await copyTree('index.ts', targetDir)
  await copyTree('native.js', targetDir)
  await copyTree('native.d.ts', targetDir)
  await copyTree('utssdk', targetDir, isPublicSource)
  // UTS 跨插件引用必须使用完整模块 ID，Kotlin 包名也由模块 ID 决定。
  if (id === 'em-callkit-app-x') {
    for (const file of ['native.js', 'utssdk/app-android/index.uts', 'utssdk/app-ios/index.uts',
      'utssdk/app-android/EmMiniWindow.kt']) {
      const dest = path.join(targetDir, file)
      const source = await readFile(dest, 'utf8')
      await writeFile(dest, source
        .replace("'@/uni_modules/em-callkit-app'", "'@/uni_modules/em-callkit-app-x'")
        .replace("'@/uni_modules/em-agora-rtc-uts'", "'@/uni_modules/em-agora-rtc-uts-x'")
        .replace('package uts.sdk.modules.emCallkitApp', 'package uts.sdk.modules.emCallkitAppX'))
    }
  }
  await copyTree('src', targetDir, isPublicSource)
  await copyTree('static', targetDir, isPublicSource)
  await copyTree('components', targetDir, file => isPublicSource(file) && file.endsWith(extension))
  await copyTree(platformDir, targetDir, isPublicSource)
  const skillDir = id === 'em-callkit-app'
    ? 'skills/em-callkit-app-integration'
    : 'skills/em-callkit-app-x-integration'
  await copyTree(skillDir, targetDir, isPublicSource)

  const normalizedManifest = {
    ...manifest,
    uni_modules: {
      ...manifest.uni_modules,
      platforms: syncPlatformExtVersions(manifest.uni_modules?.platforms, manifest.version)
    }
  }
  await writeFile(path.join(targetDir, 'package.json'), `${JSON.stringify(normalizedManifest, null, 2)}\n`)

  // DCloud uni_modules 规范统一使用小写 readme.md 与 changelog.md
  const readmeSource = id === 'em-callkit-app' ? 'README.md' : 'README.x.md'
  await cp(path.join(sourceDir, readmeSource), path.join(targetDir, 'readme.md'))

  // 插件市场要求根目录 changelog.md 与版本号更新日志自动同步
  const changelogSource = id === 'em-callkit-app' ? 'changelog.md' : 'changelog.x.md'
  await cp(path.join(sourceDir, changelogSource), path.join(targetDir, 'changelog.md'))
  return targetDir
}

async function hashEntry(root, relative) {
  const absolute = path.join(root, relative)
  if (!existsSync(absolute)) return null
  const info = await stat(absolute)
  const hash = createHash('sha256')
  if (info.isFile()) {
    hash.update(relative)
    hash.update(await readFile(absolute))
    return hash.digest('hex')
  }
  const files = await listFiles(absolute)
  for (const file of files) {
    hash.update(file)
    hash.update(await readFile(path.join(absolute, file)))
  }
  return hash.digest('hex')
}

async function validatePackage(targetDir, id) {
  const files = await listFiles(targetDir)
  if (!files.includes('package.json')) throw new Error(`${id} 缺少 package.json`)
  if (!files.includes('readme.md')) throw new Error(`${id} 缺少小写 readme.md`)
  if (files.includes('README.md')) throw new Error(`${id} 不应保留大写 README.md，请统一为小写 readme.md`)
  if (!files.includes('changelog.md')) throw new Error(`${id} 缺少 changelog.md`)
  if (files.some(file => file.endsWith('.DS_Store') || file.includes('unpackage'))) {
    throw new Error(`${id} 包含缓存或系统文件`)
  }
  const expectedSkill = id === 'em-callkit-app'
    ? 'skills/em-callkit-app-integration/SKILL.md'
    : 'skills/em-callkit-app-x-integration/SKILL.md'
  if (!files.includes(expectedSkill)) throw new Error(`${id} 缺少 ${expectedSkill}`)
  const expectedEntryComponent = id === 'em-callkit-app'
    ? 'components/em-callkit-app/em-callkit-app.nvue'
    : 'components/em-callkit-app-x/em-callkit-app-x.uvue'
  if (!files.includes(expectedEntryComponent)) throw new Error(`${id} 缺少同名入口组件 ${expectedEntryComponent}`)
  if (id === 'em-callkit-app' && files.some(file => file.endsWith('.uvue') || file.startsWith('composables/') || file.startsWith('components/em-callkit-app-x/') || file.startsWith('skills/em-callkit-app-x-'))) {
    throw new Error('传统包不得包含 uvue、composable 或 x 包专属组件/skill')
  }
  if (id === 'em-callkit-app-x' && files.some(file => file.endsWith('.nvue') || file.startsWith('mixins/') || file.startsWith('components/em-callkit-app/') || file.startsWith('skills/em-callkit-app-integration/'))) {
    throw new Error('x 包不得包含 nvue、mixin 或传统包专属组件/skill')
  }

  for (const file of ['native.js', 'native.d.ts', 'utssdk/index.uts', 'utssdk/app-android/index.uts',
    'utssdk/app-ios/index.uts', 'utssdk/app-android/EmMiniWindow.kt', 'utssdk/app-ios/EmMiniWindow.swift']) {
    if (!files.includes(file)) throw new Error(`${id} 缺少原生小窗文件 ${file}`)
  }
  const bridge = await readFile(path.join(targetDir, 'native.js'), 'utf8')
  if (!bridge.includes(`'@/uni_modules/${id}'`)) throw new Error(`${id} 原生入口错误`)
  const textExtensions = new Set(['.uts', '.kt', '.swift', '.ts', '.js', '.json', '.nvue', '.uvue', '.md'])
  for (const file of files) {
    if (!textExtensions.has(path.extname(file))) continue
    const content = await readFile(path.join(targetDir, file), 'utf8')
    if (content.includes('/Users/')) throw new Error(`${id}/${file} 包含本机绝对路径`)
    if (id === 'em-callkit-app' && content.includes('em-agora-rtc-uts-x')) {
      throw new Error(`传统包 ${file} 包含 x RTC 引用`)
    }
    if (id === 'em-callkit-app-x' && /em-agora-rtc-uts(?:\/index|\/session|['"])/.test(content)) {
      throw new Error(`x 包 ${file} 包含传统 RTC 引用`)
    }
  }

  const manifest = await readJson(path.join(targetDir, 'package.json'))
  if (!manifest.description || manifest.description.length > 50) {
    throw new Error(`${id} description 不能为空且不得超过 50 个字符（当前 ${manifest.description?.length || 0}）`)
  }
  if (Array.isArray(manifest.keywords) && manifest.keywords.length > 5) {
    throw new Error(`${id} keywords 不得超过 5 个（当前 ${manifest.keywords.length}）`)
  }
  const expectedDependency = id === 'em-callkit-app' ? 'em-agora-rtc-uts' : 'em-agora-rtc-uts-x'
  const dependencies = manifest.uni_modules?.dependencies
  if (JSON.stringify(dependencies) !== JSON.stringify([expectedDependency])) {
    throw new Error(`${id} RTC 依赖声明错误`)
  }
  // RTC 1.1.3 将 AgoraRtcKit 封装为内部依赖，CallKit 无需再次引入。
  const iosConfig = await readJson(path.join(targetDir, 'utssdk/app-ios/config.json'))
  if (iosConfig['dependencies-pods']?.some(pod => pod.name?.split('/')[0] === 'AgoraRtcEngine_iOS')) {
    throw new Error(`${id} 重复声明了 ${expectedDependency} 已提供的 Agora Pod`)
  }
  if (!manifest.uni_modules?.platforms?.cloud) {
    throw new Error(`${id} 缺少 uni_modules.platforms.cloud 声明`)
  }
  validatePlatformMatrix(manifest.uni_modules?.platforms, manifest.version, id)
  const changelog = await readFile(path.join(targetDir, 'changelog.md'), 'utf8')
  if (!changelog.includes(`## ${manifest.version}`)) {
    throw new Error(`${id} changelog.md 缺少当前版本 ${manifest.version} 的更新记录`)
  }
  return files.length
}

const classicManifest = await readJson(path.join(sourceDir, 'package.json'))
const xManifest = await readJson(path.join(packageRoot, 'scripts/plugin-manifests/em-callkit-app-x.json'))

await mkdir(releaseDir, { recursive: true })
const classicDir = await buildPlugin({
  id: 'em-callkit-app',
  extension: '.nvue',
  manifest: classicManifest,
  platformDir: 'mixins'
})
const xDir = await buildPlugin({
  id: 'em-callkit-app-x',
  extension: '.uvue',
  manifest: xManifest,
  platformDir: 'composables'
})

for (const commonEntry of ['index.ts', 'src', 'static']) {
  const classicHash = await hashEntry(classicDir, commonEntry)
  const xHash = await hashEntry(xDir, commonEntry)
  if (classicHash !== xHash) throw new Error(`${commonEntry} 公共文件不一致`)
}

const classicCount = await validatePackage(classicDir, 'em-callkit-app')
const xCount = await validatePackage(xDir, 'em-callkit-app-x')

if (shouldSyncX) {
  const target = path.resolve(packageRoot, '../callkit-uniappX-app/uni_modules/em-callkit-app-x')
  await rm(target, { recursive: true, force: true })
  await mkdir(path.dirname(target), { recursive: true })
  await cp(xDir, target, { recursive: true })
  console.log(`已同步 ${target}`)
}

console.log(`组包完成：em-callkit-app ${classicCount} 个文件，em-callkit-app-x ${xCount} 个文件`)
console.log(`发布目录：${releaseDir}`)
