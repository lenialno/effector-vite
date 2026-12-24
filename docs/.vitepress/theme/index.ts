import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import type { Theme } from 'vitepress'
import CodeInsert from './CodeInsert.vue'
import Frameworks from './Frameworks.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      'home-hero-after': () => [h(Frameworks), h(CodeInsert)],
    }),
} satisfies Theme
