---
description: 'Install the plugin, add it to the config of Vite 8 and check that stores have sids.'
---

# Getting started

After these steps units of effector in the project have a [sid](./sids.md) and a name. By a sid the browser finds the store that the server has filled, and without it the values from the server are lost. Names are for logs and devtools, and `persist` of effector-storage takes its key from them.

It takes one package and one plugin in the config.

## Install

::: code-group

```bash [npm]
npm install -D @lenialno/effector-vite
```

```bash [pnpm]
pnpm add -D @lenialno/effector-vite
```

```bash [yarn]
yarn add -D @lenialno/effector-vite
```

```bash [bun]
bun add -D @lenialno/effector-vite
```

:::

It needs Vite 8, effector 23.4 or newer, and Node 20.19 or 22.12 and newer. With Vike the package goes to `dependencies`, see [Vike](../frameworks/vike.md).

::: tip A new version does not install?
pnpm 11 and newer and Yarn 4.15 and newer skip versions that are less than a day old. Wait a day or ask for the exact version from npmjs.com: `pnpm add -D @lenialno/effector-vite@<version>`. In Yarn add `--no-time-gate` to the command. If pnpm has your own `minimumReleaseAge`, add this version to `minimumReleaseAgeExclude`.

If pnpm has written the version to `pnpm-workspace.yaml`, commit this file too. Without it the install in CI fails until the version is a day old.
:::

## Add it to the config

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

The place in the list does not matter.

::: tip Nuxt
Nuxt has a [module](../frameworks/nuxt.md) in place of the plugin. It also makes a scope for every request.
:::

## If the project has Babel or SWC

Remove `effector/babel-plugin` or `@effector/swc-plugin`. Two transforms in one project give a unit two sids, and one of them is lost. The steps are in [Moving from Babel or SWC](./migration.md).

## Check that it works

Print the sid of a store made by `createStore`, in the browser or on the server:

```ts
import { createStore } from 'effector'

const $count = createStore(0)
console.log($count.sid, $count.shortName)
// mM_t_9no $count
```

Without the plugin the sid is `null`. A store from `$store.map()` has no sid with the plugin either: its value is computed again.

## Error: store should have sid or `serialize: ignore`

effector prints it when `serialize(scope)` meets a changed store without a sid. The value of this store does not get to the browser:

```text
serialize: One or more stores dont have sids, their values are omitted
Error: store should have sid or `serialize: ignore`
```

effector 23.4.0 and 23.4.1 print `Error: unit trace` in the second line.

effector suggests a plugin for Babel or SWC. Here effector-vite takes their place. Check in this order:

1. The plugin is in the config that builds this code. The server build, Vitest and Storybook may have configs of their own.
2. The file imports `createStore` from `effector` itself and is not `.mdx`. If a tool adds the imports, set [`autoImports`](./options.md#autoimports). The other cases are in [Limits](./limits.md).
3. The store belongs to a domain that was not made in the same file. Then set [`transformLegacyDomainMethods`](./options.md#transformlegacydomainmethods).
4. The store comes from a library that was built without sids. The plugin skips `node_modules`. In your own library add sids when you build it, see [Rolldown](../frameworks/rolldown.md). If the library is not yours and ships ES modules, let the plugin read it:

   ```ts
   // vite.config.ts
   export default defineConfig({
     plugins: [effector({ exclude: /\/node_modules\/(?!.*the-library\/)/ })],
     ssr: { noExternal: ['the-library'] },
     optimizeDeps: { exclude: ['the-library'] },
   })
   ```

   If the page is empty in dev and the console says `does not provide an export named`, the library depends on a CommonJS package. Add to `optimizeDeps` the package that the library itself imports, `dayjs` for example: `include: ['the-library > dayjs']`.

   A library that is CommonJS itself gets no sids this way, and dev does not work with these settings.

   If the library exports functions that create units, add its name to [`factories`](./factories.md) too.

If the browser does not need the value, set `serialize: 'ignore'` for the store.

## Next

- The project renders on a server: [Server rendering](./ssr.md) shows where to make a scope and how its values get to the browser.
- Functions of the project create units, `createCounter()` for example: list their modules in [`factories`](./factories.md), or their calls share sids.
- Something else has to be changed: see [Options](./options.md).
