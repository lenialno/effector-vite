# What a sid is

A sid is a stable id of a unit. `serialize(scope)` writes values of stores by their sids, and `fork({values})` finds stores by the same sids. A store without a sid is lost between the server and the browser.

You could write sids by hand, but they have to be unique and the same in every build. The plugin does it for you:

```diff
 import {createEvent, createStore} from 'effector'

-export const inc = createEvent()
-export const $count = createStore(0)
+export const inc = createEvent({name: "inc", sid: "RtMewk8x"})
+export const $count = createStore(0, {name: "$count", sid: "Yiiho7fo"})

 $count.on(inc, x => x + 1)
```

The plugin only inserts text. The rest of the file stays as it was, and source maps point to your code. It reads the code with the parser of Rolldown, which Vite 8 already has, so nothing else is installed.

## How a sid is made

A sid is a hash of three things:

1. the name of the package, taken from the closest `package.json` with a name;
2. the path of the file inside this package;
3. the place of the call in the file and the name of the variable.

The folder of the project and the order of files do not matter. The server and the client get the same sids even if they are built apart, on different machines or from different folders of a monorepo.

## Two rules for a monorepo

- **Give every package a name of its own.** Files of two packages with the same name may share sids.
- **Keep a `package.json` in a folder with shared code or above it.** Without one the path starts at the closest common folder of the file and the project.

## When a sid changes

A sid changes when the call moves to another place or file, and when the variable or the package gets another name. The server and the client must come from the same code. If a page is cached for a long time, values with old sids are ignored, and stores take their defaults.

::: warning
Do not keep `serialize(scope)` in a database or in `localStorage` between releases. For a key that lives long write a sid by hand: `createStore(0, {sid: 'cart'})`. The plugin leaves it as it is.
:::

To see where a sid comes from, set [`debugSids`](./options.md): the path and the name of the unit are added to it.

More about the idea is in the [docs of effector](https://effector.dev/en/explanation/sids/).
