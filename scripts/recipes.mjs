/**
 * Host scenario: mock Fal sqlite example.
 * init --dry-run exits 0. doctor reports database, ffmpeg, and mock Fal.
 * A missing ffmpeg binary is FFMPEG_UNAVAILABLE and does not fail the recipe.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const example = path.join(root, 'examples/node-sqlite')
const bin = path.join(root, 'packages/genvora/bin/genvora.js')
const planted = 'planted-recipe-ngrok-token'

const env = {
  ...process.env,
  FAL_MOCK_MODE: 'true',
  SKIP_TUNNELS: '1',
  ENABLE_NGROK: '0',
  WEBHOOK_BASE_URL: '',
  GENVORA_DATABASE_URL: 'sqlite:./data/genvora.sqlite',
  NGROK_AUTHTOKEN: planted,
  FAL_KEY: '',
  ELEVENLABS_API_KEY: '',
  WEBHOOK_SECRET: '',
}
delete env.REDIS_URL

function run(args) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: example,
    env,
    encoding: 'utf8',
    timeout: 20000,
  })
}

mkdirSync(path.join(example, 'data'), { recursive: true })
const init = run(['init', '--dry-run', '--json'])
if (init.status !== 0) {
  console.error(init.stderr || init.stdout)
  process.exit(init.status ?? 1)
}
const plan = JSON.parse(init.stdout)
if (!plan.tables.includes('genvora_generation_logs')) {
  console.error('recipes: init did not list genvora_generation_logs')
  process.exit(1)
}

const migrate = run(['migrate'])
if (migrate.status !== 0) {
  console.error(migrate.stderr || migrate.stdout)
  process.exit(migrate.status ?? 1)
}

const doctor = run(['doctor', '--json'])
if (doctor.status !== 0) {
  console.error(doctor.stderr || doctor.stdout)
  process.exit(doctor.status ?? 1)
}
const report = JSON.parse(doctor.stdout)
if (report.checks.database.ok !== true || report.checks.fal.mockMode !== true) {
  console.error('recipes: doctor did not report database and mock Fal')
  process.exit(1)
}
if (report.checks.ffmpeg.ok !== true && report.checks.ffmpeg.code !== 'FFMPEG_UNAVAILABLE') {
  console.error('recipes: ffmpeg check has an unexpected shape')
  process.exit(1)
}
if (`${doctor.stdout}${doctor.stderr ?? ''}`.includes(planted)) {
  console.error('recipes: doctor printed a secret')
  process.exit(1)
}
rmSync(path.join(example, 'data/genvora.sqlite'), { force: true })
console.log('recipes: examples/node-sqlite init and doctor')
