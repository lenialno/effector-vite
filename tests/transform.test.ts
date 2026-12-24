import { beforeAll, expect, test } from 'vitest'
import { SourceMap } from 'module'
import { transformSync } from '@babel/core'
// @ts-expect-error it has no types
import babelPlugin from 'effector/babel-plugin'
import { TransformCase, Transformed, run } from './run'

const units = `import { createStore, createEvent, createEffect, createDomain, restore, combine, sample, forward, guard, attach, split, createApi, merge } from 'effector'
import { createGate } from 'effector-vue/composition'
const event = createEvent()
const named = createEvent('name')
const saveFx = createEffect(() => {})
const $store = createStore(0)
const $config = createStore(0, { skipVoid: false })
const domain = createDomain()
const $restored = restore(event, null)
const $combined = combine($store, $config, (store, config) => store + config)
const sampled = sample({ clock: event, target: saveFx })
forward({ from: event, to: saveFx })
guard({ clock: event, filter: $store, target: saveFx })
const attached = attach({ effect: saveFx })
split(event, { positive: value => value > 0 })
const api = createApi($store, { set: (_, value) => value })
const merged = merge([event, named])
const gate = createGate()
const gateWithName = createGate('gate')
`

const cases = {
  units: { files: { 'src/model.ts': units } },
  options: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\n\nconst $count = createStore(0)`,
    },
    options: { addNames: false, addLoc: true, debugSids: true },
  },
  imports: {
    files: {
      'src/model.ts': `import { createStore as store } from 'effector'
import * as effector from 'effector'
import { createEvent } from 'redux'
import { 'createStore' as byString } from 'effector'
const $first = store(0)
const $second = effector.createStore(0)
const other = createEvent()
function create(store) { return store(0) }
createEffect()
const $third = byString(0)
`,
    },
  },
  domains: {
    files: {
      'src/model.ts': `import { createDomain } from 'effector'
import { app } from './app'
const local = createDomain()
const nested = local.createDomain()
const $first = local.createStore(0)
const opened = nested.event()
const $second = app.createStore(0)
`,
    },
  },
  domainsOfOtherFiles: {
    files: {
      'src/model.ts': `import { app } from './app'
const $count = app.createStore(0)
const isOwn = app.hasOwnProperty('id')
`,
    },
    options: { transformLegacyDomainMethods: true },
  },
  /** `createDomain` of another library */
  domainNamesake: {
    files: {
      'src/model.ts': `import { createDomain } from 'effector-logger'
const domain = createDomain()
const $count = domain.createStore(0)
`,
    },
  },
  names: {
    files: {
      'src/model.ts': `import { createEvent } from 'effector'
model.field = createEvent()
const list = { key: createEvent(), 'some key': createEvent(), [computed]: createEvent() }
class Model { field = createEvent() }
const { pattern } = { ...createEvent() }
const create = () => { return createEvent() }
`,
    },
  },
  arguments: {
    files: {
      'src/model.ts': `import { createStore, createEvent, combine, attach, restore } from 'effector'
const $first = createStore((1, 2))
const opened = createEvent( // comment
)
const $second = createStore(0,)
const $third = createStore(...parameters)
const $fourth = createStore?.(0)
const $fifth = createStore<string>('' as string)!
combine()
createStore()
createStore(0, ...parameters)
restore(opened)
attach(...parameters)
`,
    },
  },
  factories: {
    files: {
      'src/model.ts': `import { debounce } from 'patronum'
import { throttle } from 'patronum/throttle'
import { createCounter } from './lib/counter'
import { createTimer } from '@/lib/timer'
import { createForm } from '@acme/forms'
import { other } from './lib/other'
const debounced = debounce({ source, timeout: 1 })
const throttled = throttle({ source, timeout: 1 })
const counter = createCounter()
const timer = createTimer()
const form = createForm()
const plain = other()
`,
      'src/lib/counter.ts': '',
      'src/lib/timer/index.ts': '',
      'src/lib/other.ts': '',
    },
    options: {
      factories: [
        './src/lib/counter',
        'src/lib/timer',
        '@acme/forms',
        './src/lib/missing',
      ],
    },
    alias: { '@': 'src' },
  },
  asyncFactories: {
    files: {
      'src/model.ts': `import { createQuery } from '@farfetched/core'
async function load() {
  const query = createQuery(await config(), async () => await 1)
}
`,
    },
  },
  libraries: {
    files: {
      'src/model.ts': [
        '@effector-reform/core',
        '@effector/reflect',
        '@effector/router',
        '@farfetched/core',
        '@withease/factories',
        'effector-action',
        'patronum',
        'patronum/debounce',
        '@effector/router-vue',
        'effector-storage/local',
      ]
        .map(
          (name, index) =>
            `import { factory${index} } from '${name}'\nfactory${index}()\n`,
        )
        .join(''),
    },
  },
  factoryAlias: {
    files: {
      'src/model.ts': `import { first } from '@entities/counter'
import { second } from './entities/counter'
import { third } from './entities/other'
first()
second()
third()
`,
      'src/entities/counter.ts': '',
      'src/entities/other.ts': '',
    },
    options: { factories: ['@entities/counter'] },
    alias: { '@entities': 'src/entities' },
  },
  /** the import is written as in `factories` and leads to another file */
  factoryNamesake: {
    files: {
      'src/pages/page.ts': `import { createCounter } from './counter'\ncreateCounter()`,
      'src/pages/counter.ts': '',
      'counter.ts': '',
    },
    options: { factories: ['./counter'] },
  },
  gluedFactory: {
    files: {
      'src/model.ts': `import { debounce } from 'patronum'\nfunction start() { return(debounce)(1) }`,
    },
  },
  shadows: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
const real = createStore(0)
const inObject = ({ createStore }) => createStore(1)
const inArray = ([createStore]) => createStore(1)
const inDefault = (createStore = 1) => createStore(1)
const inRest = (...createStore) => createStore(1)
const inName = function createStore() { createStore(1) }
try {} catch (createStore) { createStore(1) }
class Model { static { var createStore; createStore(1) } }
{ class createStore {} createStore(1) }
{ createStore(1); function createStore() {} }
{ const { x: { y: createStore } } = {}; createStore(1) }
{ enum createStore {} createStore(1) }
namespace inner { var createStore; createStore(1) }
for (let createStore = 0; real; ) createStore(1)
switch (real) { case 1: let createStore; createStore(1) }
for (const createStore of []) createStore(1)
function inFunction() { createStore(1); if (real) { var createStore } }
createStore(2)
`,
    },
  },
  autoImportsOff: {
    files: { 'src/model.ts': 'const $count = createStore(0)' },
  },
  autoImports: {
    files: {
      'src/model.ts': `const $count = createStore(0)
const gate = createGate()
const createEvent = () => {}
const own = createEvent()
`,
    },
    options: { autoImports: true },
  },
  autoImportsList: {
    files: {
      'src/model.ts': `const $count = createStore(0)\nconst all = merge([opened, closed])`,
    },
    options: { autoImports: ['createStore'] },
  },
  include: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\ncreateStore(0)`,
    },
    options: { include: 'src/**' },
  },
  exclude: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\ncreateStore(0)`,
    },
    options: { exclude: ['src/**'] },
  },
  component: {
    files: {
      'src/App.vue': `<script lang="ts">
import { createStore } from 'effector'
const $count = createStore(0)
</script>
<template><p>{{ $count }}</p></template>
<script setup lang="ts">
import { debounce } from 'patronum'
const $count = createStore(0)
const debounced = debounce($count, 1)
</script>
`,
    },
  },
  /** Vue puts all imports of a component above both scripts */
  componentImports: {
    files: {
      'src/App.vue': `<script>
export const $count = createStore(0)
export const own = debounce($count, 1)
</script>
<script setup>
import { createStore } from 'effector'
const debounce = () => {}
</script>
`,
    },
  },
  decorator: {
    files: {
      'src/model.ts': `@register export class Model {}\nconst created = createEvent()`,
    },
    /** nothing is imported, so the class is the first statement */
    options: { autoImports: true },
    isHot: true,
  },
  templateEdit: {
    files: {
      'src/App.vue': `<template>
  <p>text</p>
</template>
<script setup>
import { createStore } from 'effector'
const $count = createStore(0)
</script>
`,
    },
  },
  templateEditBefore: {
    files: {
      'src/App.vue': `<template><p>text</p></template>
<script setup>
import { createStore } from 'effector'
const $count = createStore(0)
</script>
`,
    },
  },
  /** a component as a string, `?raw` in the import */
  rawComponent: {
    files: {
      'src/App.vue?raw': `export default "<script>import { createStore } from 'effector'; createStore(0)</script>"`,
    },
  },
  brokenComponent: {
    files: {
      'src/App.vue': `<script>\nimport { createStore } from 'effector'\ncreateStore(\n</script>`,
    },
  },
  offsets: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\r\nconst $first = createStore('текст 😀'), $second = createStore(value)\r\nthrow $second\r\n`,
    },
  },
  hot: {
    files: {
      'src/model.ts': `'use strict'
import { createStore, sample } from 'effector'
import { event } from './event'
export const $count = createStore(0).on(event, count => count + 1)
sample({ clock: event, target: $count })
export const create = () => createStore(0)
const list = [1].map(item => item)
`,
    },
    isHot: true,
  },
  hotArguments: {
    files: {
      'src/model.ts': `import { combine, createDomain, createStore } from 'effector'
const domain = createDomain()
const $first = combine(createStore(0), await load(), calculate)
const $second = domain.createStore(items.map(calculate))
`,
    },
    isHot: true,
  },
  hotAutoImports: {
    files: {
      'src/Counter.tsx': `import { useUnit } from 'effector-vue/composition'
import { $count, login } from './model'
const session = useSession()
login.watch(log)
export const Counter = defineComponent({ setup: () => useUnit($count) })
`,
    },
    isHot: true,
  },
  /** `on` of another library */
  hotShared: {
    files: {
      'src/model.ts': `import { createStore, createEvent, sample } from 'effector'
import { persist } from 'effector-storage/local'
import { getSession, Timer } from './session'
import { load } from './load'
const opened = createEvent()
sample({ clock: getSession().closed, target: opened })
sample({ clock: wrap(new Timer(createEvent()).tick), source: [1].map(() => getSession()) })
sample({ clock: opened, fn: load(await getSession()) })
persist({ store: createStore(0), key: 'count' })
export const save = (store, key) => { persist({ store, key }); getSession() }
function wrap(unit) { return unit }
`,
    },
    isHot: true,
  },
  hotPersist: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
import { persist } from '@effector-storage/idb-keyval'
export function createPersisted(key) {
  const $store = createStore(null)
  persist({ store: $store, key })
  return $store
}
`,
    },
    isHot: true,
  },
  hotDomain: {
    files: {
      'src/model.ts': `import { app } from './app'
app.onCreateEffect(effect => effect.fail.watch(report))
app.onCreateStore(createLogger())
app.onCreateStore(...hooks)
calendar.onCreateEvent({ title: 'a' })
export function attach(props) {
  app.onCreateStore(store => store.watch(report))
  props.onCreateEvent({ title: 'a' })
}
`,
    },
    isHot: true,
  },
  hotOwnDomain: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
import { app } from './app'
export function createForm(domain) {
  const form = app.createDomain()
  form.onCreateStore(store => store.reset(reset))
  domain.onCreateStore(store => store.reset(reset))
}
class Form {
  domain = app.createDomain()
  init() { this.domain.onCreateStore(store => store.reset(reset)) }
}
`,
    },
    isHot: true,
  },
  hotWithoutEffector: {
    files: {
      'src/model.ts': `import { i18n } from './i18n'
i18n.on('change', log)
export const mount = () => i18n.onCreateEvent(event => log(event))
`,
    },
    isHot: true,
    isEffectorInstalled: false,
  },
  hotOptional: {
    files: {
      'src/model.ts': `import { createStore, sample } from 'effector'
import { createMock, load } from './mock'
const ids = data?.ids.split(',').map(Number).sort()
const value = domain?.createStore(0).on(load(), update).updates
sample({ clock: createMock?.().events, target: load()?.finished })
const other = domain?.createStore(0).on(await load(), update).updates
`,
    },
    isHot: true,
  },
  hotCreatePersist: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
import { createPersist } from 'effector-storage/local'
const persist = createPersist({ keyPrefix: 'app/' })
const $count = createStore(0)
persist({ store: $count, key: 'count' })
const save = (store, key) => persist({ store, key })
`,
    },
    isHot: true,
  },
  hotSharedPersist: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
import { persist, persistLocal, persistent } from './persist'
const save = store => [persist({ store }), persistLocal({ store }), persistent()]
`,
    },
    isHot: true,
  },
  hotCompat: {
    files: {
      'src/model.ts': `import { createStore } from 'effector/compat'
import { debounce } from 'patronum'
const $count = createStore(0)
const debounced = debounce($count, 1)
`,
    },
    isHot: true,
  },
  hotPrune: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'
const $count = createStore(0)
import.meta.hot?.prune(() => {})
`,
    },
    isHot: true,
  },
  solidScope: {
    files: {
      'src/model.ts': `import { createGate } from 'effector-solid/scope'\nconst gate = createGate({})`,
    },
  },
  typeAssertion: {
    files: {
      'src/model.ts': `import { createStore, createDomain } from 'effector'
const domain = <any>createDomain()
const $first = domain.createStore(0)
const $second = (<typeof createStore>createStore)(0)
`,
    },
  },
  hotEmitter: {
    files: {
      'src/socket.ts': `function start() { socket.on('open', log) }\nstart()`,
    },
    isHot: true,
  },
  hotSubscription: {
    files: {
      'src/log.ts': `import { login } from './model'
function start() { login.watch(log) }
start()
`,
    },
    isHot: true,
  },
  /** the extension is only in the query */
  virtual: {
    files: {
      'manifest?id=src/model.ts': `import { createStore } from 'effector'\nconst $count = createStore(0)`,
    },
  },
  cached: {
    files: {
      '.vite/deps/lib.js': `import { createStore } from 'effector'\nconst $count = createStore(0)`,
    },
  },
  hotFunctions: {
    files: {
      'src/model.ts': `import { createStore, createEffect } from 'effector'
import { getApi } from './api'
const create = () => createStore(0)
const $first = create()
const $second = (() => createStore(0))()
;['third', 'fourth'].forEach(() => create())
const api = getApi()
const pages = import.meta.glob('./pages/*.ts')
class Model { static field = create() }
const loadFx = createEffect(async () => { await load() })
`,
    },
    isHot: true,
  },
  hotClasses: {
    files: {
      'src/counter.ts': `import { login } from './model'
import { Remote } from './remote'
class Counter { constructor() { login.watch(log) } }
const counter = new Counter()
const remote = new Remote()
const map = new Map()
`,
    },
    isHot: true,
  },
  /** React Refresh and routers have to find these calls */
  hotJsx: {
    files: {
      'src/View.tsx': `import { login } from './model'
import { createFileRoute } from '@tanstack/react-router'
login.watch(log)
const withFrame = View => () => <div><View /></div>
const Framed = withFrame(() => <p />)
export const Route = createFileRoute('/')({ component: Framed })
`,
    },
    isHot: true,
  },
  hotUnused: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\nexport const create = () => createStore(0)`,
    },
    isHot: true,
  },
  hotWithoutImport: {
    files: {
      'src/model.ts': `import { event } from './event'\nevent.watch(log)`,
    },
    isHot: true,
  },
  hotWithoutUnits: {
    files: {
      'src/model.ts': `// effector\nconst list = [1].map(item => item)`,
    },
    isHot: true,
  },
  hotComponent: {
    files: {
      'src/App.vue': `<script>\nimport { createStore } from 'effector'\nexport const $count = createStore(0)\n</script>`,
    },
    isHot: true,
  },
  sameLine: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\nconst list = [createStore(0), createStore(0)]`,
    },
  },
  takenName: {
    files: {
      'src/model.ts': `import { debounce } from 'patronum'\nconst _withFactory = 1\nconst debounced = debounce(_withFactory)`,
    },
  },
  circular: {
    files: {
      'src/model.ts': `import { createDomain } from 'effector'\nvar first = second, second = first\nfirst.createStore(0)`,
    },
  },
  hotOff: {
    files: {
      'src/model.ts': `import { createStore } from 'effector'\nconst $count = createStore(0)`,
    },
    options: { hmr: false },
    isHot: true,
  },
} satisfies Record<string, TransformCase>

let results: Record<keyof typeof cases, Transformed>

beforeAll(async () => {
  results = await run('transform', cases)
})

/** sids are random strings here, the tests below compare them */
const show = (name: keyof typeof cases) =>
  results[name].code
    .replace(/sid: "[\w-]{8}/g, 'sid: "...')
    /** hmr.test.ts runs it */
    .replace(
      /(function _effectorRegion\(hot, isKept\) ){.*?hot.effectorKept : hot.effectorRegion}/,
      '$1{...}',
    )

const getSids = (name: keyof typeof cases) =>
  [...results[name].code.matchAll(/sid: "([^"]+)"/g)].map(match => match[1])

const isUntouched = (name: keyof typeof cases) => {
  const { files } = cases[name]
  return results[name].code === Object.values(files)[0]
}

test('every method gets a sid and a name', async () => {
  expect(show('units')).toMatchInlineSnapshot(`
    "import { createStore, createEvent, createEffect, createDomain, restore, combine, sample, forward, guard, attach, split, createApi, merge } from 'effector'
    import { createGate } from 'effector-vue/composition'
    const event = createEvent({name: "event", sid: "..."})
    const named = createEvent('name', {name: "named", sid: "..."})
    const saveFx = createEffect(() => {}, {name: "saveFx", sid: "..."})
    const $store = createStore(0, {name: "$store", sid: "..."})
    const $config = createStore(0, {and: { skipVoid: false }, name: "$config", sid: "..."})
    const domain = createDomain({name: "domain", sid: "..."})
    const $restored = restore(event, null, {name: "$restored", sid: "..."})
    const $combined = combine({and: [$store, $config, (store, config) => store + config], or: {name: "$combined", sid: "..."}})
    const sampled = sample({and: [{ clock: event, target: saveFx }], or: {name: "sampled", sid: "..."}})
    forward({and: { from: event, to: saveFx }, or: {sid: "..."}})
    guard({and: [{ clock: event, filter: $store, target: saveFx }], or: {sid: "..."}})
    const attached = attach({and: { effect: saveFx }, or: {name: "attached", sid: "..."}})
    split({and: [event, { positive: value => value > 0 }], or: {sid: "..."}})
    const api = createApi({and: [$store, { set: (_, value) => value }], or: {sid: "..."}})
    const merged = merge([event, named], {name: "merged", sid: "..."})
    const gate = createGate({and: [], or: {name: "gate", sid: "..."}})
    const gateWithName = createGate({and: ['gate'], or: {name: "gateWithName", sid: "..."}})
    "
  `)
  const sids = getSids('units')
  expect(new Set(sids).size).toBe(17)
})

test('the code is the same as from effector/babel-plugin', async () => {
  const print = (code: string, plugins: any[] = []) =>
    transformSync(code, {
      plugins,
      babelrc: false,
      configFile: false,
      filename: '/src/model.js',
    })!.code!.replace(/sid: "[^"]+"/g, 'sid')

  expect(print(results.units.code)).toBe(print(units, [babelPlugin]))
})

test('addNames, addLoc and debugSids', async () => {
  expect(show('options')).toMatchInlineSnapshot(`
    "import { createStore } from 'effector'

    const $count = createStore(0, {loc: {file: "/src/model.ts", line: 3, column: 15}, sid: "...:/src/model.ts:$count"})"
  `)
})

test('only functions of effector are changed', async () => {
  expect(show('imports')).toMatchInlineSnapshot(`
    "import { createStore as store } from 'effector'
    import * as effector from 'effector'
    import { createEvent } from 'redux'
    import { 'createStore' as byString } from 'effector'
    const $first = store(0, {name: "$first", sid: "..."})
    const $second = effector.createStore(0, {name: "$second", sid: "..."})
    const other = createEvent()
    function create(store) { return store(0) }
    createEffect()
    const $third = byString(0, {name: "$third", sid: "..."})
    "
  `)
})

test('methods of a domain created in the file', async () => {
  expect(show('domains')).toMatchInlineSnapshot(`
    "import { createDomain } from 'effector'
    import { app } from './app'
    const local = createDomain({name: "local", sid: "..."})
    const nested = local.createDomain({name: "nested", sid: "..."})
    const $first = local.createStore(0, {name: "$first", sid: "..."})
    const opened = nested.event({name: "opened", sid: "..."})
    const $second = app.createStore(0)
    "
  `)
  expect(isUntouched('domainNamesake')).toBe(true)
})

test('methods of any object with transformLegacyDomainMethods', async () => {
  expect(show('domainsOfOtherFiles')).toMatchInlineSnapshot(`
    "import { app } from './app'
    const $count = app.createStore(0, {name: "$count", sid: "..."})
    const isOwn = app.hasOwnProperty('id')
    "
  `)
})

test('names', async () => {
  expect(show('names')).toMatchInlineSnapshot(`
    "import { createEvent } from 'effector'
    model.field = createEvent({name: "field", sid: "..."})
    const list = { key: createEvent({name: "key", sid: "..."}), 'some key': createEvent({name: "some key", sid: "..."}), [computed]: createEvent({sid: "..."}) }
    class Model { field = createEvent({name: "field", sid: "..."}) }
    const { pattern } = { ...createEvent({sid: "..."}) }
    const create = () => { return createEvent({sid: "..."}) }
    "
  `)
})

test('forms of arguments', async () => {
  expect(show('arguments')).toMatchInlineSnapshot(`
    "import { createStore, createEvent, combine, attach, restore } from 'effector'
    const $first = createStore((1, 2), {name: "$first", sid: "..."})
    const opened = createEvent( // comment
    {name: "opened", sid: "..."})
    const $second = createStore(0, {name: "$second", sid: "..."},)
    const $third = createStore(...parameters, {name: "$third", sid: "..."})
    const $fourth = createStore?.(0, {name: "$fourth", sid: "..."})
    const $fifth = createStore<string>('' as string, {name: "$fifth", sid: "..."})!
    combine()
    createStore()
    createStore(0, ...parameters)
    restore(opened)
    attach(...parameters)
    "
  `)
})

test('factories are found by name, path and alias', async () => {
  expect(show('factories')).toMatchInlineSnapshot(`
    "import {withFactory as _withFactory, withFactory as _withFactory_1, withFactory as _withFactory_2, withFactory as _withFactory_3, withFactory as _withFactory_4} from 'effector';import { debounce } from 'patronum'
    import { throttle } from 'patronum/throttle'
    import { createCounter } from './lib/counter'
    import { createTimer } from '@/lib/timer'
    import { createForm } from '@acme/forms'
    import { other } from './lib/other'
    const debounced = _withFactory({sid: "...", name: "debounced", method: "debounce", fn: () => debounce({ source, timeout: 1 })})
    const throttled = _withFactory_1({sid: "...", name: "throttled", method: "throttle", fn: () => throttle({ source, timeout: 1 })})
    const counter = _withFactory_2({sid: "...", name: "counter", method: "createCounter", fn: () => createCounter()})
    const timer = _withFactory_3({sid: "...", name: "timer", method: "createTimer", fn: () => createTimer()})
    const form = _withFactory_4({sid: "...", name: "form", method: "createForm", fn: () => createForm()})
    const plain = other()
    "
  `)
  expect(results.factories.warnings.join()).toContain(
    'factory "./src/lib/missing" is not found from <root>',
  )
})

test('a factory with await in its arguments', async () => {
  expect(show('asyncFactories')).toMatchInlineSnapshot(`
    "import {withFactory as _withFactory} from 'effector';import { createQuery } from '@farfetched/core'
    async function load() {
      const query = _withFactory({sid: "...", name: "query", method: "createQuery", fn: ((..._withFactoryArgs) => () => createQuery(..._withFactoryArgs))(await config(), async () => await 1)})
    }
    "
  `)
})

test('libraries that are factories by default', async () => {
  expect(show('libraries').match(/^.*\(\)}?\)?$/gm)).toEqual([
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(index =>
      expect.stringContaining(`fn: () => factory${index}()`),
    ),
    'factory8()',
    'factory9()',
  ])
})

test('an entry with an alias covers every import of the file', async () => {
  const calls = show('factoryAlias').split('\n').slice(3, 6)

  expect(calls).toEqual([
    expect.stringContaining('fn: () => first()'),
    expect.stringContaining('fn: () => second()'),
    'third()',
  ])
})

test('a relative entry is not compared with the text of an import', async () => {
  expect(isUntouched('factoryNamesake')).toBe(true)
})

test('an added import goes before the decorator of an exported class', async () => {
  expect(show('decorator')).toMatch(/^import .*}@register export class Model/)
})

test('a wrapper does not stick to the keyword before it', async () => {
  expect(show('gluedFactory')).toContain('return _withFactory({')
})

test('a local name hides the import', async () => {
  const calls = show('shadows').match(/createStore\(\d.*?\)/g)!

  expect(calls.filter(call => call.includes('sid'))).toEqual([
    'createStore(0, {name: "real", sid: "..."})',
    'createStore(2, {sid: "..."})',
  ])
})

test('a function without import is left alone', async () => {
  expect(isUntouched('autoImportsOff')).toBe(true)
})

test('autoImports', async () => {
  expect(show('autoImports')).toMatchInlineSnapshot(`
    "const $count = createStore(0, {name: "$count", sid: "..."})
    const gate = createGate({and: [], or: {name: "gate", sid: "..."}})
    const createEvent = () => {}
    const own = createEvent()
    "
  `)
})

/** another tool may take `merge` from lodash */
test('autoImports as a list of names', async () => {
  expect(show('autoImportsList')).toBe(
    `const $count = createStore(0, {name: "$count", sid: "..."})\nconst all = merge([opened, closed])`,
  )
})

test('the gate of effector-solid/scope has no place for a sid', async () => {
  expect(isUntouched('solidScope')).toBe(true)
})

test('a type assertion in angle brackets', async () => {
  expect(getSids('typeAssertion')).toHaveLength(3)
})

test('include and exclude are relative to the root', async () => {
  expect(getSids('include')).toHaveLength(1)
  expect(isUntouched('exclude')).toBe(true)
})

test('both scripts of a component', async () => {
  expect(show('component')).toMatchInlineSnapshot(`
    "<script lang="ts">
    import { createStore } from 'effector'
    const $count = createStore(0, {name: "$count", sid: "..."})
    </script>
    <template><p>{{ $count }}</p></template>
    <script setup lang="ts">
    import {withFactory as _withFactory} from 'effector';import { debounce } from 'patronum'
    const $count = createStore(0, {name: "$count", sid: "..."})
    const debounced = _withFactory({sid: "...", name: "debounced", method: "debounce", fn: () => debounce($count, 1)})
    </script>
    "
  `)
  /** the units have the same place in their scripts and the same name */
  expect(new Set(getSids('component')).size).toBe(3)
})

test('imports of script setup work in the other script', async () => {
  expect(show('componentImports')).toContain(
    'export const $count = createStore(0, {name: "$count", sid: "..."})',
  )
  expect(show('componentImports')).toContain('own = debounce($count, 1)')
})

/**
 * Vue compares the scripts to tell a template edit, which keeps the state of
 * the component, from a script edit, which does not.
 */
test('an edit of the template does not change sids', async () => {
  expect(getSids('templateEdit')).toEqual(getSids('templateEditBefore'))
})

test('a syntax error is left to Vue', async () => {
  expect(isUntouched('brokenComponent')).toBe(true)
})

test('a component imported as a string is not touched', async () => {
  expect(isUntouched('rawComponent')).toBe(true)
})

test('source map leads to the original place', async () => {
  const { code, map } = results.offsets
  const lines = code.split('\n')
  const source = Object.values(cases.offsets.files)[0].split('\n')
  for (const [line, word] of [
    [1, 'value'],
    [1, '$second'],
    [2, 'throw'],
  ] as const) {
    const entry = new SourceMap(map).findEntry(line, lines[line].indexOf(word))
    expect(entry).toMatchObject({
      originalLine: line,
      originalColumn: source[line].indexOf(word),
    })
  }
})

test('hmr puts units of the module into a region', async () => {
  expect(show('hot')).toMatchInlineSnapshot(`
    "'use strict'
    import {createNode as _createNode, clearNode as _clearNode, withRegion as _withRegion} from 'effector';function _effectorRegion(hot, isKept) {...}import { createStore, sample } from 'effector'
    import { event } from './event'
    export const $count = _withRegion(_effectorRegion(import.meta.hot), () => createStore(0, {name: "$count", sid: "..."}).on(event, count => count + 1))
    _withRegion(_effectorRegion(import.meta.hot), () => sample({and: [{ clock: event, target: $count }], or: {sid: "..."}}))
    export const create = () => createStore(0, {name: "create", sid: "..."})
    const list = _withRegion(_effectorRegion(import.meta.hot), () => [1].map(item => item))
    "
  `)
  expect(show('hotWithoutImport')).toContain(
    '_withRegion(_effectorRegion(import.meta.hot), () => event.watch(log))',
  )
})

/** `_withRegion` opens before the call and closes after everything else */
test('hmr keeps the order of insertions', async () => {
  expect(show('hotArguments').split('\n').slice(2)).toEqual([
    'const $first = combine({and: [_withRegion(_effectorRegion(import.meta.hot), () => createStore(0, {name: "$first", sid: "..."})), await load(), calculate], or: {name: "$first", sid: "..."}})',
    'const $second = _withRegion(_effectorRegion(import.meta.hot), () => domain.createStore(items.map(calculate), {name: "$second", sid: "..."}))',
    '',
  ])
})

/**
 * unplugin-auto-import writes the import later. @vitejs/plugin-vue-jsx finds a
 * component by the call of `defineComponent`, and `useSession` may return units
 * that other modules use too.
 */
test('hmr leaves automatic imports and macros', async () => {
  const code = show('hotAutoImports')

  expect(code).toContain('export const Counter = defineComponent({')
  expect(code).toContain('const session = useSession()')
  expect(code).toContain(
    '_withRegion(_effectorRegion(import.meta.hot), () => login.watch(log))',
  )
})

test('hmr removes subscriptions made in a local function', async () => {
  expect(show('hotSubscription')).toContain(
    '_withRegion(_effectorRegion(import.meta.hot), () => start())',
  )
})

/**
 * A function of another module may make its units on the first call and give
 * them to everyone later, so an update of this module must not clear them.
 */
test('hmr keeps units that belong to other modules', async () => {
  const own = '_withRegion(_effectorRegion(import.meta.hot), () => '
  const kept = '_withRegion(_effectorRegion(import.meta.hot, true), () => '
  const code = show('hotShared')
    .replaceAll(own, 'own(')
    .replaceAll(kept, 'kept(')

  expect(code.split('\n').slice(4, 10)).toEqual([
    'const opened = own(createEvent({name: "opened", sid: "..."}))',
    'own(sample({and: [{ clock: kept(getSession()).closed, target: opened }], or: {sid: "..."}}))',
    'own(sample({and: [{ clock: wrap(kept(new Timer(own(createEvent({name: "clock", sid: "..."})))).tick), source: [1].map(() => getSession()) }], or: {sid: "..."}}))',
    'sample({and: [{ clock: opened, fn: load(await getSession()) }], or: {sid: "..."}})',
    `persist({ store: own(createStore(0, {name: "store", sid: "..."})), key: 'count' })`,
    'export const save = (store, key) => { kept(persist({ store, key })); getSession() }',
  ])
})

/** effector-storage has one store for a key, whoever asks for it */
test('hmr keeps what a function of the file saves', async () => {
  expect(show('hotPersist')).toContain(
    '  _withRegion(_effectorRegion(import.meta.hot, true), () => persist({ store: $store, key }))',
  )
})

/** the callback runs when another module creates a unit */
test('hmr covers callbacks of a domain', async () => {
  const own = '_withRegion(_effectorRegion(import.meta.hot), () => '
  const hook = '(hook => (...args) => own(hook(...args)))'
  const lines = show('hotDomain').replaceAll(own, 'own(').split('\n').slice(1)

  expect(lines).toEqual([
    `own(app.onCreateEffect(${hook}(effect => effect.fail.watch(report))))`,
    `own(app.onCreateStore(${hook}(createLogger())))`,
    `own(app.onCreateStore(${hook}(...hooks)))`,
    `own(calendar.onCreateEvent({ title: 'a' }))`,
    'export function attach(props) {',
    `  app.onCreateStore(${hook}(store => store.watch(report)))`,
    `  props.onCreateEvent({ title: 'a' })`,
    '}',
    '',
  ])
})

/** a component may keep what the function returned after an edit of its file */
test('hmr leaves callbacks of a domain made in a function', async () => {
  expect(show('hotOwnDomain')).not.toContain('hook =>')
})

/** an import that Vite does not find breaks the page */
test('hmr leaves a file that cannot import effector', async () => {
  expect(isUntouched('hotWithoutEffector')).toBe(true)
})

/**
 * `user?.read().name` gives undefined without `user`, and
 * `wrap(user?.read()).name` throws.
 */
test('hmr keeps an optional chain in one piece', async () => {
  const own = '_withRegion(_effectorRegion(import.meta.hot), () => '
  const kept = '_withRegion(_effectorRegion(import.meta.hot, true), () => '
  const code = show('hotOptional')
    .replaceAll(own, 'own(')
    .replaceAll(kept, 'kept(')

  expect(code.split('\n').slice(2)).toEqual([
    `const ids = own(data?.ids.split(',').map(Number).sort())`,
    'const value = own(domain?.createStore(0).on(kept(load()), update).updates)',
    'own(sample({and: [{ clock: kept(createMock?.().events), target: kept(load())?.finished }], or: {sid: "..."}}))',
    'const other = domain?.createStore(0).on(await load(), update).updates',
    '',
  ])
})

test('hmr keeps what a function made by createPersist saves', async () => {
  const code = show('hotCreatePersist')

  expect(code).toContain(`\npersist({ store: $count, key: 'count' })`)
  expect(code).toContain(
    '=> _withRegion(_effectorRegion(import.meta.hot, true), () => persist({ store, key }))',
  )
})

/** a project has one `persist` with its `keyPrefix` for all models */
test('hmr keeps what persist from a file of the project saves', async () => {
  const kept = '_withRegion(_effectorRegion(import.meta.hot, true), () => '

  expect(show('hotSharedPersist').replaceAll(kept, 'kept(')).toContain(
    '[kept(persist({ store })), kept(persistLocal({ store })), persistent()]',
  )
})

test('helpers come from the same copy of effector', async () => {
  const [line] = show('hotCompat').split('\n')

  expect(line).toContain(
    `withRegion as _withRegion, withFactory as _withFactory} from 'effector/compat';`,
  )
  expect(line).not.toContain(`from 'effector';`)
})

/** Vite keeps one callback for a module */
test('hmr leaves prune to the file that uses it', async () => {
  const isPruned = (name: 'hot' | 'hotPrune') =>
    results[name].code.includes('hot.prune?.(clear)')

  expect(isPruned('hot')).toBe(true)
  expect(isPruned('hotPrune')).toBe(false)
})

test('hmr leaves on and reset of other libraries', async () => {
  expect(isUntouched('hotEmitter')).toBe(true)
})

test('hmr covers classes of the file', async () => {
  const lines = show('hotClasses').split('\n').slice(3)

  expect(lines).toEqual([
    'const counter = _withRegion(_effectorRegion(import.meta.hot), () => new Counter())',
    'const remote = new Remote()',
    'const map = new Map()',
    '',
  ])
})

test('hmr leaves components and routes', async () => {
  const lines = show('hotJsx').split('\n').slice(3)

  expect(lines).toEqual([
    'const withFrame = View => () => <div><View /></div>',
    'const Framed = withFrame(() => <p />)',
    "export const Route = createFileRoute('/')({ component: Framed })",
    '',
  ])
})

/** the folder of the cache is outside of node_modules here */
test('a dependency bundled by Vite is not touched', async () => {
  expect(isUntouched('cached')).toBe(true)
})

test('a virtual module with a file in the query is not touched', async () => {
  expect(isUntouched('virtual')).toBe(true)
})

/** a function of another module may return a unit that this one only uses */
test('hmr covers local functions and leaves imported ones', async () => {
  const lines = show('hotFunctions').split('\n').slice(3)
  const isWrapped = lines.map(line => line.includes('_withRegion('))

  expect(isWrapped).toEqual([
    true, // create()
    true, // (() => createStore(0))()
    true, // forEach
    false, // getApi()
    false, // import.meta.glob
    false, // a field of a class
    true, // createEffect
    false,
  ])
})

test('no hmr code without units, in components and with hmr: false', async () => {
  expect(show('hotUnused')).not.toContain('import.meta.hot')
  expect(isUntouched('hotWithoutUnits')).toBe(true)
  expect(show('hotComponent')).not.toContain('import.meta.hot')
  expect(show('hotOff')).not.toContain('import.meta.hot')
})

test('units in one line have different sids', async () => {
  expect(new Set(getSids('sameLine')).size).toBe(2)
})

test('an added import does not take a name of the file', async () => {
  expect(show('takenName')).toContain('withFactory as _withFactory1')
})

test('a variable that refers to itself is not a domain', async () => {
  expect(isUntouched('circular')).toBe(true)
})

/**
 * solid-refresh accepts an update of any file with a component, and importers
 * would keep units that are cleared.
 */
test('importers of units from a component file of Solid are updated', async () => {
  const View = 'export const View = () => <p />'
  const files: Record<string, string> = {
    store: `export const $count = createStore(0)\n${View}`,
    hook: `const $count = createStore(0)\nexport const useCount = () => useUnit($count)\n${View}`,
    list: `const $count = createStore(0)\nexport { $count, View }`,
    gate: 'export const Gate = createGate()',
    byDefault: 'export default createStore(0)',
    parts:
      'export const { set } = createApi(createStore(0), { set: (_, value) => value })',
    component: `const $count = createStore(0)\n${View}\nexport const SIZE = 1`,
    wrapped: `const $count = createStore(0)\nexport const View = lazy(() => import('./Panel'))`,
    named: `const $count = createStore(0)\nfunction View() {}\nexport default View\nexport { View }`,
    types: `const $count = createStore(0)\nexport type { Props } from './props'\nexport type Size = 1\nexport { format } from './format'`,
  }
  const find = async (plugins: string[], extension = 'tsx') => {
    const results = await run<Record<string, Transformed>>(
      'transform',
      Object.fromEntries(
        Object.keys(files).map(name => [
          name,
          {
            files: {
              [`src/${name}.${extension}`]: `import { createStore, createApi } from 'effector'
import { createGate } from 'effector-solid'
${files[name]}`,
            },
            isHot: true,
            plugins,
          },
        ]),
      ),
    )
    return Object.keys(results).filter(name =>
      results[name].code.includes('hot.invalidate()'),
    )
  }

  expect(await find(['solid'])).toEqual([
    'store',
    'hook',
    'list',
    'gate',
    'byDefault',
    'parts',
  ])
  expect(await find([])).toEqual([])
})

test('no hmr code in a build', async () => {
  const [code] = await run<string[]>('vite', {
    files: {
      'main.ts': `import { createStore } from 'effector'\nexport const $count = createStore(0)`,
    },
  })

  expect(code).toContain('sid: ')
  expect(code).not.toContain('withRegion')
})
