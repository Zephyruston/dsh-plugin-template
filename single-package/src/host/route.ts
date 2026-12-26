/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { formatGreeting, GREETING_ROUTE, type GreetingStyle } from '../shared/greeting'

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

export function createGreetingRoute(style: () => GreetingStyle): WebRoute {
  return {
    kind: 'exact',
    path: GREETING_ROUTE,
    auth: 'required',
    handler: (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? '/', 'http://dsh.local')
      const text = formatGreeting(url.searchParams.get('name') ?? '', style())
      sendJson(res, 200, { text })
    },
  }
}
