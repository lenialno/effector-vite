---
description: 'All options of the plugin with default values: factories, include, exclude, hmr, names, places in the code, debug sids, auto imports, domains and forceScope.'
---

# Options

Every option may be left out: `effector()` works without them. The first one to look at is `factories`. Set it if functions of the project create units.

```ts
// vite.config.ts
export default defineConfig({
  plugins: [
    effector({
      factories: ['./src/shared/createCounter'],
      addLoc: true,
    }),
  ],
})
```

| Option                         | Default                | What it does                                                                                                                    |
| ------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `factories`                    | `[]`                   | Modules with functions that create units. See [Factories](./factories.md).                                                      |
| `include`                      | scripts and components | Files to transform                                                                                                              |
| `exclude`                      | `/\/node_modules\//`   | Files to skip. Your value replaces the default one.                                                                             |
| `hmr`                          | `true`                 | Removes subscriptions of the previous version of a module, in dev and in the browser only. See [Hot updates](./hot-updates.md). |
| `addNames`                     | `true`                 | Adds names of variables to units                                                                                                |
| `addLoc`                       | `false`                | Adds the place in the code to units, for effector-inspector                                                                     |
| `debugSids`                    | `false`                | Adds the path and the name of the unit to its sid                                                                               |
| `autoImports`                  | `false`                | For projects where a tool adds imports of effector                                                                              |
| `transformLegacyDomainMethods` | `false`                | Transforms methods of domains that were not made in the same file, `app.createStore()` for example                              |
| `forceScope`                   | `false`                | Makes `useUnit` and other hooks throw if there is no scope above the component                                                  |

## `include` and `exclude`

A glob from the root of the project, a regular expression or an array of them:

```ts
effector({
  exclude: [/\/node_modules\//, 'src/generated/**'],
})
```

## `addNames`

Names are visible in the production build. To hide them, turn the option off and leave `addLoc` and `debugSids` off too: they add names again. Give every `persist` of effector-storage a `key` first: without it the key is the name of the store, and with no name `persist` throws `Key or name is not defined`.

## `autoImports`

Set it if unplugin-auto-import or another tool lets files call `createStore` without an import. Give the list of names that the tool takes from effector:

```ts
effector({
  autoImports: ['createStore', 'createEvent', 'createEffect', 'sample'],
})
```

With `true` every `merge`, `split` or `sample` without an import counts as a function of effector, even if the tool takes it from lodash. A list is safer. A factory still has to be imported.

The [Nuxt module](../frameworks/nuxt.md) sets this option by itself.

## `transformLegacyDomainMethods`

By default the plugin knows a domain only in the file where it is made: `const app = createDomain()`, then `app.createStore(0)`. A store of any other domain gets no sid and loses its value from the server.

The plugin prints a warning with the file and the line of such a store if the import leads to `createDomain()` in a file of the project, or if the domain is a parameter with the type `Domain`. There is no warning if the domain comes from `node_modules`, if a function returned it or if the parameter has no type.

Turn the option on if domains are imported from other files, passed as parameters or returned by functions. Then `something.createStore()` of another library may count as a call of a domain too. If this does not suit you, call `createStore(0, { domain: app })` with `createStore` from effector.

## `forceScope`

Without `<Provider>` or `EffectorScopePlugin` the hook `useUnit($user)` reads the global value and says nothing. On the server it is not the value of the request. With the option the hook throws an error: no scope is found. A test that renders a component without a scope fails too.

| Library                    | Hooks                                                                  |
| -------------------------- | ---------------------------------------------------------------------- |
| `effector-react`           | `useUnit`, `useStore`, `useEvent`, `useList`, `useGate`, `useStoreMap` |
| `effector-solid`           | `useUnit`, `useGate`, `useStoreMap`                                    |
| `effector-vue/composition` | `useUnit`, `useStore`, `useVModel`, `useGate`, `useStoreMap`           |

- Vue needs `effector-vue` 23.3 or newer. In older versions `useUnit` ignores the option, and `useVModel` breaks.
- A call with options of its own stays as it is. `useUnit($user, { forceScope: false })` turns the check off in one place.
- Import hooks from the library itself. A hook that a file of the project exports again is not changed. Automatic imports work only with the [Nuxt module](../frameworks/nuxt.md).
- Hooks inside of libraries from `node_modules` are not changed while `exclude` covers this folder.
