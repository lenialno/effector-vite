/** A script inside of a component, offsets are the ones of the file */
export type Block = {
  start: number
  end: number
  lang: string
  /** tells the two scripts of one component from each other in a sid */
  suffix: string
}

/** loaded for the first component, so other projects do not need them */
let vueCompiler: Promise<typeof import('vue/compiler-sfc')> | undefined
let svelteCompiler: Promise<typeof import('svelte/compiler')> | undefined

async function readVue(code: string): Promise<Block[]> {
  vueCompiler ||= import('vue/compiler-sfc')
  const { parse } = await vueCompiler
  /**
   * Only the places of the scripts are needed. By default Vue also parses every
   * expression of the template and makes source maps, which is slow.
   */
  const { descriptor } = parse(code, {
    sourceMap: false,
    templateParseOptions: { prefixIdentifiers: false },
  })
  const blocks: Block[] = []
  for (const block of [descriptor.script, descriptor.scriptSetup]) {
    if (!block) continue
    blocks.push({
      start: block.loc.start.offset,
      end: block.loc.end.offset,
      lang: block.lang || 'js',
      suffix: block === descriptor.scriptSetup ? '?setup' : '',
    })
  }
  return blocks
}

const ATTRIBUTES = /(?:\s+[^=>'"/\s]+(?:=(?:"[^"]*"|'[^']*'|[^>\s]+))?)*\s*/
  .source

/**
 * The way `svelte/compiler` looks for scripts before preprocessing. Its parser
 * does not suit most of the time: it throws on SCSS and on other languages that
 * a preprocessor turns into CSS and JavaScript later.
 */
const SVELTE_TAGS = RegExp(
  '<!--[^]*?-->' +
    `|<style${ATTRIBUTES}>[^]*?</style\\s*>` +
    '|<svelte:head[^]*?</svelte:head\\s*>' +
    `|<script(${ATTRIBUTES})>([^]*?)</script\\s*>`,
  'g',
)

const ATTRIBUTE = /([^=>'"/\s]+)(?:=("[^"]*"|'[^']*'|[^>\s]+))?/g

const SVELTE_STYLE = RegExp(
  `(<style${ATTRIBUTES}>)([^]*?)(?=</style\\s*>)`,
  'g',
)

/** finds scripts by their tags and tells whether there is markup above them */
function findSvelteScripts(code: string) {
  let module: Block | undefined
  let instance: Block | undefined
  let last = 0
  let markup = ''
  let above = ''
  for (const match of code.matchAll(SVELTE_TAGS)) {
    const [tag, attributes, content] = match
    markup += code.slice(last, match.index)
    last = match.index + tag.length
    if (content === undefined) continue
    above = markup
    const values = new Map<string, string>()
    for (const [, name, value = ''] of attributes.matchAll(ATTRIBUTE)) {
      values.set(name, value.replace(/^["']|["']$/g, ''))
    }
    const end = match.index + tag.lastIndexOf('</script')
    const block = {
      start: end - content.length,
      end,
      lang: values.get('lang') || 'js',
      suffix: '',
    }
    if (values.has('module') || values.get('context') === 'module') {
      module ||= { ...block, suffix: '?module' }
    } else {
      instance ||= block
    }
  }
  const blocks = [module, instance].filter(block => block !== undefined)
  return {
    blocks,
    /** without a script its tag may have a form that is not known here */
    hasMarkupAbove: /[^\s\ufeff]/.test(blocks.length > 0 ? above : code),
  }
}

async function parseSvelte(code: string): Promise<Block[]> {
  svelteCompiler ||= import('svelte/compiler')
  const { parse } = await svelteCompiler
  /** styles may be in SCSS, so they are replaced by spaces */
  const source = code.replace(
    SVELTE_STYLE,
    (_, tag, css) => tag + css.replace(/[^\n]/g, ' '),
  )
  const { module, instance } = parse(source, { modern: true })
  /** the parser drops it */
  const shift = code[0] === '\ufeff' ? 1 : 0
  return [module, instance]
    .filter(script => !!script)
    .map(({ content, attributes, context }: any) => ({
      start: content.start + shift,
      end: content.end + shift,
      lang:
        attributes.find(({ name }: any) => name === 'lang')?.value[0].data ||
        'js',
      suffix: context === 'module' ? '?module' : '',
    }))
}

async function readSvelte(code: string): Promise<Block[]> {
  let { blocks, hasMarkupAbove } = findSvelteScripts(code)
  if (hasMarkupAbove) {
    /**
     * A script inside of an element or a string with a tag: only the parser
     * tells them from the script of the component.
     */
    try {
      blocks = await parseSvelte(code)
    } catch {
      /** markup in Pug, for example, a preprocessor reads it later */
    }
  }
  /** Svelte reads the whole component as TypeScript if one script has it */
  const isTypeScript = blocks.some(({ lang }) => /^(ts|typescript)$/.test(lang))
  return blocks.map(block =>
    isTypeScript && block.lang === 'js' ? { ...block, lang: 'ts' } : block,
  )
}

/**
 * Give the script blocks of a component, the outer one first: its variables are
 * visible in the other. Imports of both are visible everywhere.
 */
export const readers: Record<
  string,
  ((code: string) => Block[] | Promise<Block[]>) | undefined
> = {
  vue: readVue,
  svelte: readSvelte,
}
