import { expect, test } from 'vitest'
import { Project, run } from './run'

const files = {
  'counter.ts': `import { createEvent, createStore } from 'effector'
export function createCounter() {
  const add = createEvent<number>()
  const $value = createStore(0).on(add, (value, amount) => value + amount)
  return { add, $value }
}
`,
  'model.ts': `import { createEffect, createEvent, createStore, sample } from 'effector'
import { createCounter } from './counter'
export const opened = createEvent<number>()
export const loadFx = createEffect(async (id: number) => 'user ' + id)
export const $user = createStore('').on(loadFx.doneData, (_, name) => name)
export const first = createCounter()
export const second = createCounter()
sample({ clock: opened, target: [loadFx, first.add] })
sample({ clock: loadFx.done, fn: () => 5, target: second.add })
`,
  'App.vue': `<script lang="ts">
import { createEvent, createStore } from 'effector'
export const renamed = createEvent<string>()
export const $title = createStore('initial').on(renamed, (_, title) => title)
</script>
<script setup lang="ts">
import { useUnit } from 'effector-vue/composition'
import { $user, first, second } from './model'
const [title, user, one, two] = useUnit([$title, $user, first.$value, second.$value])
</script>
<template><p>{{ title }}|{{ user }}|{{ one }}|{{ two }}</p></template>
`,
  'units.ts': `import { $title } from './App.vue'
import { $user, first, second } from './model'
export const stores = { $title, $user, first: first.$value, second: second.$value }
export const sids = Object.fromEntries(Object.entries(stores).map(([name, store]) => [name, store.sid]))
export { sids as default }
`,
  'server.ts': `import { allSettled, fork, serialize } from 'effector'
import { EffectorScopePlugin } from 'effector-vue/composition'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App, { renamed } from './App.vue'
import { opened } from './model'
export { sids } from './units'
export async function render() {
  const scope = fork()
  await allSettled(opened, { scope, params: 7 })
  await allSettled(renamed, { scope, params: 'from server' })
  const app = createSSRApp(App).use(EffectorScopePlugin({ scope }))
  return { html: await renderToString(app), values: serialize(scope) }
}
`,
  'client.ts': `import { fork } from 'effector'
import { stores } from './units'
export { sids } from './units'
export function hydrate(values: Record<string, unknown>) {
  const scope = fork({ values })
  return Object.values(stores).map((store: any) => scope.getState(store))
}
`,
}

type Result = {
  html: string
  values: Record<string, unknown>
  hydrated: unknown[]
  sids: Record<'client' | 'server' | 'dev', Record<string, string>>
}

test('state of the server gets to the client by sids', async () => {
  const project: Project = { files, options: { factories: ['./counter'] } }

  const { html, values, hydrated, sids } = await run<Result>('ssr', project)

  expect(html).toContain('<p>from server|user 7|7|5</p>')
  expect(hydrated).toEqual(['from server', 'user 7', 7, 5])
  expect(sids.server).toEqual(sids.client)
  expect(sids.dev).toEqual(sids.client)
  expect(Object.keys(values).sort()).toEqual(Object.values(sids.client).sort())
})
