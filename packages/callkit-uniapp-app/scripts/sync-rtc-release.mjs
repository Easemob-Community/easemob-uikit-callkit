import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repository = 'https://github.com/Easemob-Community/easemob-agora-UniApp-demo.git'
const releaseBase = 'https://github.com/Easemob-Community/easemob-agora-UniApp-demo/releases/download'
const packageRoot = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const checkOnly = args.includes('--check')
const force = args.includes('--force')
const targetArg = args.includes('--target') ? args[args.indexOf('--target') + 1] : 'both'

const targets = {
  uniapp: {
    id: 'em-agora-rtc-uts',
    projectRoot: packageRoot
  },
  uniappx: {
    id: 'em-agora-rtc-uts-x',
    projectRoot: path.resolve(packageRoot, '../callkit-uniappX-app')
  }
}

if (!['uniapp', 'uniappx', 'both'].includes(targetArg)) {
  throw new Error('--target 仅支持 uniapp、uniappx 或 both')
}

function run(command, commandArgs) {
  return execFileSync(command, commandArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

async function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return []
  const result = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue
    const absolute = path.join(dir, entry.name)
    if (entry.isDirectory()) result.push(...await listFiles(absolute, base))
    else result.push(path.relative(base, absolute))
  }
  return result.sort()
}

async function hashTree(dir) {
  const hash = createHash('sha256')
  for (const file of await listFiles(dir)) {
    hash.update(file)
    hash.update(await readFile(path.join(dir, file)))
  }
  return hash.digest('hex')
}

function compareVersions(left, right) {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index]
  }
  return 0
}

function findLatestVersion(id) {
  const output = run('git', ['ls-remote', '--tags', repository])
  const versions = []
  const tagPattern = new RegExp(`refs/tags/${id}@(\\d+\\.\\d+\\.\\d+)$`)
  for (const line of output.split('\n')) {
    const match = line.match(tagPattern)
    if (match) versions.push(match[1])
  }
  if (!versions.length) throw new Error(`${id} 未找到正式 Release 标签`)
  return versions.sort(compareVersions).at(-1)
}

async function inspectTarget(target) {
  const installedDir = path.join(target.projectRoot, 'uni_modules', target.id)
  const lockPath = path.join(target.projectRoot, '.rtc-release-lock.json')
  const manifestPath = path.join(installedDir, 'package.json')
  if (!existsSync(manifestPath)) throw new Error(`${target.id} 尚未安装：${installedDir}`)

  const manifest = await readJson(manifestPath)
  if (manifest.id !== target.id) throw new Error(`${installedDir} 插件 ID 错误`)
  const latestVersion = findLatestVersion(target.id)
  const localHash = await hashTree(installedDir)
  const lock = existsSync(lockPath) ? await readJson(lockPath) : null
  const dirty = !lock || lock.treeSha256 !== localHash

  console.log(`${target.id}：本地 ${manifest.version}，远端 ${latestVersion}，${dirty ? '存在本地修改或无锁定基线' : '与锁定基线一致'}`)
  return { ...target, installedDir, lockPath, manifest, latestVersion, localHash, lock, dirty }
}

async function updateTarget(state) {
  if (state.manifest.version === state.latestVersion && !state.dirty) {
    console.log(`${state.id} 已是最新版本，无需更新`)
    return
  }
  if (state.dirty && !force) {
    throw new Error(`${state.id} 存在本地修改或缺少基线；确认可由远端覆盖后使用 --force`)
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), `${state.id}-release-`))
  const tag = `${state.id}@${state.latestVersion}`
  const assetName = `${state.id}.zip`
  const url = `${releaseBase}/${encodeURIComponent(tag)}/${assetName}`
  const zipPath = path.join(workDir, assetName)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${state.id} 下载失败：HTTP ${response.status} ${url}`)
  const archive = Buffer.from(await response.arrayBuffer())
  await writeFile(zipPath, archive)
  const zipSha256 = createHash('sha256').update(archive).digest('hex')

  run('unzip', ['-t', zipPath])
  const unpackDir = path.join(workDir, 'unpacked')
  await mkdir(unpackDir)
  run('unzip', ['-q', zipPath, '-d', unpackDir])
  const releasedDir = path.join(unpackDir, state.id)
  const releaseManifest = await readJson(path.join(releasedDir, 'package.json'))
  if (releaseManifest.id !== state.id || releaseManifest.version !== state.latestVersion) {
    throw new Error(`${state.id} Release 包 ID 或版本不匹配`)
  }

  const backupDir = path.join(workDir, 'backup', state.id)
  await mkdir(path.dirname(backupDir), { recursive: true })
  await cp(state.installedDir, backupDir, { recursive: true })
  await rm(state.installedDir, { recursive: true, force: true })
  await cp(releasedDir, state.installedDir, { recursive: true })

  const treeSha256 = await hashTree(state.installedDir)
  await writeFile(state.lockPath, `${JSON.stringify({
    id: state.id,
    tag,
    version: state.latestVersion,
    url,
    zipSha256,
    treeSha256
  }, null, 2)}\n`)
  console.log(`${state.id} 已更新到 ${state.latestVersion}，SHA256 ${zipSha256}`)
  console.log(`备份目录：${backupDir}`)
}

const selected = targetArg === 'both' ? Object.values(targets) : [targets[targetArg]]
for (const target of selected) {
  const state = await inspectTarget(target)
  if (!checkOnly) await updateTarget(state)
}

if (!checkOnly) console.log('RTC 原生依赖更新后，请重新制作自定义基座并执行真机回归。')
