import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const scriptPath = 'scripts/publish-v5.mjs'

test('V5 发布帮助支持单包选择与拓扑起点', () => {
  const result = spawnSync(process.execPath, [scriptPath, '--help'], {
    encoding: 'utf8',
  })

  assert.equal(result.status, 0)
  assert.match(result.stdout, /--only/)
  assert.match(result.stdout, /--from/)
})

test('V5 发布通过 pnpm pack 改写依赖，不改写源 manifest', () => {
  const source = readFileSync(scriptPath, 'utf8')

  assert.match(source, /pnpm[^\n]+pack|pack[^\n]+pnpm/)
  assert.doesNotMatch(source, /writeFile(?:Sync)?/)
})

test('根脚本提供需要用户 TTY 的真实发布命令', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))

  assert.equal(pkg.scripts['release:v5:publish'], 'node scripts/publish-v5.mjs --publish')
})
