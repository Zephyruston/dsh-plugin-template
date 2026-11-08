import { createElement as h } from 'react'
import { PANEL_ID } from './url.ts'
import { DICTS } from './i18n.ts'
import { GreetingPanel, type Translator } from './panel.tsx'

interface LocaleService {
  register(ns: string, dicts: Record<string, Record<string, string>>): () => void
  bind(ns: string): Translator
}

interface SlotRegistration {
  name: string
  id?: string
  key?: string
  order?: number
  locale?: string
  label?: () => string
  inject?: (sessionId?: string) => unknown
}

interface SlotsService {
  inject(name: string, callback: () => unknown): unknown
  register(registration: SlotRegistration, component: (props: Record<string, unknown>) => unknown): unknown
}

export type ClientCtx = {
  slots: SlotsService
  locale: LocaleService
  effect: (execute: () => unknown, label?: string) => unknown
}

export const inject = ['slots', 'locale']

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(PANEL_ID, DICTS), 'template-panel: dictionaries')
  const t = ctx.locale.bind(PANEL_ID)
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: PANEL_ID, order: 40, locale: PANEL_ID, label: () => t('panel.title') },
      PanelIcon,
    ),
  )
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PANEL_ID }, props => h(GreetingPanel, { t, ...props })),
  )
}

function PanelIcon(): unknown {
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 },
    h('circle', { cx: 8, cy: 8, r: 6 }),
    h('path', { d: 'M5 9c1-2 5-2 6 0' }),
  )
}
