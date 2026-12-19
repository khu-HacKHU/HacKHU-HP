import { Icon } from './BoardIcon'
import s from './BoardShell.module.css'

type Props = {
  title: string
  query: string
  placeholder: string
  onSearch: (query: string) => void
  action?: { label: string; open: () => void }
}

export function BoardHeader({
  title,
  query,
  placeholder,
  onSearch,
  action,
}: Props) {
  return (
    <div className={s.title}>
      <h1>{title}</h1>
      <label className={s.search}>
        <Icon name="search" />
        <input
          type="search"
          maxLength={100}
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      {action && (
        <button
          type="button"
          className={s.primary}
          onClick={action.open}
          aria-haspopup="dialog"
        >
          <Icon name="write" />
          {action.label}
        </button>
      )}
    </div>
  )
}
