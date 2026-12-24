import { defineConfig, type DefaultTheme } from 'vitepress'

const REPOSITORY = 'https://github.com/lenialno/effector-vite'
const SITE = 'https://lenialno.github.io/effector-vite/'

type Titles = Record<
  | 'start'
  | 'sids'
  | 'ssr'
  | 'factories'
  | 'options'
  | 'hmr'
  | 'migration'
  | 'limits'
  | 'guide'
  | 'reference'
  | 'frameworks'
  | 'rr',
  string
>

function createSidebar(prefix: string, t: Titles): DefaultTheme.SidebarItem[] {
  const guide = (text: string, name: string) => ({
    text,
    link: `${prefix}/guide/${name}`,
  })
  const framework = (text: string, name: string) => ({
    text,
    link: `${prefix}/frameworks/${name}`,
  })

  return [
    {
      text: t.guide,
      items: [
        guide(t.start, 'getting-started'),
        guide(t.sids, 'sids'),
        guide(t.ssr, 'ssr'),
        guide(t.factories, 'factories'),
        guide(t.hmr, 'hot-updates'),
        guide(t.migration, 'migration'),
      ],
    },
    {
      text: t.frameworks,
      items: [
        framework('React', 'react'),
        framework(t.rr, 'react-router'),
        framework('Vue', 'vue'),
        framework('Nuxt', 'nuxt'),
        framework('Solid', 'solid'),
        framework('Svelte', 'svelte'),
        framework('Astro', 'astro'),
        framework('Vike', 'vike'),
        framework('Rolldown', 'rolldown'),
      ],
    },
    {
      text: t.reference,
      items: [guide(t.options, 'options'), guide(t.limits, 'limits')],
    },
  ]
}

const en: Titles = {
  guide: 'Guide',
  start: 'Getting started',
  sids: 'What a sid is',
  ssr: 'Server rendering',
  factories: 'Factories',
  hmr: 'Hot updates',
  migration: 'Moving from Babel or SWC',
  frameworks: 'Frameworks',
  rr: 'React Router, TanStack Start',
  reference: 'Reference',
  options: 'Options',
  limits: 'Limits',
}

const ru: Titles = {
  guide: 'Руководство',
  start: 'Быстрый старт',
  sids: 'Что такое sid',
  ssr: 'Серверный рендеринг',
  factories: 'Фабрики',
  hmr: 'Горячие обновления',
  migration: 'Переход с Babel или SWC',
  frameworks: 'Фреймворки',
  rr: 'React Router, TanStack Start',
  reference: 'Справочник',
  options: 'Опции',
  limits: 'Ограничения',
}

const editLink = (text: string) => ({
  pattern: `${REPOSITORY}/edit/main/docs/:path`,
  text,
})

export default defineConfig({
  title: 'effector-vite',
  description:
    'Vite 8 plugin that adds sids to effector units, without Babel. React, Vue, Solid, Svelte, Astro, Vike and Nuxt.',
  base: '/effector-vite/',
  cleanUrls: true,
  lastUpdated: true,
  sitemap: { hostname: SITE },
  head: [
    ['link', { rel: 'icon', href: '/effector-vite/favicon.svg' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:image', content: `${SITE}social-preview.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  /** search engines get both languages of a page */
  transformHead({ pageData }) {
    if (pageData.isNotFound) return []
    const path = pageData.relativePath
      .replace(/^ru\//, '')
      .replace(/(^|\/)index\.md$/, '$1')
      .replace(/\.md$/, '')
    const isRu = pageData.relativePath.startsWith('ru/')

    return [
      ['link', { rel: 'canonical', href: SITE + (isRu ? 'ru/' : '') + path }],
      ['link', { rel: 'alternate', hreflang: 'en', href: SITE + path }],
      ['link', { rel: 'alternate', hreflang: 'ru', href: `${SITE}ru/${path}` }],
      ['link', { rel: 'alternate', hreflang: 'x-default', href: SITE + path }],
      ['meta', { property: 'og:title', content: pageData.title }],
      ['meta', { property: 'og:description', content: pageData.description }],
    ]
  },
  locales: {
    root: {
      label: 'English',
      lang: 'en',
      themeConfig: {
        nav: [
          { text: en.guide, link: '/guide/getting-started' },
          { text: en.options, link: '/guide/options' },
        ],
        sidebar: createSidebar('', en),
        editLink: editLink('Edit this page on GitHub'),
      },
    },
    ru: {
      label: 'Русский',
      lang: 'ru',
      description:
        'Плагин для Vite 8, который добавляет sid юнитам effector без Babel. React, Vue, Solid, Svelte, Astro, Vike и Nuxt.',
      themeConfig: {
        nav: [
          { text: ru.guide, link: '/ru/guide/getting-started' },
          { text: ru.options, link: '/ru/guide/options' },
        ],
        sidebar: createSidebar('/ru', ru),
        editLink: editLink('Изменить страницу на GitHub'),
        outline: { label: 'На этой странице' },
        docFooter: { prev: 'Назад', next: 'Дальше' },
        lastUpdated: { text: 'Обновлено' },
        returnToTopLabel: 'Наверх',
        sidebarMenuLabel: 'Меню',
        darkModeSwitchLabel: 'Тема',
        lightModeSwitchTitle: 'Включить светлую тему',
        darkModeSwitchTitle: 'Включить тёмную тему',
        langMenuLabel: 'Сменить язык',
        skipToContentLabel: 'К содержанию',
        notFound: {
          title: 'Страница не найдена',
          quote: 'Возможно, адрес изменился. Попробуйте найти её через поиск.',
          linkLabel: 'На главную',
          linkText: 'На главную',
        },
      },
    },
  },
  themeConfig: {
    logo: {
      light: '/icon-on-light.svg',
      dark: '/icon-on-dark.svg',
      alt: '',
    },
    socialLinks: [
      { icon: 'github', link: REPOSITORY },
      {
        icon: 'npm',
        link: 'https://www.npmjs.com/package/@lenialno/effector-vite',
      },
    ],
    search: {
      provider: 'local',
      options: {
        locales: {
          ru: {
            translations: {
              button: { buttonText: 'Поиск', buttonAriaLabel: 'Поиск' },
              modal: {
                displayDetails: 'Показать подробности',
                resetButtonTitle: 'Сбросить поиск',
                backButtonTitle: 'Закрыть поиск',
                noResultsText: 'Ничего не найдено:',
                footer: {
                  selectText: 'выбрать',
                  selectKeyAriaLabel: 'Enter',
                  navigateText: 'перейти',
                  navigateUpKeyAriaLabel: 'Стрелка вверх',
                  navigateDownKeyAriaLabel: 'Стрелка вниз',
                  closeText: 'закрыть',
                  closeKeyAriaLabel: 'Escape',
                },
              },
            },
          },
        },
      },
    },
  },
})
