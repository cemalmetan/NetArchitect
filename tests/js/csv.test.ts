import { describe, expect, it } from 'vitest'
import { parseCsv, toCsv } from '@/topology/csv'

describe('toCsv', () => {
  it('writes a BOM, semicolons and CRLF line ends', () => {
    expect(toCsv(['a', 'b'], [['1', '2']])).toBe('﻿a;b\r\n1;2\r\n')
  })

  it('quotes values with delimiters, quotes or line breaks', () => {
    expect(toCsv(['x'], [['a;b'], ['say "hi"'], ['two\nlines']])).toBe(
      '﻿x\r\n"a;b"\r\n"say ""hi"""\r\n"two\nlines"\r\n',
    )
  })

  it('neutralises spreadsheet formulas', () => {
    expect(toCsv(['x'], [['=SUM(A1)'], ['@cmd'], ['-1']])).toBe("﻿x\r\n'=SUM(A1)\r\n'@cmd\r\n'-1\r\n")
  })
})

describe('parseCsv', () => {
  it('reads what toCsv writes', () => {
    const rows = [['name', 'note'], ['PC-1', 'a;b'], ['PC-2', 'say "hi"\nnext line'], ['PC-3', '=1+1']]
    expect(parseCsv(toCsv(rows[0], rows.slice(1)))).toEqual(rows)
  })

  it('guesses the delimiter from the first line', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']])
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('skips empty rows', () => {
    expect(parseCsv('a;b\r\n;\r\n\r\n1;2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })
})
