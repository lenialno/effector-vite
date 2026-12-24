---
layout: home
title: effector-vite
titleTemplate: Sid для effector в Vite 8 без Babel
description: 'Плагин для Vite 8, который добавляет sid юнитам effector без Babel. React, Vue, Solid, Svelte, Astro, Vike и Nuxt.'

hero:
  name: effector-vite
  text: Sid для effector без Babel
  tagline: По sid браузер находит стор, который заполнил сервер. Добавьте один плагин в конфиг Vite 8, и юниты получат свои sid.
  image:
    light: /mark-on-light.svg
    dark: /mark-on-dark.svg
    alt: ''
  actions:
    - theme: brand
      text: Быстрый старт
      link: /ru/guide/getting-started
    - theme: alt
      text: Серверный рендеринг
      link: /ru/guide/ssr

features:
  - title: Одинаковые sid везде
    details: Сервер и клиент можно собирать отдельно, в монорепозитории тоже. Значения с сервера попадают в нужные сторы.
    link: /ru/guide/sids
    linkText: Что такое sid
  - title: Скоуп на каждый запрос
    details: Расширение для Vike и модуль для Nuxt создают его и отправляют значения в браузер.
    link: /ru/guide/ssr
    linkText: Серверный рендеринг
  - title: Фабрики
    details: Укажите модуль с функциями, которые создают юниты, и каждое место вызова получит свои sid. Patronum, Farfetched и другие уже в списке.
    link: /ru/guide/factories
    linkText: Фабрики
  - title: Горячие обновления без дублей
    details: После правки effector держит подписки старой версии модуля. В dev плагин их убирает.
    link: /ru/guide/hot-updates
    linkText: Горячие обновления
  - title: Без новых зависимостей
    details: Код разбирает парсер Rolldown, который уже есть в Vite 8. Babel и SWC не нужны.
    link: /ru/guide/migration
    linkText: Переход с Babel или SWC
  - title: Библиотеки
    details: С Rolldown или tsdown sid попадают прямо в пакет, и пользователям не нужно его обрабатывать.
    link: /ru/frameworks/rolldown
    linkText: Rolldown и tsdown
---
