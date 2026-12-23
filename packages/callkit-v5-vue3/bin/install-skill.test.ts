import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { installSkill, parseArgs } from './install-skill.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = path.resolve(__dirname, '..', 'skills', 'callkit-vue3-v5-integration')

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'callkit-v5-skill-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('callkit-vue3-v5-integration skill package', () => {
  it('SKILL.md frontmatter 与所有相对引用链接均真实存在', () => {
    const skillMdPath = path.join(SKILL_DIR, 'SKILL.md')
    expect(fs.existsSync(skillMdPath)).toBe(true)

    const content = fs.readFileSync(skillMdPath, 'utf-8')
    expect(content.startsWith('---\n')).toBe(true)
    expect(content).toMatch(/^name:\s*callkit-vue3-v5-integration$/m)
    expect(content).toMatch(/^description:/m)

    const relativeLinks = Array.from(content.matchAll(/\]\((\.\/[^)#]+)\)/g)).map((m) => m[1])
    expect(relativeLinks.length).toBeGreaterThanOrEqual(5)

    for (const rel of relativeLinks) {
      const target = path.resolve(SKILL_DIR, rel)
      expect(fs.existsSync(target), `缺失引用文件: ${rel}`).toBe(true)
    }
  })

  it('默认将完整 skill 目录复制到目标项目的 .agents/skills', () => {
    const tmp = makeTempDir()
    const parsed = parseArgs(['--cwd', tmp])
    const installed = installSkill(parsed)

    const expectedDir = path.join(tmp, '.agents', 'skills', 'callkit-vue3-v5-integration')
    expect(installed).toEqual([expectedDir])
    expect(fs.existsSync(path.join(expectedDir, 'SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(expectedDir, 'references', 'api-reference.md'))).toBe(true)
    expect(fs.existsSync(path.join(expectedDir, 'references', 'group-and-profile.md'))).toBe(true)
    expect(fs.existsSync(path.join(expectedDir, 'references', 'troubleshooting.md'))).toBe(true)
    expect(fs.existsSync(path.join(expectedDir, 'examples', 'single-call-minimal.md'))).toBe(true)
    expect(fs.existsSync(path.join(expectedDir, 'examples', 'full-integration.md'))).toBe(true)
  })

  it('--all 会同步到已存在的 .claude / .cursor 目录，且 --dry-run 不落盘', () => {
    const tmp = makeTempDir()
    fs.mkdirSync(path.join(tmp, '.claude'))
    fs.mkdirSync(path.join(tmp, '.cursor'))

    const dryParsed = parseArgs(['--cwd', tmp, '--all', '--dry-run'])
    const dryPaths = installSkill(dryParsed)
    expect(dryPaths).toHaveLength(3)
    expect(fs.existsSync(dryPaths[0])).toBe(false)

    const realParsed = parseArgs(['--cwd', tmp, '--all'])
    const realPaths = installSkill(realParsed)
    expect(realPaths).toHaveLength(3)
    for (const dest of realPaths) {
      expect(fs.existsSync(path.join(dest, 'SKILL.md'))).toBe(true)
    }
  })

  it('禁止将目标目录指向内置 skill 源目录自身', () => {
    const pkgRoot = path.resolve(__dirname, '..')
    expect(() =>
      installSkill({
        cwd: pkgRoot,
        targets: ['skills'],
      })
    ).toThrow(/不能与 Skill 源目录相同/)
  })

  it('npm bin 使用不带 ./ 前缀的规范化路径', () => {
    const pkgPath = path.resolve(__dirname, '..', 'package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
    expect(pkg.bin['callkit-v5-skill']).toBe('bin/install-skill.mjs')
  })
})
