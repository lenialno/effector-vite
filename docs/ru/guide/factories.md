# Фабрики

Фабрикой называют функцию, которая создаёт юниты. Sid зависит от места в коде, а все вызовы фабрики выполняют один и тот же код. Поэтому без настройки sid у них одинаковые:

```ts
// src/shared/createCounter.ts
import { createEvent, createStore } from 'effector'

export const createCounter = () => {
  const inc = createEvent()
  const $count = createStore(0)

  $count.on(inc, x => x + 1)

  return { $count, inc }
}
```

```ts
const likes = createCounter()
const views = createCounter() // те же sid, что и в likes
```

Добавьте модуль в `factories`, и каждый вызов получит свои sid:

```ts
effector({
  factories: ['./src/shared/createCounter', '@acme/effector-kit'],
})
```

В списке указывают имя пакета или путь от корня проекта. Алиас тоже подойдёт.

## На что действует запись

- **На модуль, из которого код импортирует функцию.** Если её повторно экспортирует `src/shared/index.ts`, добавьте и `./src/shared`.
- **На точное имя пакета.** Для `@acme/effector-kit/forms` нужна отдельная запись.
- **На вызовы из других файлов.** Вызовы в том же файле, где функция объявлена, не обрабатываются, поэтому вынесите её в отдельный файл.

## Какие библиотеки уже в списке

`patronum`, `@farfetched/core`, `@withease/factories`, `effector-action`, `@effector/router`, `@effector-reform/core`, `@effector/reflect`.

::: tip atomic-router
Его в списке нет. Если он есть в проекте, добавьте сами: `factories: ['atomic-router']`. Для серверного рендеринга включите его и в бандл, иначе Node загрузит вторую копию effector: `ssr: {noExternal: ['atomic-router'], resolve: {conditions: ['module', 'import', 'default']}}`.
:::

## Когда это нужно

- Функция вызывается больше одного раза и создаёт сторы, значения которых уходят с сервера в браузер.
- Функция вызвана прямо в аргументах другого вызова, `sample({clock: createTimer(), target})`. Без этого юнит останется после [горячего обновления](./hot-updates.md).
