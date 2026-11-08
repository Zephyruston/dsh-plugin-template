import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatGreeting, GREETING_ROUTE } from '../src/greeting.ts'
import { Config } from '../src/config.ts'
import { createGreetingRoute, rejectionOf } from '../src/route.ts'

const style = () => ({ greeting: 'Hi', uppercase: false, suffix: '' })

function respond(handler, url) {
  let status = 0
  let body = ''
  const res = {
    statusCode: 0,
    setHeader: () => {},
    end: chunk => {
      status = res.statusCode
      body = chunk ?? ''
    },
  }
  handler({ headers: {}, url }, res)
  return { status, body }
}

test('formatGreeting trims the subject and falls back to a generic one', () => {
  assert.equal(formatGreeting('  Ada  ', { greeting: 'Hi', uppercase: false, suffix: '!' }), 'Hi, Ada! !')
  assert.equal(formatGreeting('   ', { greeting: 'Hello', uppercase: false, suffix: '' }), 'Hello, world!')
})

test('Config applies defaults and wraps volatile fields', () => {
  const config = Config({})
  assert.equal(config.greeting, 'Hello')
  assert.equal(config.uppercase, false)
  assert.equal(typeof config.suffix.get, 'function')
  assert.equal(config.suffix.get(), '')
})

test('rejectionOf fails closed without a connection service', () => {
  assert.deepEqual(rejectionOf({ get: () => undefined }, {}), { error: 'unauthorized' })
})

test('the route answers an authorized request and honors rejections', () => {
  const authorized = { get: () => ({ requestRejection: () => undefined }) }
  const route = createGreetingRoute(authorized, style)
  assert.equal(route.path, GREETING_ROUTE)
  const ok = respond(route.handler, '/dsh-plugin-template/api/greeting?name=Ada')
  assert.equal(ok.status, 200)
  assert.deepEqual(JSON.parse(ok.body), { text: 'Hi, Ada!' })

  const denying = { get: () => ({ requestRejection: () => ({ error: 'denied' }) }) }
  const denied = respond(createGreetingRoute(denying, style).handler, GREETING_ROUTE)
  assert.equal(denied.status, 403)
  assert.deepEqual(JSON.parse(denied.body), { error: 'denied' })
})

test('the route greets a generic subject without a URL', () => {
  const authorized = { get: () => ({ requestRejection: () => undefined }) }
  const answer = respond(createGreetingRoute(authorized, style).handler)
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { text: 'Hi, world!' })
})
