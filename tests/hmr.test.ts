import { expect, test } from 'vitest'
import { run } from './run'

const files = {
  'event.ts': `import { createEvent } from 'effector'
export const event = createEvent()
`,
  'model.ts': `import { createStore, sample } from 'effector'
import { event } from './event'
export const $count = createStore(0).on(event, count => count + 1)
sample({ clock: event, fn: () => 'first version' }).watch(version => globalThis.log.push(version))
`,
  'main.ts': `import { event } from './event'
import { $count } from './model'
event()
globalThis.log.push($count.getState())
globalThis.updated?.()
import.meta.hot.accept()
`,
}
const edit = {
  'model.ts': files['model.ts'].replace('first version', 'second version'),
}

/**
 * Vite does not call `dispose` of model.ts, because the update is accepted by
 * main.ts, so the region of the first version has to be cleared by the second.
 */
test('subscriptions of the previous version are removed', async () => {
  expect(await run('hmr', { files, edit })).toEqual([
    'first version',
    1,
    'second version',
    1,
  ])
})

/**
 * The old version of a module on the server may still answer a request, so
 * nothing is cleared there.
 */
test.each([{ options: { hmr: false } }, { consumer: 'server' }])(
  'they stay with %j',
  async input => {
    expect(await run('hmr', { files, edit, ...input })).toEqual([
      'first version',
      1,
      'first version',
      'second version',
      1,
    ])
  },
)

/** old components read old stores until the framework replaces them */
test('stores of the previous version can be read', async () => {
  const model = `import { createStore, createEvent } from 'effector'
import { debounce } from 'patronum'
import { createCounter } from './factory'
export const opened = createEvent()
export const $title = createStore('first')
export const $length = $title.map(title => title.length)
export const $count = createCounter()
`
  const log = await run('hmr', {
    files: {
      'factory.ts': `import { createStore } from 'effector'
export const createCounter = () => createStore(0).map(count => count + 1)
`,
      'model.ts': model,
      'main.ts': `import { fork } from 'effector'
import * as model from './model'
const page = globalThis.page ||= { scope: fork(), stores: [] }
page.stores.push(model.$title, model.$length, model.$count)
globalThis.log.push(page.stores.map(store => page.scope.getState(store)).join())
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    options: { factories: ['./factory'] },
    edit: { 'model.ts': model.replace('first', 'second') },
  })
  delete (globalThis as any).page

  expect(log).toEqual(['first,5,1', 'first,5,1,second,6,1'])
})

test('a removed subscription does not work', async () => {
  const log = await run('hmr', {
    files: {
      'event.ts': files['event.ts'],
      'log.ts': `import { event } from './event'
event.watch(() => globalThis.log.push('watch'))
`,
      'main.ts': `import './log'
import { event } from './event'
event()
globalThis.log.push('main')
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    edit: { 'log.ts': '// nothing is left' },
  })

  expect(log).toEqual(['watch', 'main', 'main'])
})

/** the update removes the import of the module, and nothing loads it again */
test('subscriptions of a module that is not imported any more', async () => {
  const main = `import './log'
import { event } from './event'
event()
import.meta.hot.accept()
`
  const log = await run('hmr', {
    files: {
      'event.ts': files['event.ts'],
      'log.ts': `import { event } from './event'
event.watch(() => globalThis.log.push('watch'))
`,
      'main.ts': main,
    },
    edit: {
      'main.ts': `import { event } from './event'
import.meta.hot.on('vite:beforePrune', () => setTimeout(() => {
  event()
  globalThis.log.push('pruned')
  globalThis.updated()
}))
import.meta.hot.accept()
`,
    },
  })

  expect(log).toEqual(['watch', 'pruned'])
})

/** the first caller of `getSession` is the module that is edited */
test('a shared unit made by a call in the module stays alive', async () => {
  const model = `import { sample } from 'effector'
import { getSession } from './session'
sample({ clock: getSession().$user, fn: () => 'first' }).watch(version => globalThis.log.push(version))
`
  const log = await run('hmr', {
    files: {
      'session.ts': `import { createEvent, createStore } from 'effector'
let session
export function getSession() {
  if (!session) {
    const logged = createEvent()
    session = { logged, $user: createStore('').on(logged, (_, user) => user) }
  }
  return session
}
`,
      'model.ts': model,
      'main.ts': `import './model'
import { getSession } from './session'
const { logged, $user } = getSession()
logged(String(Math.random()))
globalThis.log.push($user.getState() !== globalThis.user)
globalThis.user = $user.getState()
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    edit: { 'model.ts': model.replace('first', 'second') },
  })
  delete (globalThis as any).user

  expect(log).toEqual(['first', true, 'second', true])
})

/**
 * effector-storage works this way: it keeps one unit for a key. The function that
 * asks for it lies in a file without units of its own, and it is called inside
 * of the region of another module.
 */
test('what a factory saves stays in sync after an update', async () => {
  const model = `import { createSaved } from './createSaved'
import { event } from './event'
export const $value = createSaved().on(event, count => count + 1)
globalThis.version = 'first'
`
  const log = await run('hmr', {
    files: {
      'event.ts': files['event.ts'],
      'storage.ts': `import { createEvent } from 'effector'
let changed
export function persist({ store }) {
  if (!changed) {
    changed = createEvent()
    changed.watch(value => globalThis.log.push('saved ' + value))
  }
  store.updates.watch(changed)
}
`,
      'createSaved.ts': `import { createStore } from 'effector'
import { persist } from 'effector-storage/local'
export function createSaved() {
  const $store = createStore(0)
  persist({ store: $store })
  return $store
}
`,
      'model.ts': model,
      'main.ts': `import './model'
import { event } from './event'
event()
globalThis.log.push(globalThis.version)
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    alias: { 'effector-storage/local': 'storage.ts' },
    options: { factories: ['./createSaved'] },
    edit: { 'model.ts': model.replace('first', 'second') },
  })
  delete (globalThis as any).version

  expect(log).toEqual(['saved 1', 'first', 'saved 1', 'second'])
})

/** `unit` is a name of the file, and `createLogger` is called once */
test('callbacks of a domain see their own scope and are removed', async () => {
  const audit = `import { app } from './app'
import { unit } from './event'
let made = 0
const createLogger = () => {
  const id = ++made
  return () => globalThis.log.push('logger ' + id)
}
app.onCreateStore(store => { store.updates.watch(unit) })
app.onCreateStore(createLogger())
function attach() {
  app.onCreateStore(store => { store.updates.watch(() => globalThis.log.push('first')) })
}
attach()
`
  const log = await run<string[]>('hmr', {
    files: {
      'app.ts': `import { createDomain } from 'effector'
export const app = createDomain()
`,
      'event.ts': `import { createEvent } from 'effector'
export const unit = createEvent()
unit.watch(() => globalThis.log.push('unit'))
`,
      'audit.ts': audit,
      'model.ts': `import { createEvent } from 'effector'
import { app } from './app'
export const increment = createEvent()
app.createStore(0).on(increment, count => count + 1)
app.createStore(0).on(increment, count => count + 1)
`,
      'main.ts': `import './audit'
import { increment } from './model'
globalThis.log.push('click')
increment()
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    edit: { 'audit.ts': audit.replace('first', 'second') },
  })
  const [, load, update] = log.join().split(/(?<=click),/)
  const start = log.slice(0, log.indexOf('click'))

  expect(start).toEqual(['logger 1', 'logger 1'])
  expect(
    load
      .split(',')
      .filter(entry => !/logger|click/.test(entry))
      .sort(),
  ).toEqual(['first', 'first', 'unit', 'unit'])
  expect(update.split(',').sort()).toEqual(['second', 'second', 'unit', 'unit'])
})

/** a component keeps the form in its state, and the update does not touch it */
test('a domain made in a function works after an update', async () => {
  const form = `import { createDomain, createEvent } from 'effector'
export const version = createEvent('first')
export function createForm() {
  const domain = createDomain()
  const change = createEvent()
  const reset = createEvent()
  domain.onCreateStore(store => { store.reset(reset) })
  const $name = domain.createStore('').on(change, (_, name) => name)
  return { $name, change, reset }
}
`
  const log = await run<string[]>('hmr', {
    files: {
      'form.ts': form,
      'main.ts': `import { createForm, version } from './form'
const form = globalThis.form ||= createForm()
form.change('a')
globalThis.log.push(version.shortName, form.$name.getState())
form.reset()
globalThis.log.push(form.$name.getState())
globalThis.updated?.()
import.meta.hot.accept()
`,
    },
    edit: { 'form.ts': form.replace('first', 'second') },
  })
  delete (globalThis as any).form

  expect(log).toEqual(['first', 'a', '', 'second', 'a', ''])
})
