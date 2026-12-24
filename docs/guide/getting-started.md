# Getting started

The plugin adds a [sid](./sids.md) and a name to units of effector while Vite builds the project. Server rendering needs sids, and names help in logs and in devtools.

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
pnpm and Yarn skip versions that are less than a day old. Wait a day or ask for the exact version, `pnpm add -D @lenialno/effector-vite@0.1.1`. Yarn also needs this version in `npmPreapprovedPackages`, and pnpm with your own `minimumReleaseAge` needs it in `minimumReleaseAgeExclude`.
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

## Check that it works

Print the sid of a store made by `createStore`, in the browser or on the server:

```ts
import { createStore } from 'effector'

const $count = createStore(0)
console.log($count.sid, $count.shortName)
// Yiiho7fo $count
```

Without the plugin the sid is `null`. A store from `$store.map()` has no sid with the plugin either: its value is computed again.

## If the project has Babel or SWC

Remove `effector/babel-plugin` or `@effector/swc-plugin`. Two transforms in one project give a unit two sids. The steps are in [Moving from Babel or SWC](./migration.md).

## Next

- [Server rendering](./ssr.md): a scope for every request and its values in the browser.
- [Factories](./factories.md): functions that create units.
- [Options](./options.md)
