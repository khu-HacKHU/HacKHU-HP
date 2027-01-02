import { Icon } from './BoardArt'
import type { Item } from './memberApi'
import s from './members.module.css'
export type Actions = {
  can: (author: number | null) => boolean
  edit: (item: Item) => void
  remove: (item: Item) => void
  mark: (item: Item, kind: 'LIKE' | 'SAVE') => void
  choose: (item: Item, slot: number | null) => void
  refresh: () => void
  busy: boolean
}

export function Save({ item, actions }: { item: Item; actions: Actions }) {
  return (
    <button
      className={s.save}
      disabled={actions.busy}
      aria-label={item.title + ' 저장'}
      aria-pressed={item.saved}
      onClick={() => actions.mark(item, 'SAVE')}
    >
      <Icon name="save" />
    </button>
  )
}
export function Manage({ item, actions }: { item: Item; actions: Actions }) {
  if (!actions.can(item.authorId)) return null
  return (
    <div className={s.manage}>
      <button disabled={actions.busy} onClick={() => actions.edit(item)}>
        수정
      </button>
      <button onClick={() => actions.remove(item)}>삭제</button>
    </div>
  )
}
