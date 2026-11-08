import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { greetingUrl, PANEL_ID } from '../src/client/url.ts'
import { DICTS } from '../src/client/i18n.ts'

test('greetingUrl encodes the subject into the host route', () => {
  assert.equal(greetingUrl('Ada'), '/dsh-plugin-template/api/greeting?name=Ada')
  assert.equal(greetingUrl('Ada Lovelace'), '/dsh-plugin-template/api/greeting?name=Ada%20Lovelace')
  assert.equal(PANEL_ID, 'template-panel')
})

const clientDir = join(import.meta.dirname, '../src/client')
const sources = readdirSync(clientDir)
  .filter(name => /\.(ts|tsx)$/.test(name))
  .map(name => readFileSync(join(clientDir, name), 'utf8'))
  .join('\n')

const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1] ?? '').sort()

test('every locale shares the same key set and has no empty values', () => {
  const languages = Object.keys(DICTS)
  assert.ok(languages.length >= 2)
  const en = DICTS.en
  assert.ok(en !== undefined)
  const expected = Object.keys(en).sort()
  for (const language of languages) {
    const dict = DICTS[language]
    assert.ok(dict !== undefined)
    assert.deepEqual(Object.keys(dict).sort(), expected)
    for (const [key, value] of Object.entries(dict)) {
      assert.notEqual(value, '', `${language}/${key} is empty`)
    }
  }
})

test('no dead keys: every dictionary key is referenced from a client source literal', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const key of Object.keys(en)) {
    assert.ok(sources.includes(key), `dead key ${key}: not referenced anywhere in src/client`)
  }
})

test('no typo keys: every t("...") literal resolves to a dictionary key', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const match of sources.matchAll(/\bt\('([\w.]+)'\)/g)) {
    const key = match[1]
    assert.ok(key !== undefined && key in en, `typo key ${String(key)}: used with t() but missing from the dictionary`)
  }
})

test('interpolation placeholders agree between every locale and English', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const key of Object.keys(en)) {
    const enText = en[key] ?? ''
    for (const [language, dict] of Object.entries(DICTS)) {
      assert.ok(dict !== undefined)
      assert.deepEqual(placeholders(dict[key] ?? ''), placeholders(enText), `${language}:${key}`)
    }
  }
})
