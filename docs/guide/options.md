# Options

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
| `transformLegacyDomainMethods` | `false`                | Transforms `anything.createStore()`, not only methods of a domain from the same file                                            |

## `include` and `exclude`

A glob from the root of the project, a regular expression or an array of them:

```ts
effector({
  exclude: [/\/node_modules\//, 'src/generated/**'],
})
```

## `addNames`

Names are visible in the production build. Turn them off to hide them. Give every `persist` of effector-storage a `key` first: without it the key is the name of the store, and with no name `persist` throws `Key or name is not defined`.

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

By default the plugin knows a domain only in the file where it is made: `const app = createDomain()`, then `app.createStore(0)`. Turn the option on if domains are imported from other files. Then any `something.createStore()` counts as a call of a domain.
