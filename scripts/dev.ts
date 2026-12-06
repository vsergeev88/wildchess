import { spawn } from 'node:child_process'

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const server = spawn(process.execPath, ['--experimental-strip-types', '--watch', 'server/index.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '8787' },
})
const web = spawn(npm, ['run', 'dev:web'], { stdio: 'inherit' })

function stop() {
  server.kill()
  web.kill()
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)
server.on('exit', stop)
web.on('exit', stop)
