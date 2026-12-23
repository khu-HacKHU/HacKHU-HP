const shapes = {
  save: 'M6 3h12v18l-6-4-6 4Z',
  heart: 'M12 21 3.7 12.5C-1 7.5 6 0 12 6.5 18 0 25 7.5 20.3 12.5Z',
  reply: 'M4 4h16v13h-9l-6 4v-4H4Z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  write: 'M4 20l1-5L17 3l4 4L9 19Z M14 6l4 4',
  arrow: 'M4 20 20 4M6 4h14v14',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  spine: 'M3 6h16M5 12h16M3 18h17',
  down: 'M12 3v13m-6-6 6 6 6-6M4 17v4h16v-4',
}
export function Icon({ name }: { name: keyof typeof shapes }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={shapes[name]} />
    </svg>
  )
}
