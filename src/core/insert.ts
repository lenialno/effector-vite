export type Insertion = { at: number; text: string }

const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function encodeVlq(value: number) {
  let rest = value < 0 ? (-value << 1) | 1 : value << 1
  let result = ''
  do {
    const digit = rest & 31
    rest >>>= 5
    result += BASE64[rest > 0 ? digit | 32 : digit]
  } while (rest > 0)
  return result
}

/**
 * The plugin only adds text and never adds a line break before existing code,
 * so a line keeps its number and a column moves right by the length of what
 * was put before it. That is all a source map needs here, and the package
 * stays free of dependencies.
 *
 * There is a segment per word, the same resolution as `hires: 'boundary'` of
 * magic-string: a later map in the chain can only point to a segment start.
 */
export function insertText(
  code: string,
  insertions: Insertion[],
  source: string,
) {
  const words = /[\w$]+|[^]/g
  let result = ''
  let mappings = ''
  let next = 0
  let separator = ''
  let column = 0
  let sourceColumn = 0
  /** columns of the previous segment, the format stores the difference */
  let lastColumn = 0
  let lastSourceLine = 0
  let lastSourceColumn = 0
  let line = 0

  const flush = (end: number) => {
    for (; next < insertions.length && insertions[next].at <= end; next++) {
      const { text } = insertions[next]
      result += text
      column += text.length
    }
  }

  for (let match; (match = words.exec(code));) {
    flush(match.index)
    const word = match[0]
    /** an insertion never lands inside a word, a token ends there */
    result += word
    if (word === '\n') {
      mappings += ';'
      separator = ''
      line += 1
      column = sourceColumn = lastColumn = 0
      continue
    }
    mappings +=
      separator +
      encodeVlq(column - lastColumn) +
      'A' +
      encodeVlq(line - lastSourceLine) +
      encodeVlq(sourceColumn - lastSourceColumn)
    separator = ','
    lastColumn = column
    lastSourceLine = line
    lastSourceColumn = sourceColumn
    column += word.length
    sourceColumn += word.length
  }
  flush(code.length)

  return {
    code: result,
    map: {
      version: 3 as const,
      sources: [source],
      sourcesContent: [code],
      names: [] as string[],
      mappings,
    },
  }
}
