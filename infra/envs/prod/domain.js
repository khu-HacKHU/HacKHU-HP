// www는 화면 링크만 정규화한다. 301이 POST를 GET으로 바꾸거나 본문을 버리지 않게 한다.
function handler(event) {
  var request = event.request;
  // 승격 전에는 모든 호스트에서 S3 배포나 www 리디렉션보다 먼저 응답한다.
  if (request.uri === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
    var response = { statusCode: 200, headers: { 'content-type': { value: 'text/plain' } } };
    if (request.method === 'GET') response.body = 'User-agent: *\nDisallow: /\n';
    return response;
  }

  if (request.headers.host.value.toLowerCase() === 'www.khuhackhu.kr') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return { statusCode: 405, headers: { allow: { value: 'GET, HEAD' } } };
    }

    var query = [];
    Object.keys(request.querystring).forEach(function (name) {
      var item = request.querystring[name];
      (item.multiValue || [item]).forEach(function (part) {
        query.push(name + '=' + part.value);
      });
    });
    var url = 'https://khuhackhu.kr' + request.uri + (query.length ? '?' + query.join('&') : '');
    return { statusCode: 301, headers: { location: { value: url } } };
  }

  // 기본 주소와 apex의 API, 서명 URL은 호스트, 경로와 쿼리를 모두 그대로 넘긴다.
  if (/^\/(api|gallery)\//.test(request.uri)) return request;
  if (request.uri.split('/').pop().indexOf('.') === -1) request.uri = '/index.html';
  return request;
}
