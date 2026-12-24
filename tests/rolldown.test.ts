import { expect, test, vi } from 'vitest'
import effector from '../src/rolldown'
import * as rolldownModule from '../src/rolldown'
import * as viteModule from '../src/index'
import { createPlugin } from '../src/core/plugin'
import { LibraryCase, run } from './run'

const files = {
  'package.json': '{"name": "library"}',
  'main.ts': `import { createStore } from 'effector'
import { debounce } from 'patronum'
import { createCounter } from './lib/counter'
export * as App from './App.vue'
export { $old } from './legacy/old'
export const $count = createStore(0)
export const debounced = debounce($count, 1)
export const counter = createCounter()
`,
  'lib/counter.ts': `import { createStore } from 'effector'
export const createCounter = () => createStore(0)
`,
  'legacy/old.ts': `import { createStore } from 'effector'
export const $old = createStore(0)
`,
  'App.vue': `<template><p>{{ $title }}</p></template>
<script setup lang="ts">
import { createStore } from 'effector'
const $title = createStore(0)
</script>
`,
}

const getSids = (code: string) =>
  [...code.matchAll(/sid: "([^"]+)"/g)].map(match => match[1]).sort()

/**
 * A library built by Rolldown and an application built by Vite may share a
 * file, and its stores must keep their sids.
 */
test('sids are the same as in a build of Vite', async () => {
  const project: LibraryCase = {
    files,
    options: { factories: ['./lib/counter'], exclude: ['legacy/**'] },
  }

  const [rolldown] = await run<string[]>('rolldown', project)
  const [vite] = await run<string[]>('vite', project)

  expect(getSids(rolldown)).toHaveLength(5)
  expect(getSids(rolldown)).toEqual(getSids(vite))
  expect(rolldown).toContain('$old = createStore(0)')
})

/**
 * tsdown builds a workspace this way. The packages have equal files here, and
 * an application may use both, so their stores must not share sids.
 */
test('packages built at the same time with one plugin', async () => {
  const createPackage = (name: string) => ({
    [`${name}/package.json`]: `{"name": "${name}"}`,
    [`${name}/lib/counter.ts`]: files['lib/counter.ts'],
    [`${name}/main.ts`]: `import { createCounter } from './lib/counter'
export const likes = createCounter()
export const views = createCounter()
`,
  })

  const codes = await run<string[]>('rolldown', {
    files: { ...createPackage('users'), ...createPackage('orders') },
    options: { factories: ['./lib/counter'] },
    packages: ['users', 'orders'],
  } satisfies LibraryCase)

  const sids = codes.map(getSids)
  expect(sids.map(({ length }) => length)).toEqual([3, 3])
  expect(new Set(sids.flat()).size).toBe(6)
})

/**
 * A client and a server are often two packages, and the third one is shared. The
 * folders may have different depth, and the server may import the client.
 */
test('a file has the same sids in builds of other packages', async () => {
  const store = files['legacy/old.ts']

  const codes = await run<string[]>('rolldown', {
    files: {
      'package.json': '{"private": true}',
      'client/package.json': '{"name": "client"}',
      'client/main.ts': `export * from '../shared/old'
export * from './src/model'
`,
      'client/src/model.ts': store.replace('$old', '$model'),
      'apps/server/package.json': '{"name": "server"}',
      'apps/server/main.ts': `export * from '../../client/main'`,
      'shared/old.ts': store,
    },
    packages: ['client', 'apps/server'],
    options: { debugSids: true },
  } satisfies LibraryCase)
  const [client, server] = codes.map(getSids)

  expect(client.map(sid => sid.slice(8)).sort()).toEqual([
    ':/shared/old.ts:$old',
    ':/src/model.ts:$model',
  ])
  expect(client).toEqual(server)
})

/** Rolldown before 1.2.1 matches it with nothing */
test('a pattern with ./ at the start', () => {
  const { filter } = effector({
    include: './src/**',
    exclude: ['./src/old/**', /legacy/],
  }).transform as any

  expect(filter.id).toMatchObject({
    include: ['src/**'],
    exclude: ['src/old/**', /legacy/],
  })
})

/** `@/counter` of a linked package leads to a file of that package */
test('an alias in factories is the one of the project', async () => {
  const createPackage = (name: string) => ({
    [`${name}/tsconfig.json`]: `{"compilerOptions": {"paths": {"@/*": ["./src/*"]}}, "include": ["src"]}`,
    [`${name}/src/counter.ts`]: files['lib/counter.ts'],
    [`${name}/src/model.ts`]: `import { createCounter } from '@/counter'
export const ${name} = createCounter()
`,
  })

  const [code] = await run<string[]>('rolldown', {
    files: {
      ...createPackage('app'),
      ...createPackage('lib'),
      'app/main.ts': `export * from '../lib/src/model'
export * from './src/model'
`,
    },
    options: { factories: ['@/counter'] },
    packages: ['app'],
  } satisfies LibraryCase)

  expect(code.match(/name: "(app|lib)"/g)).toEqual(['name: "app"'])
})

/**
 * The first module is often one that tsconfig.json does not cover: a server
 * entry, a setup file of Vitest or the runtime of Rolldown.
 */
test.each(['vite', 'rolldown'] as const)(
  'a factory by an alias of tsconfig.json in %s',
  async task => {
    const [code] = await run<string[]>(task, {
      files: {
        'tsconfig.json': `{"compilerOptions": {"paths": {"@/*": ["./src/*"]}}, "include": ["src"]}`,
        'main.ts': `export * from './src/model'`,
        'src/model.ts': `import { createCounter } from './counter'
export const likes = createCounter()
export const views = createCounter()
`,
        'src/counter.ts': files['lib/counter.ts'],
      },
      options: { factories: ['@/counter'] },
    } satisfies LibraryCase)

    expect(getSids(code)).toHaveLength(3)
  },
)

test('a virtual module is skipped', async () => {
  const { handler } = effector().transform as any

  expect(handler(`import 'effector'`, '\0rolldown/runtime.js')).toBeUndefined()
})

const start = (meta: object, names?: string[]) => () => {
  const [{ buildStart }] = createPlugin({}, vi.fn()) as any
  buildStart.call({
    meta,
    environment: names && { plugins: names.map(name => ({ name })) },
    error(message: string) {
      throw Error(message)
    },
  })
}

test('Vite 7 gets an error', () => {
  expect(start({})).toThrow('needs Vite 8')
})

test('the plugin for Vite tells which one to take', () => {
  expect(start({ rolldownVersion: '1.0.0' })).toThrow(
    'use @lenialno/effector-vite/rolldown outside of Vite',
  )
})

test('the plugin for Rolldown does not work in the dev server of Vite', () => {
  const { buildStart } = effector() as any
  const context = {
    error(message: string) {
      throw Error(message)
    },
  }

  expect(() => buildStart.call(context, {})).toThrow(
    'use @lenialno/effector-vite in Vite',
  )
  expect(() => buildStart.call(context, { cwd: '/' })).not.toThrow()
})

/** a config may be written as CommonJS */
test.each([rolldownModule, viteModule])('require gives the plugin', module => {
  expect(module['module.exports']).toBe(module.default)
})

test('workers get the plugin in a build', () => {
  const [{ config }] = createPlugin({}, vi.fn()) as any
  const { worker } = config({})

  expect(worker.plugins().map(({ name }: any) => name)).toContain('effector')
  /** the project has its own list, and Vite would join them */
  expect(config({ worker: { plugins: () => [] } }).worker).toEqual({})
})

test('effector is not bundled in advance where it is not installed', () => {
  const [{ config }] = createPlugin({}, vi.fn()) as any

  expect(config({}).optimizeDeps.include).toEqual(['effector'])
  expect(config({ root: '/' }).optimizeDeps.include).toEqual([])
})

test('the plugin added twice gives an error', () => {
  const meta = { rolldownVersion: '1.0.0' }

  expect(start(meta, ['effector', 'effector:astro'])).not.toThrow()
  expect(start(meta, ['effector', 'vite:css', 'effector'])).toThrow('twice')
})
