import { compile } from 'svelte/compiler'
import { beforeAll, expect, test } from 'vitest'
import { run } from './run'
import type { TransformCase, Transformed } from './run'

const store = `import { createStore } from 'effector'
const count = createStore(0)`

const cases = {
  svelte: {
    files: {
      'src/Counter.svelte': `<!-- <script>import { createStore } from 'effector'; createStore(1)</script> -->
<svelte:head><script>createStore(2)</script></svelte:head>
<script lang="ts" module>
${store}
</script>

<script lang="ts" generics="T extends { name: string }">
import { debounce } from 'patronum'
let { id }: { id: number } = $props()
const count = createStore(id)
const later = debounce($count, 1)
$: double = $later * 2
</script>

<p>{$count}</p>
<style lang="scss">$gap: 1px; p { b { margin: $gap } }</style>
`,
    },
  },
  svelteOldModule: {
    files: {
      'src/Old.svelte': `<script context=module lang=ts>\n${store}\n</script>`,
    },
  },
  /** the first tag is not a script of the component in all of them */
  svelteNested: {
    files: {
      'src/Card.svelte': `<div><script src="https://example.com/widget.js"></script></div>
<script lang="ts">\n${store} as Store<number>\n</script>
<style lang="scss">$gap: 1px; p { b { margin: $gap } }</style>`,
    },
  },
  svelteString: {
    files: {
      'src/Card.svelte': `{@html '<script type="application/ld+json">{}</' + 'script>'}
<script>\n${store}\n</script>`,
    },
  },
  svelteSpaces: {
    files: {
      'src/Card.svelte': `<script context= "module">\n${store}\n</script>`,
    },
  },
  svelteGenerics: {
    files: {
      'src/Card.svelte': `<script lang="ts" generics="T extends module">\n${store}\n</script>
<script module>\n${store}\n</script>`,
    },
  },
  /** Pug is not markup for the parser */
  sveltePug: {
    files: {
      'src/Card.svelte': `<template lang="pug">\np(class="{a" b)\n</template>
<script>\n${store}\n</script>`,
    },
  },
  /** one script with TypeScript makes the whole component TypeScript */
  svelteOneLang: {
    files: {
      'src/Card.svelte': `<script module>\n${store} as Store<number>\n</script>
<script lang="typescript">\nconst other = createStore<number>(0)\n</script>`,
    },
  },
  svelteFactories: {
    files: {
      'src/Card.svelte': `<script module>
import { debounce } from 'patronum'
const slow = debounce(typed, 1)
</script>
<script>
const fast = debounce(typed, 1)
</script>`,
    },
  },
  svelteHot: {
    files: {
      'src/Card.svelte': `<script module>\nimport { typed } from './model'\ntyped.watch(log)\n</script>
<script>\ntyped.watch(log)\n</script>`,
    },
    isHot: true,
  },
  svelteModule: { files: { 'src/counter.svelte.ts': store } },
  sveltePart: {
    files: { 'src/App.svelte?svelte&type=style&lang.css': `/* ${store} */` },
  },
  astroScript: {
    files: {
      'src/pages/index.astro?astro&type=script&index=1&lang.ts': `${store} as Store<number>`,
    },
  },
  astroPage: {
    files: {
      'src/pages/index.astro': store,
      'package.json': '{}',
    },
    options: { addLoc: true },
  },
  astroContainer: { files: { 'src/pages/index.astro?container': store } },
  astroStyle: {
    files: {
      'src/pages/index.astro?astro&type=style&index=0&lang.css': `/* ${store} */`,
    },
  },
  astroSource: { files: { 'src/pages/index.astro?raw': store } },
  gates: {
    files: {
      'src/gates.ts': `import { createGate as react } from 'effector-react'
import { createGate as solid } from 'effector-solid'
const Gate = react()
const Other = solid({ name: 'own' })
`,
    },
  },
} satisfies Record<string, TransformCase>

let results: Record<keyof typeof cases, Transformed>

beforeAll(async () => {
  results = await run('transform', cases)
})

const show = (name: keyof typeof cases) =>
  results[name].code.replace(/sid: "[\w-]{8}/g, 'sid: "...')

const getSids = (name: keyof typeof cases) =>
  [...results[name].code.matchAll(/sid: "([^"]+)"/g)].map(match => match[1])

/** runes, `$store` and `$:` are left to Svelte */
test('both scripts of a Svelte component', () => {
  expect(show('svelte')).toMatchInlineSnapshot(`
    "<!-- <script>import { createStore } from 'effector'; createStore(1)</script> -->
    <svelte:head><script>createStore(2)</script></svelte:head>
    <script lang="ts" module>
    import { createStore } from 'effector'
    const count = createStore(0, {name: "count", sid: "..."})
    </script>

    <script lang="ts" generics="T extends { name: string }">
    import {withFactory as _withFactory} from 'effector';import { debounce } from 'patronum'
    let { id }: { id: number } = $props()
    const count = createStore(id, {name: "count", sid: "..."})
    const later = _withFactory({sid: "...", name: "later", method: "debounce", fn: () => debounce($count, 1)})
    $: double = $later * 2
    </script>

    <p>{$count}</p>
    <style lang="scss">$gap: 1px; p { b { margin: $gap } }</style>
    "
  `)
  expect(new Set(getSids('svelte')).size).toBe(3)
})

test('a module script of Svelte 4 and a .svelte.ts file', () => {
  expect(getSids('svelteOldModule')).toHaveLength(1)
  expect(getSids('svelteModule')).toHaveLength(1)
})

test('styles of a component are not touched', () => {
  expect(getSids('sveltePart')).toHaveLength(0)
})

test('scripts of Svelte below markup', () => {
  expect(getSids('svelteNested')).toHaveLength(1)
  expect(getSids('svelteString')).toHaveLength(1)
  expect(getSids('svelteSpaces')).toHaveLength(1)
  expect(getSids('sveltePug')).toHaveLength(1)
})

test('attributes of a Svelte script', () => {
  expect(new Set(getSids('svelteGenerics')).size).toBe(2)
  expect(getSids('svelteOneLang')).toHaveLength(2)
})

/** the same import in both scripts is an error in Svelte */
test('factories in both scripts of a Svelte component', () => {
  const { code } = results.svelteFactories

  expect(() => compile(code, {})).not.toThrow()
  expect(getSids('svelteFactories')).toHaveLength(2)
})

/** the other script runs for every instance */
test('hmr covers a module script of Svelte', () => {
  const [module, instance] = results.svelteHot.code.split('</script>')

  expect(module).toContain('() => typed.watch(log))')
  expect(instance).toContain('\ntyped.watch(log)')
})

test('a client script of an Astro page', () => {
  expect(getSids('astroScript')).toHaveLength(1)
})

/** lines of compiled code are of no use, so there is no `loc` */
test('an Astro component', () => {
  expect(show('astroPage')).toContain(
    'createStore(0, {name: "count", sid: "..."})',
  )
  expect(getSids('astroContainer')).toEqual(getSids('astroPage'))
  expect(getSids('astroStyle')).toHaveLength(0)
  expect(getSids('astroSource')).toHaveLength(0)
})

test('gates of React and Solid', () => {
  expect(show('gates')).toMatchInlineSnapshot(`
    "import { createGate as react } from 'effector-react'
    import { createGate as solid } from 'effector-solid'
    const Gate = react({and: [], or: {name: "Gate", sid: "..."}})
    const Other = solid({and: [{ name: 'own' }], or: {name: "Other", sid: "..."}})
    "
  `)
})
