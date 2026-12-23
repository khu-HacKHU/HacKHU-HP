import { MemoryRouter } from 'react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import { GalleryPage } from './GalleryPage'

// 서버 응답을 흉내 내는 도우미
function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const listBody = {
  content: [
    {
      id: 12,
      title: '10월 정기 세미나',
      eventDate: '2026-10-18',
      coverPhotoUrl: 'https://example.com/12.jpg',
      photoCount: 1,
      createdAt: '2026-10-19T09:00:00Z',
    },
  ],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
}

const detailBody = {
  id: 12,
  title: '10월 정기 세미나',
  eventDate: '2026-10-18',
  canDelete: false,
  photos: [{ id: 101, url: 'https://example.com/101.jpg', order: 0 }],
  createdAt: '2026-10-19T09:00:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('목록을 불러와 보여 주고, 앨범을 누르면 상세가 보인다', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(listBody))
    .mockResolvedValueOnce(jsonResponse(detailBody))
  vi.stubGlobal('fetch', fetchMock)

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )

  fireEvent.click(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  )

  expect(await screen.findByRole('button', { name: '목록으로' })).toBeDefined()
  expect(fetchMock).toHaveBeenNthCalledWith(
    1,
    '/api/v1/albums?page=0&size=20',
    expect.objectContaining({ method: 'GET', credentials: 'include' }),
  )
  expect(fetchMock).toHaveBeenNthCalledWith(
    2,
    '/api/v1/albums/12',
    expect.objectContaining({ method: 'GET', credentials: 'include' }),
  )
})

test('없는 앨범이면 안내가 보이고 목록은 그대로 남는다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 404,
            code: 'GALLERY_ALBUM_NOT_FOUND',
            message: '',
            errors: [],
          },
          404,
        ),
      ),
  )

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  )

  expect((await screen.findByRole('alert')).textContent).toBe(
    '앨범을 찾을 수 없어요.',
  )
  // 목록이 사라지지 않고 다시 누를 수 있다
  expect(screen.getByRole('button', { name: /10월 정기 세미나/ })).toBeDefined()
})

test('목록을 못 불러오면 다시 시도할 수 있다', async () => {
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch')) // 네트워크 끊김
    .mockResolvedValueOnce(jsonResponse(listBody))
  vi.stubGlobal('fetch', fetchMock)

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )

  expect((await screen.findByRole('alert')).textContent).toBe(
    '앨범 목록을 불러오지 못했어요.',
  )
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))

  expect(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  ).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('상세를 불러오는 동안 안내가 보이고 다른 앨범을 누를 수 없다', async () => {
  let resolveDetail: (value: Response) => void = () => {}
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveDetail = resolve // 응답을 테스트가 원할 때 보낸다
        }),
      ),
  )

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  const card = await screen.findByRole('button', { name: /10월 정기 세미나/ })
  fireEvent.click(card)

  expect(await screen.findByText('앨범을 불러오는 중...')).toBeDefined()
  expect((card as HTMLButtonElement).disabled).toBe(true)

  resolveDetail(jsonResponse(detailBody))
  expect(await screen.findByRole('button', { name: '목록으로' })).toBeDefined()
})

test('앨범을 지우면 목록에서 바로 사라진다', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(listBody))
    .mockResolvedValueOnce(jsonResponse({ ...detailBody, canDelete: true }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  )
  fireEvent.click(await screen.findByRole('button', { name: '앨범 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect(await screen.findByText('아직 올라온 앨범이 없어요.')).toBeDefined()
  // 토큰과 쿠키는 lib/api.ts의 request가 붙인다
  expect(fetchMock).toHaveBeenNthCalledWith(
    3,
    '/api/v1/albums/12',
    expect.objectContaining({ method: 'DELETE', credentials: 'include' }),
  )
})

test('권한이 없으면 안내가 보이고 상세에 남는다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockResolvedValueOnce(jsonResponse({ ...detailBody, canDelete: true }))
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 403, code: 'GALLERY_FORBIDDEN', message: '', errors: [] },
          403,
        ),
      ),
  )

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  )
  fireEvent.click(await screen.findByRole('button', { name: '앨범 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    '이 앨범을 지울 권한이 없어요.',
  )
  expect(screen.getByRole('button', { name: '목록으로' })).toBeDefined()
})

test('승인 대기로 내려가 403 FORBIDDEN이면 권한 안내가 보인다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockResolvedValueOnce(jsonResponse({ ...detailBody, canDelete: true }))
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 403, code: 'FORBIDDEN', message: '', errors: [] },
          403,
        ),
      ),
  )

  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  )
  fireEvent.click(await screen.findByRole('button', { name: '앨범 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    '이 앨범을 지울 권한이 없어요.',
  )
})

test('홈 앨범 링크를 직접 열고 목록으로 돌아간다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockResolvedValueOnce(jsonResponse(detailBody)),
  )
  render(
    <MemoryRouter initialEntries={['/gallery?album=12']}>
      <GalleryPage />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: '목록으로' }))
  expect(
    await screen.findByRole('button', { name: /10월 정기 세미나/ }),
  ).toBeDefined()
})
test('회원이 아닌 방문자도 앨범을 찾아 개별 사진으로 전환한다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(listBody)))
  render(
    <MemoryRouter>
      <GalleryPage />
    </MemoryRouter>,
  )
  await screen.findByRole('button', { name: /10월 정기 세미나/ })
  expect(screen.queryByRole('button', { name: '사진 올리기' })).toBeNull()
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: '없는 앨범' },
  })
  expect(screen.getByText('일치하는 앨범이 없습니다.')).toBeDefined()
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: '세미나' },
  })
  fireEvent.click(screen.getByRole('button', { name: '사진' }))
  expect(
    screen.getByRole('button', { name: '10월 정기 세미나 1번째 사진' }),
  ).toBeDefined()
})

test('오래 열린 탭은 앨범 위치를 유지하며 표지와 상세 주소를 갱신한다', async () => {
  const clock = vi.spyOn(Date, 'now')
  const fetchMock = vi.fn(async (url: string) => {
    const fresh = Date.now() > start + 60 * 60 * 1000
    if (url.endsWith('/12'))
      return jsonResponse(
        fresh
          ? {
              ...detailBody,
              photos: [
                { ...detailBody.photos[0], url: 'https://example.com/new.jpg' },
              ],
            }
          : detailBody,
      )
    return jsonResponse(
      fresh
        ? {
            ...listBody,
            content: [
              {
                ...listBody.content[0],
                coverPhotoUrl: 'https://example.com/cover.jpg',
              },
            ],
          }
        : listBody,
    )
  })
  const start = Date.now()
  vi.stubGlobal('fetch', fetchMock)
  try {
    const { container } = render(
      <MemoryRouter>
        <GalleryPage />
      </MemoryRouter>,
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /10월 정기 세미나/ }),
    )
    await screen.findByRole('button', { name: '목록으로' })
    fireEvent.focus(window)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    clock.mockReturnValue(start + 61 * 60 * 1000)
    fireEvent.focus(window)
    await waitFor(() => {
      expect(
        container.querySelector('img[src="https://example.com/new.jpg"]'),
      ).toBeTruthy()
      expect(
        container.querySelector('img[src="https://example.com/cover.jpg"]'),
      ).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  } finally {
    clock.mockRestore()
  }
})
test('로그인 복구가 끝나기 전에는 목록을 요청하지 않는다', () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  render(
    <AuthContext.Provider value={{ session: null, restoring: true }}>
      <MemoryRouter>
        <GalleryPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  expect(fetchMock).not.toHaveBeenCalled()
})
