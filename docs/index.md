---
layout: home
title: effector-vite
titleTemplate: Sids for effector in Vite 8, without Babel

hero:
  name: effector-vite
  text: Sids for effector, without Babel
  tagline: A Vite 8 plugin for server rendering with effector. One line in the config, the same sids on the server and in the browser.
  image:
    light: /mark-on-light.svg
    dark: /mark-on-dark.svg
    alt: ''
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Server rendering
      link: /guide/ssr

features:
  - title: Nothing else to install
    details: The parser of Rolldown, which Vite 8 already has, reads the code. No Babel, no SWC and no dependencies.
    link: /guide/migration
    linkText: Moving from Babel or SWC
  - title: Stable sids
    details: Separate builds of the server and the client get the same sids, in a monorepo too.
    link: /guide/sids
    linkText: What a sid is
  - title: A scope for every request
    details: The Vike extension and the Nuxt module create it and send its values to the browser.
    link: /guide/ssr
    linkText: Server rendering
  - title: Hot updates without duplicates
    details: Subscriptions of the previous version of a module are removed, so an event does not fire twice.
    link: /guide/hot-updates
    linkText: Hot updates
  - title: Factories
    details: List a module with functions that make units, and every call gets its own sids. Patronum, Farfetched and others are in the list already.
    link: /guide/factories
    linkText: Factories
  - title: Libraries
    details: With Rolldown or tsdown a package ships with sids inside, and its users do not have to transform it.
    link: /frameworks/rolldown
    linkText: Rolldown and tsdown
---
