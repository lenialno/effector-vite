<a href="https://lenialno.github.io/effector-vite/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/lenialno/effector-vite/main/brand/png/readme-header-dark.png">
    <img alt="effector-vite" src="https://raw.githubusercontent.com/lenialno/effector-vite/main/brand/png/readme-header-light.png" width="100%">
  </picture>
</a>

[![npm](https://img.shields.io/npm/v/@lenialno/effector-vite?label=npm&labelColor=151515&color=8A3FFC)](https://www.npmjs.com/package/@lenialno/effector-vite)
[![downloads](https://img.shields.io/npm/dm/@lenialno/effector-vite?labelColor=151515&color=8A3FFC)](https://www.npmjs.com/package/@lenialno/effector-vite)
[![ci](https://github.com/lenialno/effector-vite/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lenialno/effector-vite/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/lenialno/effector-vite?labelColor=151515&color=8A3FFC)](https://github.com/lenialno/effector-vite/blob/main/LICENSE)

[Documentation](https://lenialno.github.io/effector-vite/) | [Документация на русском](https://lenialno.github.io/effector-vite/ru/)

A Vite 8 plugin that adds [sids](https://lenialno.github.io/effector-vite/guide/sids) and names to [effector](https://effector.dev) units. Server rendering with effector needs them: `serialize(scope)` and `fork({values})` find a store by its sid.

```diff
 import {createEvent, createStore} from 'effector'

-export const inc = createEvent()
-export const $count = createStore(0)
+export const inc = createEvent({name: "inc", sid: "RtMewk8x"})
+export const $count = createStore(0, {name: "$count", sid: "Yiiho7fo"})

 $count.on(inc, x => x + 1)
```

- **Nothing else to install.** The parser of Rolldown, which Vite 8 already has, reads the code. No Babel, no SWC, no dependencies.
- **Stable sids.** Separate builds of the server and the client get the same ones.
- **A scope for every request** in Vike and Nuxt, with its values sent to the browser.
- **Hot updates without duplicates.** Subscriptions of the previous version of a module are removed.

## Install

```bash
npm install -D @lenialno/effector-vite
```

```bash
pnpm add -D @lenialno/effector-vite
```

```bash
yarn add -D @lenialno/effector-vite
```

It needs Vite 8, effector 23.4 or newer, and Node 20.19 or 22.12 and newer. With Vike the package goes to `dependencies`, without `-D`.

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

Do you have `effector/babel-plugin` or `@effector/swc-plugin`? Remove it, see [Moving from Babel or SWC](https://lenialno.github.io/effector-vite/guide/migration).

## Frameworks

| Framework                                                                          | What to add                                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| [React](https://lenialno.github.io/effector-vite/frameworks/react)                 | `[effector(), react()]`                          |
| [React Router](https://lenialno.github.io/effector-vite/frameworks/react-router)   | `[effector(), reactRouter()]`                    |
| [TanStack Start](https://lenialno.github.io/effector-vite/frameworks/react-router) | `[effector(), tanstackStart(), react()]`         |
| [Vue](https://lenialno.github.io/effector-vite/frameworks/vue)                     | `[effector(), vue()]`                            |
| [Nuxt](https://lenialno.github.io/effector-vite/frameworks/nuxt)                   | `modules: ['@lenialno/effector-vite/nuxt']`      |
| [Solid](https://lenialno.github.io/effector-vite/frameworks/solid)                 | `[effector(), solid()]`                          |
| [SolidStart 2](https://lenialno.github.io/effector-vite/frameworks/solid)          | `[effector(), solidStart(), nitro()]`            |
| [Svelte 5](https://lenialno.github.io/effector-vite/frameworks/svelte)             | `[effector(), svelte()]`                         |
| [SvelteKit](https://lenialno.github.io/effector-vite/frameworks/svelte)            | `[effector(), sveltekit()]`                      |
| [Astro](https://lenialno.github.io/effector-vite/frameworks/astro)                 | `vite: {plugins: [effector()]}`                  |
| [Vike](https://lenialno.github.io/effector-vite/frameworks/vike)                   | `[effector(), vike(), react()]` and an extension |
| [Rolldown, tsdown](https://lenialno.github.io/effector-vite/frameworks/rolldown)   | `@lenialno/effector-vite/rolldown`               |

## Documentation

- [Getting started](https://lenialno.github.io/effector-vite/guide/getting-started)
- [Server rendering](https://lenialno.github.io/effector-vite/guide/ssr): a scope for every request and its values in the browser
- [Factories](https://lenialno.github.io/effector-vite/guide/factories): functions that create units
- [Options](https://lenialno.github.io/effector-vite/guide/options)
- [Limits](https://lenialno.github.io/effector-vite/guide/limits)

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](https://github.com/lenialno/effector-vite/blob/main/CONTRIBUTING.md) says how to run the project and what a pull request needs. For a bug, a small repository or a StackBlitz project that shows it helps most.

This is a community package, not an official one of the effector team.

## License

[MIT](https://github.com/lenialno/effector-vite/blob/main/LICENSE)
