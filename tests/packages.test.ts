import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { stripQuery } from '../src/core/factories'
import { createPackageFinder } from '../src/core/packages'
import effector from '../src/index'

let root: string

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'effector-vite-packages-')))
  const files = {
    'package.json': '{"private": true}',
    'client/package.json': '{"name": "client"}',
    /** Vite and Node take the type of modules from such a file */
    'client/src/package.json': '{"type": "module"}',
    'tools/package.json': '{"type": "module"}',
    'node_modules/ui/package.json': '{"name": "ui", "version": "2.0.0"}',
  }
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

test('the closest package with a name owns the file', () => {
  /** the root of a build is a part of neither */
  for (const folder of ['client', 'apps/server']) {
    const find = createPackageFinder(join(root, folder))

    expect(find(join(root, 'client/src/model.ts'))).toEqual({
      name: 'client',
      path: '/src/model.ts',
    })
    expect(find(join(root, 'tools/model.ts'))).toEqual({
      name: '',
      path: '/tools/model.ts',
    })
  }
})

test('a virtual module', () => {
  const find = createPackageFinder(join(root, 'client'))

  expect(find('virtual:model.ts')).toEqual({
    name: '',
    path: '/virtual:model.ts',
  })
})

test('a query and a hash are not a part of the path', () => {
  expect(stripQuery('/app/model.ts?v=1#a')).toBe('/app/model.ts')
  expect(stripQuery('/app/model.ts#a')).toBe('/app/model.ts')
  expect(stripQuery('/C#/app/model.ts?v=1')).toBe('/C#/app/model.ts')
  expect(stripQuery('/app/a#b/model.ts')).toBe('/app/a#b/model.ts')
  expect(stripQuery('C:\\a.b#c\\model.ts')).toBe('C:\\a.b#c\\model.ts')
})

test('two versions of a dependency are not the same package', () => {
  const find = createPackageFinder(join(root, 'client'))

  expect(find(join(root, 'node_modules/ui/model.ts'))).toEqual({
    name: 'ui@2.0.0',
    path: '/model.ts',
  })
})

/** a client and a server may be built in different folders */
test('a file without package.json does not depend on the place', () => {
  for (const place of ['/no/a', '/no/b/c']) {
    for (const folder of ['client', 'apps/server']) {
      const find = createPackageFinder(join(place, folder))

      expect(find(join(place, 'shared/model.ts'))).toEqual({
        name: '',
        path: '/shared/model.ts',
      })
    }
    const find = createPackageFinder(place)

    expect(find(join(place, 'src/model.ts')).path).toBe('/src/model.ts')
    expect(find('/src/main.ts').path).toBe('/src/main.ts')
  }
})

/** with both of them Vite serves two copies of effector */
test('exclude of the user wins over the include of the plugin', () => {
  const project = join(import.meta.dirname, '..')
  const exclude = { exclude: ['effector'] }
  const read = (config: object) =>
    (effector()[0] as any).config({ root: project, ...config }).optimizeDeps

  expect(read({})).toEqual({ include: ['effector'] })
  expect(read({ optimizeDeps: exclude })).toEqual({ include: [] })
  expect(read({ environments: { client: { optimizeDeps: exclude } } })).toEqual(
    {
      include: [],
    },
  )
})
