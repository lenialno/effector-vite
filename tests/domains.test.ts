import { beforeAll, expect, test } from 'vitest'
import { TransformCase, Transformed, run } from './run'

/** other files of the project, `src/model.ts` of a case imports them */
const files = {
  'src/domain.ts': `import { createDomain } from 'effector'
export const app = createDomain()
`,
  'src/main.ts': `import { app } from './domain'
export default app.createDomain('main')
`,
  /** these two import each other */
  'src/shared/index.ts': `export * from './again'
export { app as renamed } from '../domain'
`,
  'src/shared/again.ts': `export * from './index'
export { default as main } from '../main'
`,
  'src/domains.ts': `import { app } from './domain'
export const domains = { app, nested: { users: app.domain() } }
`,
  'src/analytics.ts': `export const analytics = {
  event: () => {},
  store: value => value,
  createStore: value => value,
}
`,
  'src/logger.ts': `import { createDomain } from 'effector-logger'
export const logged = createDomain()
`,
}

const createCase = (code: string, options?: TransformCase['options']) => ({
  files: { 'src/model.ts': code, ...files },
  options,
})

const cases = {
  imported: createCase(`import { app } from './domain'
export const $cart = app.createStore(0)
`),
  forms: createCase(`import * as models from './domain'
import main from './main'
import { renamed, main as byName } from './shared'
import { domains } from './domains'
const $first = models.app.createStore(0)
const $second = main.store(0)
const $third = renamed.createStore<number>(0, { name: 'third' })
const $fourth = byName
  .createStore(0)
const $fifth = domains.app.createStore(0)
const $sixth = domains.nested.users.createStore(0)
const users = renamed.createDomain()
const $seventh = users.createStore(0)
`),
  sameFile: createCase(`import { createDomain } from 'effector'
const domains = { app: createDomain() }
const $cart = domains.app.createStore(0)
`),
  types: createCase(`import * as effector from 'effector'
import type { Domain as AnyDomain } from 'effector'
const createFirst = (domain: AnyDomain) => domain.createStore(0)
function createSecond(domain?: effector.Domain) { return domain!.createStore(0) }
`),
  component: {
    files: {
      'src/model.vue': `<template><p /></template>
<script setup lang="ts">
import { app } from './domain'
const $cart = app.createStore(0, { serialize: { write, read } })
</script>
`,
      ...files,
    },
  },
  /** a tool adds the import of `createDomain` later */
  autoImports: {
    files: {
      'src/model.ts': `import { app } from './auto'\nconst $cart = app.createStore(0)\n`,
      'src/auto.ts': `export const app = createDomain()\n`,
    },
    options: { autoImports: ['createDomain'] },
  },
  /** nothing is lost here, or nobody knows what it is */
  silent: createCase(`import { createDomain, createStore } from 'effector'
import { legacy_createStore as redux } from 'redux'
import { app } from './domain'
import { analytics } from './analytics'
import { logged } from './logger'
import { missing } from './missing'
import type { Domain } from './domain'
const own = createDomain()
const $own = own.createStore(0)
const $sid = app.createStore(0, { sid: 'sid' })
const $ignored = app.createStore(0, { serialize: 'ignore' })
const $config = app.createStore(0, config)
const $spread = app.createStore(0, { ...config })
const $fixed = createStore(0, { domain: app })
const changed = app.createEvent()
analytics.event()
analytics.store(0)
analytics.createStore(0)
redux.createStore(0)
logged.createStore(0)
missing.createStore(0)
window.createStore(0)
const create = (domain, redux: Domain) => [domain.createStore(0), redux.createStore(0)]
`),
  withOption: createCase(
    `import { app } from './domain'\nconst $cart = app.createStore(0)\n`,
    { transformLegacyDomainMethods: true },
  ),
  excluded: createCase(
    `import { app } from './domain'\nconst $cart = app.createStore(0)\n`,
    { exclude: 'src/model.ts' },
  ),
} satisfies Record<string, TransformCase>

let results: Record<keyof typeof cases, Transformed>

beforeAll(async () => {
  results = await run('transform', cases)
})

/** `$cart:2` for every store in the warnings */
const getStores = (name: keyof typeof cases) =>
  results[name].warnings.flatMap(warning =>
    [...warning.matchAll(/([\w$]+) \(src\/model\.\w+(:\d+)\)/g)].map(
      ([, store, line]) => store + line,
    ),
  )

test('a store of an imported domain gets a warning and no sid', () => {
  const { code, warnings } = results.imported

  expect(code).toBe(cases.imported.files['src/model.ts'])
  expect(warnings).toHaveLength(1)
  expect(warnings[0]).toContain(
    'stores without a sid: $cart (src/model.ts:2). Their values from the ' +
      'server are lost, because the plugin knows a domain only by a variable ' +
      'of the file that creates it. Set `transformLegacyDomainMethods: true`, ' +
      'or call `createStore(value, { domain })` of effector.',
  )
})

test('an import may lead to a domain in any way', () => {
  expect(getStores('forms')).toEqual([
    '$first:5',
    '$second:6',
    '$third:7',
    '$fourth:8',
    '$fifth:10',
    '$sixth:11',
    '$seventh:13',
  ])
})

test('a domain in an object of the same file', () => {
  expect(getStores('sameFile')).toEqual(['$cart:3'])
})

test('a parameter with the type of a domain', () => {
  expect(getStores('types')).toEqual(['createFirst:3', 'store:4'])
})

test('a component and a file with automatic imports', () => {
  expect(getStores('component')).toEqual(['$cart:4'])
  expect(getStores('autoImports')).toEqual(['$cart:2'])
})

test('no warning when a value is not lost or it is not a domain', () => {
  expect(results.silent.warnings).toEqual([])
  expect(results.silent.code).toContain('$own = own.createStore(0, {')
  expect(results.silent.code).toContain('{and: { domain: app }, name: "$fixed"')
})

test('no warning with transformLegacyDomainMethods and for a skipped file', () => {
  expect(results.withOption.code).toContain('app.createStore(0, {name: "$cart"')
  expect(results.withOption.warnings).toEqual([])
  expect(results.excluded.warnings).toEqual([])
})
