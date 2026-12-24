import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'

/** the site in `docs` has its own `node_modules`, 28 MB of them */
test('only the build goes to npm', () => {
  const output = execFileSync(
    'npm',
    ['pack', '--dry-run', '--json', '--ignore-scripts'],
    {
      cwd: resolve(import.meta.dirname, '..'),
      encoding: 'utf8',
      // npm is npm.cmd on Windows, which runs only in a shell
      shell: process.platform === 'win32',
    },
  )
  const [{ files }] = Object.values<{ files: { path: string }[] }>(
    JSON.parse(output),
  )
  const others = files
    .map(file => file.path)
    .filter(path => !/^dist\//.test(path))

  expect(others.sort()).toEqual(['LICENSE', 'README.md', 'package.json'])
})
