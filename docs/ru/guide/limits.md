---
description: 'Чего effector-vite не делает, где нужна настройка и что не проверено.'
---

# Ограничения

Что не работает и что работает после настройки. Ограничения отдельных фреймворков описаны на их страницах: [TanStack Start](../frameworks/react-router.md), [Vue](../frameworks/vue.md), [Nuxt](../frameworks/nuxt.md), [Solid](../frameworks/solid.md), [Svelte](../frameworks/svelte.md), [Astro](../frameworks/astro.md), [Vike](../frameworks/vike.md).

## Не работает

- Юниты в файлах `.mdx` и `.svx` не получают sid. Держите их в файлах `.ts`.
- Юниты не получают sid, если модуль проекта реэкспортирует `createStore` или другой метод: `export { createStore } from 'effector'`. Предупреждения об этом нет. Импортируйте методы прямо из `effector`. Опции `importName`, как в Babel, у плагина нет, и `factories` её не заменяет: sid всё равно не появится.
- Юниты не получают sid, если метод взят из `await import('effector')` или вызван через другую переменную, `const make = createStore`. Импортируйте его в начале файла и вызывайте по имени.
- Юниты во встроенном `<script type="module">` в `index.html` не получают sid. Перенесите код в файл.
- Сторы не сохраняют значения после правки модели в dev: её сторы и сторы файлов, которые её импортируют, до ближайшего компонента, возвращаются к значениям по умолчанию. Подробнее о dev на странице [Горячие обновления](./hot-updates.md).

## Нужна настройка

- В воркерах sid тоже есть. Если в проекте задан свой `worker.plugins`, добавьте плагин и туда: `worker: { plugins: () => [effector()] }`.
- Для `effector/compat` нужен алиас, иначе библиотеки принесут вторую копию effector. Они импортируют и `effector/effector.mjs`, поэтому алиас охватывает оба пути:

  ```ts
  // vite.config.ts
  export default defineConfig({
    resolve: {
      alias: [
        {
          find: /^effector(\/effector\.mjs)?$/,
          replacement: 'effector/compat',
        },
      ],
    },
  })
  ```

  Алиас подходит проекту без серверного рендеринга. На сервере библиотеки загружают `effector` сами, поэтому значения теряются, а dev-сервер может остановиться с ошибкой `exports is not defined`.

## Не проверено

- Preact

Не работает что-то ещё? [Откройте issue](https://github.com/lenialno/effector-vite/issues/new/choose).
