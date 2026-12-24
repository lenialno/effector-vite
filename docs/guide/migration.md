---
description: 'How to replace effector/babel-plugin or @effector/swc-plugin with effector-vite: commands, the config before and after, and the steps.'
---

# Moving from Babel or SWC

The plugin takes the place of `effector/babel-plugin` and `@effector/swc-plugin`. The project needs Vite 8. You change the config. Sids will be new, so the server and the client have to be built again together.

## Packages

::: code-group

```bash [npm]
npm install -D @lenialno/effector-vite

# SWC
npm uninstall @effector/swc-plugin

# Babel: remove those that are in your package.json, if no other plugin needs them
npm uninstall @rolldown/plugin-babel @babel/core
```

```bash [pnpm]
pnpm add -D @lenialno/effector-vite

# SWC
pnpm remove @effector/swc-plugin

# Babel: remove those that are in your package.json, if no other plugin needs them
pnpm remove @rolldown/plugin-babel @babel/core
```

```bash [yarn]
yarn add -D @lenialno/effector-vite

# SWC
yarn remove @effector/swc-plugin

# Babel: remove those that are in your package.json, if no other plugin needs them
yarn remove @rolldown/plugin-babel @babel/core
```

```bash [bun]
bun add -D @lenialno/effector-vite

# SWC
bun remove @effector/swc-plugin

# Babel: remove those that are in your package.json, if no other plugin needs them
bun remove @rolldown/plugin-babel @babel/core
```

:::

`effector/babel-plugin` is a part of `effector`, so there is nothing to remove.

## Before and after

::: code-group

```diff [plugin-react]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react({ babel: { plugins: ['effector/babel-plugin'] } })],
+  plugins: [effector(), react()],
 })
```

```diff [plugin-babel]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react'
-import babel from '@rolldown/plugin-babel'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react(), babel({ plugins: ['effector/babel-plugin'] })],
+  plugins: [effector(), react()],
 })
```

```diff [SWC]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react-swc'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react({ plugins: [['@effector/swc-plugin', {}]] })],
+  plugins: [effector(), react()],
 })
```

:::

::: warning `babel` in plugin-react 6
`@vitejs/plugin-react` 6 ignores the option `babel`. The build passes, but the plugin of effector does not run and sids are `null`. A type check of `vite.config.ts` reports it, and on the server `serialize` prints `store should have sid`.
:::

## Steps

1. Remove `effector/babel-plugin` or `@effector/swc-plugin` from the config. Two transforms in one project give a unit two sids, and one of them is lost.
2. Copy `factories`, `addNames`, `addLoc` and `debugSids`. They mean the same.
3. Change the options that differ:
   - `forceScope` is `true` or `false` here. In SWC it may be an object, and it also covers `@effector/reflect`. Here it covers only hooks: add `useUnitConfig: { forceScope: true }` to `reflect`, `variant` and `list` by hand.
   - Replace `reactSsr: true` of `effector/babel-plugin` with `forceScope: true`.
   - Drop `hmr: 'es'` or `hmr: 'cjs'`: hot updates are on by default. Replace `hmr: 'none'` with `hmr: false`. Any string turns hot updates on here.
   - There is no `importName` and no `noDefaults`. What to do depends on the module from `importName`:
     - It has functions of your own that create units. Add it to `factories`. The plugin does not pass `{ sid, name }` to them, so they must work without the second argument: `(defaultState, { sid, name } = {})`. Their units lose the name of the variable: `shortName` is a number or the name that the unit has inside the function.
     - It only exports `createStore` and other methods of effector again. Import them from `effector` itself: `factories` does not help here, see [Limits](./limits.md).
4. Set `transformLegacyDomainMethods: true` if the project calls `domain.createStore()` on a domain that was not made in the same file: imported, passed as a parameter or returned by a function. Both old plugins do it by default.
5. If the project has `atomic-router`, add it: `factories: ['atomic-router']`. `effector/babel-plugin` has it in its list, this plugin does not. Server rendering needs one more setting, see [Factories](./factories.md).
6. If a tool such as unplugin-auto-import adds imports of effector, set [`autoImports`](./options.md#autoimports). `effector/babel-plugin` needs no option for this. Here units get no sid without it, and the build does not warn about it. On the server `serialize` prints `store should have sid`.
7. Build the server and the client again. Sids differ from the ones that Babel gave.

## If Babel stays

Another plugin may need Babel, React Compiler for example. Then only the plugin of effector has to go. The rest of the Babel config stays.
