import { beforeAll, expect, test } from 'vitest'
import { fork } from 'effector'
import * as reactHooks from 'effector-react'
import * as solidHooks from 'effector-solid'
import * as vueHooks from 'effector-vue/composition'
import { createElement } from 'react'
import { renderToString as renderReact } from 'react-dom/server'
import { createComponent } from 'solid-js'
import { renderToString as renderSolid } from 'solid-js/web'
import { createSSRApp } from 'vue'
import { renderToString as renderVue } from 'vue/server-renderer'
import { TransformCase, Transformed, run } from './run'

/** every way to call a hook, each function runs in a component of its own */
const createFile = (module: string, calls: Record<string, string>) =>
  `import { createStore, createEvent } from 'effector'
import * as hooks from '${module}'
import { ${Object.keys(calls)
    .map(name => name.replace(/\d/, ''))
    .filter((name, index, names) => names.indexOf(name) === index)
    .join(', ')} } from '${module}'
const $list = createStore(['a'])
const opened = createEvent()
const Gate = hooks.createGate()
const config = { store: $list, keys: [], fn: list => list.length }
const components = {
${Object.entries(calls)
  .map(([name, call]) => `  ${name}: () => ${call},\n`)
  .join('')}}
`

const calls = {
  react: {
    useUnit: `useUnit($list)`,
    useUnit1: `useUnit([$list, opened],)`,
    useUnit2: `hooks.useUnit($list)`,
    useStore: `useStore($list)`,
    useEvent: `useEvent(opened)`,
    useList: `useList($list, item => item)`,
    useGate: `useGate(Gate)`,
    useGate1: `useGate(Gate, { id: 1 })`,
    useStoreMap: `useStoreMap($list, list => list.length)`,
    useStoreMap1: `useStoreMap({ store: $list, keys: [], fn: list => list.length })`,
    useStoreMap2: `useStoreMap(config)`,
  },
  solid: {
    useUnit: `useUnit($list)`,
    useGate: `useGate(Gate)`,
    useStoreMap: `useStoreMap($list, list => list.length)`,
    useStoreMap1: `useStoreMap(config)`,
  },
  vue: {
    useUnit: `useUnit($list)`,
    useStore: `useStore($list)`,
    useVModel: `useVModel($list)`,
    useGate: `useGate(Gate)`,
    useGate1: `useGate(Gate, () => ({ id: 1 }))`,
    useStoreMap: `useStoreMap($list, list => list.length)`,
    useStoreMap1: `useStoreMap(config)`,
  },
}

const options = { forceScope: true, addNames: false }

const cases = {
  react: {
    files: { 'src/App.tsx': createFile('effector-react', calls.react) },
    options,
  },
  solid: {
    files: { 'src/App.tsx': createFile('effector-solid', calls.solid) },
    options,
  },
  vue: {
    files: {
      'src/model.ts': createFile('effector-vue/composition', calls.vue),
    },
    options,
  },
  /** options of the user, and hooks of other modules */
  untouched: {
    files: {
      'src/App.tsx': `import { useUnit, useList, useGate, useStoreMap } from 'effector-react'
import { useUnit as useScopedUnit } from 'effector-react/scope'
import { useStore } from 'zustand'
import { useStoreMap as useVueMap } from 'effector-vue/composition'
useUnit($user, { forceScope: false })
useUnit($user, options)
useUnit(...list)
useList($list, renderItem, {})
useGate(Gate, {}, null)
useScopedUnit($user)
useStore(store)
useVueMap($user, getName, { scope })
`,
    },
    options,
  },
  ownField: {
    files: {
      'src/App.tsx': `import { useStoreMap } from 'effector-react'
useStoreMap({ store: $user, keys: [], fn, forceScope: false })
`,
    },
    options,
  },
  component: {
    files: {
      'src/App.vue': `<script setup lang="ts">
import { useUnit } from 'effector-vue/composition'
import { $user } from './model'
const user = useUnit($user)
</script>
`,
    },
    options,
  },
  byDefault: {
    files: {
      'src/App.tsx': `import { useUnit } from 'effector-react'\nuseUnit($user)`,
    },
  },
} satisfies Record<string, TransformCase>

let results: Record<keyof typeof cases, Transformed>

beforeAll(async () => {
  results = await run('transform', cases)
})

test('a call with options of its own is left as is', () => {
  expect(results.untouched.code).toBe(cases.untouched.files['src/App.tsx'])
  expect(results.ownField.code).toContain(
    `useStoreMap({forceScope: true, ...{ store: $user, keys: [], fn, forceScope: false }})`,
  )
})

test('hooks are left as is by default', () => {
  expect(results.byDefault.code).toBe(cases.byDefault.files['src/App.tsx'])
})

test('hooks in a component of Vue', () => {
  expect(results.component.code).toContain('useUnit($user, {forceScope: true})')
})

test('the code of hooks', () => {
  const show = ({ code }: Transformed) =>
    code.slice(code.indexOf('const components'))

  expect(show(results.react)).toMatchInlineSnapshot(`
    "const components = {
      useUnit: () => useUnit($list, {forceScope: true}),
      useUnit1: () => useUnit([$list, opened], {forceScope: true},),
      useUnit2: () => hooks.useUnit($list, {forceScope: true}),
      useStore: () => useStore($list, {forceScope: true}),
      useEvent: () => useEvent(opened, {forceScope: true}),
      useList: () => useList($list, item => item, {forceScope: true}),
      useGate: () => useGate(Gate, undefined, {forceScope: true}),
      useGate1: () => useGate(Gate, { id: 1 }, {forceScope: true}),
      useStoreMap: () => useStoreMap({store: $list, fn: list => list.length, keys: [], forceScope: true}),
      useStoreMap1: () => useStoreMap({forceScope: true, ...{ store: $list, keys: [], fn: list => list.length }}),
      useStoreMap2: () => useStoreMap({forceScope: true, ...config}),
    }
    "
  `)
  expect(show(results.solid)).toMatchInlineSnapshot(`
    "const components = {
      useUnit: () => useUnit($list, {forceScope: true}),
      useGate: () => useGate(Gate, undefined, {forceScope: true}),
      useStoreMap: () => useStoreMap({store: $list, fn: list => list.length, keys: [], forceScope: true}),
      useStoreMap1: () => useStoreMap({forceScope: true, ...config}),
    }
    "
  `)
  expect(show(results.vue)).toMatchInlineSnapshot(`
    "const components = {
      useUnit: () => useUnit($list, {forceScope: true}),
      useStore: () => useStore($list, {forceScope: true}),
      useVModel: () => useVModel($list, {forceScope: true}),
      useGate: () => useGate(Gate, undefined, {forceScope: true}),
      useGate1: () => useGate(Gate, () => ({ id: 1 }), {forceScope: true}),
      useStoreMap: () => useStoreMap($list, list => list.length, {forceScope: true}),
      useStoreMap1: () => useStoreMap({forceScope: true, ...config}),
    }
    "
  `)
})

/** runs the code with real hooks, `provide` is for a render with a scope */
const render = {
  react(component: any, provide: boolean) {
    const View = () => (component(), null)
    return provide
      ? renderReact(
          createElement(
            reactHooks.Provider,
            { value: fork() },
            createElement(View),
          ),
        )
      : renderReact(createElement(View))
  },
  solid(component: any, provide: boolean) {
    const View = () => (component(), null)
    return renderSolid(() =>
      provide
        ? createComponent(solidHooks.Provider, {
            value: fork(),
            get children() {
              return createComponent(View, {})
            },
          })
        : createComponent(View, {}),
    )
  },
  vue(component: any, provide: boolean) {
    const app = createSSRApp({ setup: () => (component(), () => null) })
    if (provide) app.use(vueHooks.EffectorScopePlugin({ scope: fork() }))
    app.config.warnHandler = () => {}
    return renderVue(app)
  },
}

const hooks = { react: reactHooks, solid: solidHooks, vue: vueHooks }

for (const name of ['react', 'solid', 'vue'] as const) {
  test(`every hook of ${name} needs a scope`, async () => {
    const effector = await import('effector')
    const readComponents = (code: string): Record<string, () => unknown> => {
      const scope = { ...effector, ...hooks[name], hooks: hooks[name] }
      const body = code.replace(/^import .*$/gm, '')
      return new Function(...Object.keys(scope), `${body}return components`)(
        ...Object.values(scope),
      )
    }
    const [source] = Object.values(cases[name].files)
    const plain = readComponents(source)
    const forced = readComponents(results[name].code)

    for (const call of Object.keys(calls[name])) {
      const check = async (component: () => unknown, provide: boolean) =>
        render[name](component, provide)
      await expect(check(plain[call], false), call).resolves.toBeDefined()
      await expect(check(forced[call], true), call).resolves.toBeDefined()
      await expect(check(forced[call], false), call).rejects.toThrow(
        /no scope found/i,
      )
    }
  })
}
