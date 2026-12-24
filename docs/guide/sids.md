---
description: 'A sid is an id by which effector finds a store in the browser. What it is made of, when it changes and what a monorepo needs.'
---

# What a sid is

A sid is a stable id of a unit. By it the browser knows which value from the server belongs to which store: `serialize(scope)` writes values by sids, and `fork({ values })` finds stores by the same sids. The value of a store without a sid is left out, and the browser shows the default one.

Every sid has to be unique and the same in the builds of the server and the client. You could write sids by hand. The plugin does it for you:

```diff
 import { createEvent, createStore } from 'effector'

-export const increment = createEvent()
-export const $count = createStore(0)
+export const increment = createEvent({ name: "increment", sid: "SiK7Z1vH" })
+export const $count = createStore(0, { name: "$count", sid: "Yiiho7fo" })

 $count.on(increment, count => count + 1)
```

The plugin only inserts text. The rest of the file stays as it was, and source maps point to your code. It reads the code with the parser of Rolldown, which Vite 8 already has, so nothing else is installed.

## How a sid is made

A sid is a hash of three things:

1. the name of the package, taken from the closest `package.json` with a name;
2. the path of the file inside this package;
3. the place of the call in the file and the name of the variable. In `.vue` and `.svelte` files the place is counted from the start of the script.

If the package has a name, the folder of the project and the order of files do not matter. The server and the client get the same sids even if they are built apart, on different machines or from different folders of a monorepo.

If no `package.json` has a name, the path starts at the highest of them. If that file is above the project, the sid depends on the folder of the project.

## When a sid changes

A sid changes when the call moves to another place or file, and when the variable or the package gets another name. The server and the client must come from the same code. If a page is cached for a long time, values with old sids are ignored, and stores take their defaults.

::: warning
Do not keep `serialize(scope)` in a database or in `localStorage` between releases. For a key that lives long write a sid by hand: `createStore(0, { sid: 'cart' })`. The plugin leaves it as it is. Only in a function from [`factories`](./factories.md) the sid gets a prefix, and the prefix changes when the call moves.
:::

To see where a sid comes from, set [`debugSids`](./options.md): the path and the name of the unit are added to it.

More about the idea is in the [docs of effector](https://effector.dev/en/explanation/sids/).

## Rules for a monorepo

- **Give every package a name of its own.** Files of two packages with the same name may share sids.
- **Keep a `package.json` in a folder with shared code or above it.** Without one the path starts at the closest common folder of the file and the project.
- **Keep one copy of effector.** Use the same version of it in all packages. Two copies give the same ids to different stores, and their values get mixed up in a scope. If effector is installed in the project itself, the plugin sets `resolve.dedupe: ['effector']`, and this is enough for the code of linked packages. If a linked package has its own patronum or another effector library, add this library to `ssr: { noExternal: ['patronum'] }`. A package from `node_modules` that has its own copy of effector inside needs the same setting.
