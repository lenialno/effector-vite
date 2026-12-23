# @lenialno/effector-vite

Adds [sids](https://effector.dev/en/explanation/sids/) to [effector](https://effector.dev) units in Vite 8, without Babel. Works with React, Vue, Solid, Svelte, Astro, Vike, Nuxt and plain Rolldown.

`serialize(scope)` and `fork({values})` find a store by its sid. This plugin writes sids at build time with the parser of Rolldown, so a project with SSR does not need `effector/babel-plugin` or `@effector/swc-plugin`. It has no dependencies of its own.

This is a community package, not an official one of the effector team.

## Install

```bash
npm install -D @lenialno/effector-vite
```

It needs Vite 8, effector 23.4 and Node 20.19 or newer. With Vike install it [without `-D`](#vike).

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import {defineConfig} from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

The place in the list does not matter.

## Frameworks

| Framework      | What to add                                               |
| -------------- | --------------------------------------------------------- |
| React          | `[effector(), react()]`                                   |
| React Router   | `[effector(), reactRouter()]`                             |
| TanStack Start | `[effector(), tanstackStart(), react()]`                  |
| Vue            | `[effector(), vue()]`                                     |
| Solid          | `[effector(), solid()]`                                   |
| SolidStart 2   | `[effector(), solidStart(), nitro()]`                     |
| Svelte 5       | `[effector(), svelte()]`                                  |
| SvelteKit      | `[effector(), sveltekit()]`                               |
| Astro          | `vite: {plugins: [effector()]}` in `astro.config.mjs`     |
| Vike           | `[effector(), vike(), react()]` and an [extension](#vike) |
| Nuxt           | a [module](#nuxt) in place of the plugin                  |

How to make a scope for a request and pass its values to the browser: [docs/ssr.md](./docs/ssr.md).

### Vike

The extension creates a scope for every request, provides it to components and sends its values to the browser. There is one for `vike-react` 0.6, `vike-vue` 0.9 and `vike-solid` 0.8 or newer, all with `vike` 0.5 or newer.

The server imports the extension at run time, so it goes to `dependencies`:

```bash
npm install @lenialno/effector-vite
```

```ts
// pages/+config.ts
import type {Config} from 'vike/types'
import vikeReact from 'vike-react/config'
import vikeEffector from '@lenialno/effector-vite/vike/react/config'

export default {
  extends: [vikeReact, vikeEffector],
} satisfies Config
```

For Vue and Solid the paths are `@lenialno/effector-vite/vike/vue/config` and `@lenialno/effector-vite/vike/solid/config`. Bindings are taken from `effector-react`, `effector-vue` or `effector-solid`, so install the one you need. Put the extension in the root config: with `vike-vue` a layout that is already on the page gets no scope from a config of a single page.

The scope is `pageContext.effectorScope` in hooks:

```ts
// pages/item/@id/+data.ts
import {allSettled} from 'effector'
import type {PageContextServer} from 'vike/types'
import {loadItemFx} from '../../../model'

export async function data(pageContext: PageContextServer) {
  await allSettled(loadItemFx, {
    scope: pageContext.effectorScope,
    params: pageContext.routeParams.id,
  })
}
```

Components call `useUnit` as usual. In the browser there is one scope for the whole visit. On navigation it takes the stores that the server changed and keeps the rest.

`+onCreatePageContext` of the project runs before the extension. Call `getScope` there:

```ts
// pages/+onCreatePageContext.server.ts
import {getScope} from '@lenialno/effector-vite/vike'
import {allSettled} from 'effector'
import type {PageContextServer} from 'vike/types'
import {sessionOpened} from '../model'

export async function onCreatePageContext(pageContext: PageContextServer) {
  await allSettled(sessionOpened, {
    scope: getScope(pageContext),
    params: pageContext.headers?.cookie,
  })
}
```

To replace handlers, set your own scope there, before anything reads it: `pageContext.effectorScope = fork({handlers: [[loadItemFx, mock]]})`. In the browser only the first one counts, because it lives for the whole visit. In `+onPrerenderStart` every copy of `pageContext`, for example one for each locale, gets a scope of its own that starts from the scope of the original.

In `+Head` and `+title` of `vike-solid` there is no `<Provider>`. Read a store with `pageContext.effectorScope.getState($user)`.

The React extension sets `injectScriptsAt: 'HTML_END'`. With `stream: true` a store may change under a late `<Suspense>`, and its value is known only at the end of HTML.

### Nuxt

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@lenialno/effector-vite/nuxt'],
})
```

The module needs Nuxt 4.5 and `effector-vue` 23.2 or newer. It adds sids and makes a scope for every request:

```vue
<script setup lang="ts">
const {$effectorScope: scope} = useNuxtApp()
await callOnce(() => allSettled(pageOpened, {scope}))
const user = useUnit($user)
</script>
```

A page from `routeRules` with `prerender`, `swr` or `isr` brings its values too, both on the first load and on navigation.

These functions need no import:

- from `effector`: `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`, `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`
- from `effector-vue/composition`: `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`

TypeScript does not see them in the `shared` folder, so import them there from `effector`.

Options go to the `effector` key. All options of the plugin work there. Two more are `autoImports: false`, which turns auto imports off, and `scope: false`, for a project that makes scopes itself.

### What goes to the browser

Vike and Nuxt send every changed store that has a sid. Set `serialize: 'ignore'` for a store with a secret.

- `Date`, `Map`, `Set` and `BigInt` keep their type.
- An object with `toJSON` becomes what it returns, another instance of a class becomes a plain object. In Nuxt a [payload plugin](https://nuxt.com/docs/4.x/api/composables/use-nuxt-app#payload) keeps the class.
- A store with a value that cannot be sent, a function for example, is left out, and the server prints its sid.
- An error keeps `name`, `message`, `code`, `status`, `data` and other fields of its own. The stack, `cause`, the request and its headers stay on the server.

### Rolldown and tsdown

```ts
// rolldown.config.ts
import effector from '@lenialno/effector-vite/rolldown'

export default {
  input: 'src/index.ts',
  external: ['effector'],
  plugins: [effector()],
}
```

A library built this way ships with sids inside. Its users do not have to transform it.

## Options

```ts
effector({
  factories: ['./src/shared/createCounter', '@acme/effector-kit'],
})
```

| Option                         | Default              | What it does                                                                                         |
| ------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------- |
| `factories`                    | `[]`                 | Modules with functions that create units. Every call gets its own sids. See below.                   |
| `include`                      | scripts, components  | Files to transform                                                                                   |
| `exclude`                      | `/\/node_modules\//` | Files to skip. Your value replaces the default one.                                                  |
| `hmr`                          | `true`               | Removes subscriptions of the previous version of a module on a hot update. Dev and the browser only. |
| `addNames`                     | `true`               | Adds names of variables to units                                                                     |
| `addLoc`                       | `false`              | Adds the place in the code to units, for effector-inspector                                          |
| `debugSids`                    | `false`              | Adds the path and the name of the unit to its sid                                                    |
| `autoImports`                  | `false`              | For projects where a tool adds imports of effector: the list of names that it adds, or `true`        |
| `transformLegacyDomainMethods` | `false`              | Transforms `anything.createStore()`, not only methods of a domain from the same file                 |

With `autoImports: true` every `merge`, `split` or `sample` without an import counts as a function of effector, even if the tool takes it from lodash. A list is safer.

### Sids

A sid is a hash of the name of the package, the path of the file inside it and the place in the code. The package is the closest `package.json` with a name. So the server and the client get the same sids even if they are built from different folders of a monorepo.

- Give every package a name of its own: files of two packages with the same name may share sids.
- Keep a `package.json` in a folder with shared code or above it. Without one the path starts at the closest common folder of the file and the project.

### Factories

A function that creates units is one place in the code, so all its calls would share sids. List its module, and each call gets its own:

```ts
// src/shared/createCounter.ts
export const createCounter = () => {
  const inc = createEvent()
  const $count = createStore(0).on(inc, x => x + 1)
  return {$count, inc}
}
```

A path starts from the root of the project. An alias works too. These packages are in the list already: `patronum`, `@farfetched/core`, `@withease/factories`, `effector-action`, `@effector/router`, `@effector-reform/core`, `@effector/reflect`.

## Moving from Babel or SWC

1. Remove `effector/babel-plugin` or `@effector/swc-plugin` from the config. Two transforms in one project give a unit two sids, and one of them is lost.
2. Copy `factories`, `addNames`, `addLoc` and `debugSids`. They mean the same.
3. Set `transformLegacyDomainMethods: true` if domains are imported from another file: `domain.createStore()`. Both old plugins do it by default.
4. If the project has `atomic-router`, add it: `factories: ['atomic-router']`. `effector/babel-plugin` has it in its list, this plugin does not.
5. Build the server and the client again. Sids differ from the ones that Babel gave.

If Babel stays for another plugin, React Compiler for example, only the plugin of effector has to go.

## Limits

- Units in `.mdx` and `.svx` files get no sid. Keep them in `.ts` files.
- After an edit of a model in dev its stores go back to their defaults.
- Vike and other servers with `ssrLoadModule` keep subscriptions of the previous version of a module until a restart. In the browser they are removed.
- A unit from a function called right in the arguments, `sample({clock: createTimer(), target})`, stays after an edit. Add the module of the function to `factories`.
- `domain.onCreateStore(...)` in a function that takes the domain as a parameter runs twice for a new store after an edit of its file. Import the domain instead.
- A function from `createPersist` of effector-storage that comes from another file needs a name that starts with `persist`. With another name it may stop saving after an edit until a reload.
- Workers get sids too. If the project has its own `worker.plugins`, add the plugin there: `worker: {plugins: () => [effector()]}`.
- For `effector/compat` set an alias from `effector` to it. Otherwise libraries bring a second copy of effector.
- In Vue a subscription in a plain `<script>`, `$store.watch(...)` for example, doubles after an edit of the component. Keep it in a `.ts` file.
- TanStack Start splits a route file into parts and may load its units twice. Keep units in a model file, or set `codeSplittingOptions: {defaultBehavior: []}`.
- In Astro units between the `---` lines are created again for every request. Import them from a `.ts` file.
- `<Gate />` of effector-solid 0.23 does not open inside of `<Provider>`. `useGate` works.
- In Vike a store that the server left at its default keeps the value it had in the browser.
- Preact is not checked.

## License

MIT
