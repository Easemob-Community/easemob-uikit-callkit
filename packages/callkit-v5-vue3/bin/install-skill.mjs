#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL_NAME = 'callkit-vue3-v5-integration'
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const SOURCE_DIR = path.resolve(__dirname, '..', 'skills', SKILL_NAME)

const PRESET_TARGETS = {
  '--agents': '.agents/skills',
  '--claude': '.claude/skills',
  '--cursor': '.cursor/skills',
  '--qoder': '.qoder/skills',
}

function printHelp() {
  console.log(`Usage: callkit-v5-skill [options]

将 ${SKILL_NAME} Agent Skill 安装到当前业务项目中，辅助 AI 快速接入 @easemob-community/callkit-vue3-v5。

Options:
  --agents           安装到 .agents/skills（默认）
  --claude           安装到 .claude/skills
  --cursor           安装到 .cursor/skills
  --qoder            安装到 .qoder/skills
  --all              同时安装到 .agents/skills 及项目中已存在的 AI 工具目录
  --target <dir>     自定义目标 skills 父目录（将写入 <dir>/${SKILL_NAME}）
  --cwd <dir>        指定业务项目根目录（默认 process.cwd()）
  --dry-run          仅打印目标路径，不写入文件
  -h, --help         显示帮助信息
`)
}

export function parseArgs(argv) {
  let cwd = process.cwd()
  let dryRun = false
  let help = false
  let installAll = false
  const targets = []

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      help = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--all') {
      installAll = true
    } else if (arg in PRESET_TARGETS) {
      targets.push(PRESET_TARGETS[arg])
    } else if (arg === '--target') {
      const next = argv[++i]
      if (!next) throw new Error('--target 需要指定目录路径')
      targets.push(next)
    } else if (arg === '--cwd') {
      const next = argv[++i]
      if (!next) throw new Error('--cwd 需要指定目录路径')
      cwd = path.resolve(next)
    } else {
      throw new Error(`未知参数: ${arg}（使用 --help 查看帮助）`)
    }
  }

  if (installAll) {
    targets.push('.agents/skills')
    for (const [rootDir, skillsDir] of [
      ['.claude', '.claude/skills'],
      ['.cursor', '.cursor/skills'],
      ['.qoder', '.qoder/skills'],
    ]) {
      if (fs.existsSync(path.join(cwd, rootDir))) {
        targets.push(skillsDir)
      }
    }
  }

  if (targets.length === 0) {
    targets.push('.agents/skills')
  }

  return {
    cwd,
    dryRun,
    help,
    targets: Array.from(new Set(targets)),
  }
}

export function installSkill(options) {
  const { cwd = process.cwd(), targets = ['.agents/skills'], dryRun = false } = options

  if (!fs.existsSync(path.join(SOURCE_DIR, 'SKILL.md'))) {
    throw new Error(`未找到内置 Skill 源文件: ${SOURCE_DIR}`)
  }

  const installedPaths = []
  for (const relOrAbsTarget of targets) {
    const parentDir = path.resolve(cwd, relOrAbsTarget)
    const destDir = path.join(parentDir, SKILL_NAME)

    if (destDir === SOURCE_DIR) {
      throw new Error(`目标目录不能与 Skill 源目录相同: ${destDir}`)
    }

    if (!dryRun) {
      fs.mkdirSync(parentDir, { recursive: true })
      fs.rmSync(destDir, { recursive: true, force: true })
      fs.cpSync(SOURCE_DIR, destDir, { recursive: true })
    }
    installedPaths.push(destDir)
  }

  return installedPaths
}

function main() {
  try {
    const parsed = parseArgs(process.argv.slice(2))
    if (parsed.help) {
      printHelp()
      return
    }
    const paths = installSkill(parsed)
    for (const p of paths) {
      console.log(
        `${parsed.dryRun ? '[dry-run] 将安装' : '已安装'} ${SKILL_NAME} -> ${path.relative(parsed.cwd, p) || p}`
      )
    }
  } catch (err) {
    console.error(`[callkit-v5-skill] ${err instanceof Error ? err.message : String(err)}`)
    process.exitCode = 1
  }
}

const isDirectRun =
  process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(__filename)

if (isDirectRun) {
  main()
}
