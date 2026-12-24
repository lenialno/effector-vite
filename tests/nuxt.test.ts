import { beforeAll, expect, test, vi } from 'vitest'
import * as effector from 'effector'
import type { Scope } from 'effector'
import * as composition from 'effector-vue/composition'
import * as devalue from 'devalue'
import * as runtime from '../src/nuxt/runtime'
import { NuxtCase, run } from './run'

const store = `import { createStore } from 'effector'
export const $count = createStore(0)
`
const calls = `import { createCounter } from '../shared/utils/createCounter'
import { createCounter as same } from '#shared/utils/createCounter'
createCounter()
same()
`

const project = {
  files: {
    'shared/count.ts': store,
    'shared/auto.ts': `export const $count = createStore(0)
export const gate = createGate()
`,
    'shared/config.ts': `const config = useRuntimeConfig()
`,
    'shared/explicit.ts': `import { createStore } from '#imports'
const $count = createStore(0)
`,
    'shared/skipped/count.ts': `export const $count = createStore(0)
`,
    'shared/utils/createCounter.ts': store,
    'app/page.ts': calls,
    'app/explicit.ts': `import { createStore } from '#imports'
const $count = createStore(0)
`,
    'server/api.ts': `const event = createEvent(request, response)
`,
    'modules/auth/runtime/server/api.ts': `const event = createEvent(request, response)
`,
    '.nuxt/dist/server/count.mjs': `import { createStore } from 'effector'
const $count = createStore(0, {sid: 'from vite'})
`,
    'node_modules/.pnpm/layer/app/count.ts': store,
    'node_modules/.pnpm/layer/app/createCounter.ts': store,
    'node_modules/.pnpm/layer/app/page.ts': `import { createCounter } from './createCounter'
createCounter()
`,
    'node_modules/.pnpm/layer/shared/count.ts': `export const $count = createStore(0)
`,
    'node_modules/.pnpm/layer/node_modules/lib/count.ts': store,
    'node_modules/lib/count.ts': store,
  },
  layers: ['node_modules/layer'],
  links: { 'node_modules/layer': 'node_modules/.pnpm/layer' },
  options: {
    factories: [
      './shared/utils/createCounter',
      './node_modules/.pnpm/layer/app/createCounter',
    ],
  },
} satisfies NuxtCase

type Result = {
  result: Record<
    keyof typeof project.files,
    { vite?: string; nitro?: string; windows?: string }
  >
  calls: Record<string, any[]>
  vite: any
  plugins: { src: string; mode?: string }[]
}

let output: Result

beforeAll(async () => {
  output = await run<Result>('nuxt', project)
})

/** `nuxt build` gives `shared` to Nitro, and Vite sees it for the client only */
test('shared has the same sids after Vite and after Nitro', () => {
  const { vite, nitro } = output.result['shared/count.ts']

  expect(vite).toMatch(/createStore\(0, \{name: "\$count", sid: ".{8}"\}\)/)
  expect(nitro).toBe(vite)
})

/** Nuxt adds the import to the module of Vite, Nitro knows only its own list */
test('Nitro gets the automatic imports of shared', () => {
  const { vite, nitro } = output.result['shared/auto.ts']

  expect(nitro).toBe(
    `import {createStore as createStore} from 'effector';` +
      `import {createGate as createGate} from 'effector-vue/composition';${vite}`,
  )
})

/** the list of Nuxt has functions that Nitro takes from another place */
test('Nitro gets no other imports', () => {
  const { result } = output

  expect(result['shared/config.ts']).toEqual({})
  expect(result['shared/explicit.ts'].nitro).toBe(
    result['shared/explicit.ts'].vite,
  )
})

test('they are added to a file that is left out by exclude', async () => {
  const { result } = await run<Result>('nuxt', {
    ...project,
    options: { exclude: ['shared/skipped/**'] },
  })

  const { vite, nitro } = result['shared/skipped/count.ts']
  expect(vite).toBeUndefined()
  expect(nitro).toBe(
    `import {createStore as createStore} from 'effector';${project.files['shared/skipped/count.ts']}`,
  )
})

/** the root of Vite is `app`, and an import of `#shared` has no extension */
test('a path of a factory starts from the folder of nuxt.config', () => {
  const { vite, nitro } = output.result['app/page.ts']

  expect(vite).toContain('fn: () => createCounter()')
  expect(vite).toContain('fn: () => same()')
  expect(nitro).toBe(vite)
})

test('a function imported from #imports', () => {
  expect(output.result['app/explicit.ts'].vite).toContain(
    'createStore(0, {name: "$count", sid: ',
  )
})

test('forceScope with automatic imports', async () => {
  const { result } = await run<Result>('nuxt', {
    files: { 'app/page.ts': `const count = useUnit($count)\n` },
    options: { forceScope: true },
  } satisfies NuxtCase)

  expect(result['app/page.ts'].vite).toBe(
    `const count = useUnit($count, {forceScope: true})\n`,
  )
})

test('createEvent of h3 is not touched', () => {
  const { result } = output

  expect(result['server/api.ts'].nitro).toBeUndefined()
  expect(result['modules/auth/runtime/server/api.ts'].nitro).toBeUndefined()
})

test('the output of Vite is not transformed again', () => {
  expect(output.result['.nuxt/dist/server/count.mjs'].nitro).toBeUndefined()
})

/** pnpm makes a symlink of a layer, and bundlers work with real paths */
test('a layer in node_modules is a part of the project', () => {
  const { result } = output
  const { vite, nitro } = result['node_modules/.pnpm/layer/app/count.ts']

  expect(vite).toContain('sid: ')
  expect(nitro).toBe(vite)
  expect(result['node_modules/.pnpm/layer/shared/count.ts'].nitro).toMatch(
    /^import \{createStore as createStore\} from 'effector';.*\n?/,
  )
  expect(result['node_modules/.pnpm/layer/node_modules/lib/count.ts']).toEqual(
    {},
  )
  expect(result['node_modules/lib/count.ts']).toEqual({})
})

/** Rollup of Nitro gives `C:\\app\\shared`, and the folders of Nuxt have `/` */
test('Nitro does the same with paths of Windows', () => {
  for (const { nitro, windows } of Object.values(output.result)) {
    expect(windows).toBe(nitro)
  }
})

test('a factory that lies in a layer', () => {
  expect(output.result['node_modules/.pnpm/layer/app/page.ts'].vite).toContain(
    'fn: () => createCounter()',
  )
})

test('scope and imports', () => {
  const { calls, vite } = output

  expect(calls.addPluginTemplate.map(({ filename }) => filename)).toEqual([
    'effector.server.mjs',
    'effector.client.mjs',
  ])
  /** a function of the project with the same name has a higher priority */
  expect(calls.addImports.flat()).toContainEqual({
    name: 'useUnit',
    from: 'effector-vue/composition',
    priority: -100,
  })
  expect(vite.optimizeDeps.include).toEqual(['effector-vue/composition'])
})

/** a view transition would hold a navigation between the two */
test('payloads are read right after Nuxt has written them', () => {
  expect(output.plugins).toEqual([
    { src: '/nuxt/dist/app/plugins/revive-payload.client.js' },
    { src: '/nuxt/dist/app/plugins/payload.client.js' },
    { src: '/effector.payload.mjs', mode: 'client' },
    { src: '/nuxt/dist/app/plugins/view-transitions.client.js' },
  ])
})

test('scope and autoImports can be turned off', async () => {
  const { calls } = await run<Result>('nuxt', {
    ...project,
    options: { scope: false, autoImports: false },
  })

  expect(Object.keys(calls)).toEqual([])
})

type Payload = { data: { $effector?: any } }

/** runs a plugin that the module adds, `modules` is what its imports give */
function start(index: number, payload: Payload) {
  const modules: Record<string, unknown> = {
    '#app': { defineNuxtPlugin: (plugin: any) => plugin },
    effector,
    'effector-vue/composition': composition,
    runtime,
    devalue,
  }
  function load({ code }: { code: string }) {
    const body = code
      .replace(/from "[^"]+runtime\.js"/, "from 'runtime'")
      .replace(/import (.+) from ('.+')/g, 'const $1 = modules[$2]')
      .replace('export default', 'return')
    // eslint-disable-next-line no-new-func
    return Function('modules', body)(modules)
  }
  const { enforce, setup } = load(output.calls.addPluginTemplate[index])
  const use = vi.fn()
  const hooks: Record<string, () => void> = {}
  let opened = (to: object) => {}
  const guards: ((to: object) => void)[] = []
  const app = {
    payload,
    static: { data: {} as Payload['data'] },
    ssrContext: {
      '~payloadReducers': {
        Money: (value: unknown) => value instanceof Money && value.sum,
      },
    },
    vueApp: { use },
    hook: (name: string, callback: () => void) => (hooks[name] = callback),
    $router: {
      beforeEach: (callback: typeof opened) => (opened = callback),
      beforeResolve: (callback: (to: object) => void) => guards.push(callback),
    },
  }
  const { provide } = setup(app)
  load(output.calls.addTemplate[0]).setup(app)
  /** plugins of the project may need the scope */
  expect(enforce).toBe('pre')
  expect(use).toHaveBeenCalledTimes(1)
  return {
    app,
    hooks,
    scope: provide.effectorScope as Scope,
    open: (fullPath: string) => opened({ fullPath }),
    guards,
    resolve(fullPath: string) {
      const to = { fullPath }
      for (const guard of guards) guard(to)
    },
  }
}

class Money {
  constructor(readonly sum: number) {}
}

const { allSettled, createEvent, createStore, createWatch, serialize } =
  effector
const change = createEvent<Record<string, unknown>>()
const [$first, $second] = ['first', 'second'].map(sid =>
  createStore<any>(0, { sid }).on(change, (value, values) =>
    sid in values ? values[sid] : value,
  ),
)

/** what the page writes and what the browser reads */
async function render(values: Record<string, unknown>) {
  const payload: Payload = { data: {} }
  const { scope, hooks } = start(0, payload)
  await allSettled(change, { scope, params: values })
  hooks['app:rendered']()
  const text = devalue.stringify(payload, {
    Money: value => value instanceof Money && value.sum,
  })
  return devalue.parse(text, { Money: sum => new Money(sum) }) as Payload
}

test('a scope goes from the server to the browser', async () => {
  const error = Object.assign(new TypeError('no'), { code: 'E', retry() {} })
  const { scope } = start(
    1,
    await render({ first: error, second: new Money(5) }),
  )

  expect(String(scope.getState($first))).toBe('TypeError: no')
  expect(scope.getState($first).code).toBe('E')
  /** the project has a payload plugin for it */
  expect(scope.getState($second)).toEqual(new Money(5))
})

/** Nuxt would answer 500 */
test('a value that the payload cannot hold', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  class User {
    name = 'Bob'
  }

  const { data } = await render({ first: () => {}, second: [new User()] })

  expect(data.$effector).toEqual({ values: { second: [{ name: 'Bob' }] } })
  expect(log).toHaveBeenCalledTimes(1)
  expect(log.mock.calls[0][0]).toContain('"first" is not sent to the browser')
  log.mockRestore()
})

/** Nuxt loads only `data` of a prerendered page when a link leads to it */
test('a link to a prerendered page gives new values', async () => {
  const page = start(1, await render({ first: 1 }))
  const { app, hooks, scope } = page
  function navigate() {
    page.open('/next')
    page.resolve('/next')
  }
  hooks['app:created']()
  expect(scope.getState($first)).toBe(1)
  const seen: unknown[] = []
  createWatch({ unit: $first, scope, fn: value => seen.push(value) })

  app.static.data = (await render({ first: 2 })).data
  navigate()
  expect(scope.getState($first)).toBe(2)
  expect(seen).toEqual([])
  hooks['page:loading:end']()
  expect(seen).toEqual([2])

  /** the next page has no payload, and the user has changed the store */
  await allSettled(change, { scope, params: { first: 3 } })
  navigate()
  expect(serialize(scope)).toMatchObject({ first: 3 })
})

/** a slow network and a click on another link */
test('values of a cancelled navigation are dropped', async () => {
  const { app, hooks, open, resolve, scope } = start(1, { data: {} })
  hooks['app:created']()
  open('/slow')
  open('/plain')
  resolve('/plain')
  app.static.data = (await render({ first: 2 })).data
  resolve('/slow')
  expect(scope.getState($first)).toBe(0)
  open('/other')
  resolve('/other')
  expect(scope.getState($first)).toBe(0)

  /** the middleware of the next page is still at work */
  open('/slow')
  hooks['page:loading:start']()
  app.static.data = (await render({ first: 2 })).data
  resolve('/slow')
  expect(scope.getState($first)).toBe(0)

  /** a double click, Nuxt writes the values of both before the first hook */
  open('/slow')
  open('/slow')
  app.static.data = (await render({ first: 2 })).data
  resolve('/slow')
  resolve('/slow')
  expect(scope.getState($first)).toBe(2)
})

/** a view transition or a hook of the project holds a navigation */
test('a cancelled navigation does not touch the values of the next one', async () => {
  const { app, guards, hooks, open, scope } = start(1, { data: {} })
  hooks['app:created']()
  const [take, apply] = guards
  const [first, second] = [{ fullPath: '/first' }, { fullPath: '/second' }]

  open('/first')
  app.static.data = (await render({ first: 1 })).data
  take(first)
  open('/second')
  app.static.data = (await render({ first: 2 })).data
  take(second)
  apply(first)
  expect(scope.getState($first)).toBe(0)
  apply(second)
  expect(scope.getState($first)).toBe(2)

  /** the values of the first one come last */
  open('/first')
  open('/second')
  app.static.data = (await render({ first: 3 })).data
  take(second)
  app.static.data = (await render({ first: 1 })).data
  take(first)
  apply(second)
  apply(first)
  expect(scope.getState($first)).toBe(3)
})
