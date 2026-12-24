import { describe, expect, it } from 'vitest'
import { starterTemplates } from './starter-templates'
import { newTemplates, readTemplateFile, templateFileName, writeTemplateFile } from './template-files'

const templates = starterTemplates()
const file = (patch: object) => JSON.stringify({ ...(JSON.parse(writeTemplateFile(templates)) as object), ...patch })

describe('template files', () => {
  it('reads back everything it wrote, under new ids', () => {
    const { templates: back, skipped } = readTemplateFile(writeTemplateFile(templates))
    expect(skipped).toBe(0)
    expect(back.map((t) => t.name)).toEqual(templates.map((t) => t.name))
    expect(back.some((t) => templates.some((s) => s.id === t.id))).toBe(false)
    // The same but for the ids: nothing in it is new.
    expect(newTemplates(templates, back)).toEqual([])
  })

  it('adds only what isn’t saved yet, once', () => {
    const { templates: back } = readTemplateFile(writeTemplateFile(templates.slice(0, 3)))
    expect(newTemplates(templates.slice(0, 1), [...back, ...back])).toHaveLength(2)
    expect(newTemplates(templates, [{ ...back[0]!, name: 'Renamed' }])).toHaveLength(1)
  })

  it('says why a file can’t be used', () => {
    for (const text of ['', 'not json', '[]', 'null', '{"templates":[]}', file({ kind: 'other' }), file({ templates: 'x' })]) {
      expect(() => readTemplateFile(text), text).toThrow('isn’t a Stitcher template file')
    }
    expect(() => readTemplateFile(file({ version: 2 }))).toThrow('newer Stitcher')
    expect(() => readTemplateFile(file({ templates: [{}, 3] }))).toThrow('no templates')
  })

  it('keeps the good entries and counts the bad', () => {
    const { templates: back, skipped } = readTemplateFile(file({ templates: [null, templates[0], { doc: { layers: [1] } }] }))
    expect(back).toHaveLength(1)
    expect(skipped).toBe(2)
  })

  it('names the file after its template', () => {
    const named = (name: string) => templateFileName([{ ...templates[0]!, name }])
    expect(named('Beach / trip #2')).toBe('stitcher-template-beach-trip-2.json')
    expect(named('Été 夏')).toBe('stitcher-template-été-夏.json')
    expect(named('???')).toBe('stitcher-template.json')
    expect(templateFileName(templates)).toBe('stitcher-templates.json')
  })
})
