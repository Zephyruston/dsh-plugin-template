export const PANEL_ID = 'template-panel'

export function greetingUrl(name: string): string {
  return `/dsh-plugin-template/api/greeting?name=${encodeURIComponent(name)}`
}
