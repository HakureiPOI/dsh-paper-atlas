import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { constants, homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const root = resolve(import.meta.dirname, '..')
let cli = process.env.DSH_BIN || 'dsh'
// A prior npx launch may be the only installation. Fall back to the tested
// release only, without a registry lookup or a download in the temporary HOME.
function cachedCLI() {
  const cache = join(process.env.npm_config_cache || join(homedir(), '.npm'), '_npx')
  if (!existsSync(cache)) return
  for (const entry of readdirSync(cache)) {
    const pkg = join(cache, entry, 'node_modules', '@deepseek-ai', 'dsh')
    try {
      const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))
      const bin = join(pkg, 'lib', 'bin.js')
      if (manifest.name === '@deepseek-ai/dsh' && manifest.version === '0.3.0-rc.4' && existsSync(bin)) return bin
    } catch { /* Not a cached DSH installation. */ }
  }
}
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '0' },
    'no-open': { type: 'boolean' },
    'dump-config': { type: 'boolean' },
    patch: { type: 'string' },
  },
})
if (!/^\d{1,5}$/.test(values.port) || Number(values.port) > 65535) {
  throw new Error('--port 必须是 0 到 65535 的整数。')
}

const temp = mkdtempSync(join(tmpdir(), 'paper-atlas-dev-'))
const home = join(temp, '.dsh')
const env = { ...process.env, HOME: temp, USERPROFILE: temp, DSH_HOME: home, DSH_TELEMETRY_DISABLED: '1' }
let child
let stopping = false
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    stopping = true
    child?.kill(signal)
  })
}

async function run(args, quiet = false) {
  const script = cli.endsWith('.js')
  child = spawn(script ? process.execPath : cli, [...(script ? [cli] : []), 'web', ...args], {
    cwd: root,
    env,
    stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'],
    // Keep terminal interrupts from reaching DSH twice. A second interrupt forces exit.
    detached: process.platform !== 'win32',
  })
  const [code, signal] = await once(child, 'close').catch(error => {
    if (error.code !== 'ENOENT' || process.env.DSH_BIN || cli !== 'dsh') throw error
    const cached = cachedCLI()
    if (!cached) throw error
    cli = cached
    console.error('使用 npx 缓存中的 DSH 0.3.0-rc.4。')
    return [null, 'retry']
  })
  if (signal === 'retry') return run(args, quiet)
  child = undefined
  process.exitCode = code ?? (128 + constants.signals[signal])
  return !stopping && code === 0
}

try {
  // Let the installed DSH version generate its own profile, then add the local
  // checkout without a package manager, registry connection or global install.
  if (await run(['--dump-config'], true)) {
    const profile = join(home, 'profiles', 'web')
    const file = join(profile, 'package.json')
    const manifest = JSON.parse(readFileSync(file, 'utf8'))
    const { name } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const modules = join(profile, 'node_modules')
    mkdirSync(modules, { recursive: true })
    symlinkSync(root, join(modules, name), process.platform === 'win32' ? 'junction' : 'dir')
    manifest.dependencies ??= {}
    manifest.dependencies[name] = 'link:' + root
    manifest.dsh.profile.bundles.push(name)
    writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
    // A temporary home has no OS Documents folder. Keep DSH's default
    // workspace in the same temporary directory as its profile.
    const workspace = join(temp, 'workspace.patch.yml')
    writeFileSync(workspace, "- id: workspace-controller\n  config:\n    documentsDirectory: !!js dshHomePath('documents')\n")
    const args = ['--patch', workspace]
    if (values.patch) args.push('--patch', resolve(values.patch))
    if (values['dump-config']) args.push('--dump-config')
    else {
      args.push('--host', '127.0.0.1', '--port', values.port)
      if (values['no-open']) args.push('--no-open')
    }
    console.error('Paper Atlas 使用临时 DSH 环境，退出后会清除其中的配置、会话和笔记。')
    await run(args)
  }
} catch (error) {
  if (error.code !== 'ENOENT' || error.path !== cli) throw error
  console.error('找不到 dsh。请安装 DSH CLI 或用 DSH_BIN 指定其可执行文件路径。')
  process.exitCode = 1
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}
