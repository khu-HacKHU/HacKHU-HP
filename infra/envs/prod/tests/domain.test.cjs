const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')
const { runInNewContext } = require('node:vm')

const handler = runInNewContext(readFileSync(require.resolve('../domain.js'), 'utf8') + '\nhandler')

function request(host, uri, method = 'GET', querystring = {}) {
  return { headers: { host: { value: host } }, uri, method, querystring }
}

for (const host of ['test.cloudfront.net', 'khuhackhu.kr']) {
  test(`${host}의 SPA 경로만 index.html로 바꾼다`, () => {
    assert.equal(handler({ request: request(host, '/board/1') }).uri, '/index.html')
    for (const [uri, method] of [
      ['/assets/app.js', 'GET'], ['/robots.txt', 'GET'], ['/gallery/photo', 'GET'],
      ['/api/v1/auth/signup', 'POST'], ['/api/v1/auth/login', 'POST'],
      ['/api/v1/auth/refresh', 'POST'], ['/api/v1/auth/logout', 'POST'],
      ['/api/v1/albums', 'OPTIONS'], ['/api/v1/posts/1', 'DELETE'],
    ]) {
      const input = request(host, uri, method, { q: { value: 'unchanged' } })
      const expected = structuredClone(input)
      assert.deepEqual(handler({ request: input }), expected)
    }
  })
}

test('www의 경로와 인코딩, 중복 쿼리를 유지하고 대상 호스트를 고정한다', () => {
  for (const uri of ['/', '/board', '/api/v1/notices', '/gallery/photo', '//example.invalid']) {
    const input = request('WWW.khuhackhu.kr', uri, 'HEAD', {
      q: { value: 'a%20b' },
      tag: { value: 'a', multiValue: [{ value: 'a' }, { value: 'b' }] },
    })
    const result = handler({ request: input })
    assert.equal(result.statusCode, 301)
    assert.equal(result.headers.location.value, 'https://khuhackhu.kr' + uri + '?q=a%20b&tag=a&tag=b')
  }
  assert.equal(handler({ request: request('www.khuhackhu.kr', '/') }).headers.location.value, 'https://khuhackhu.kr/')
})

test('www의 쓰기를 리디렉션하거나 앱에 전달하지 않는다', () => {
  const result = handler({ request: request('www.khuhackhu.kr', '/api/v1/auth/signup', 'POST') })
  assert.equal(result.statusCode, 405)
  assert.equal(result.headers.location, undefined)
})
