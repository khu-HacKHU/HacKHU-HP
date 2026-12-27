import type { ComponentProps } from 'react'
import { Link, NavLink } from 'react-router'
import s from './Button.module.css'

type Props = {
  variant?: 'default' | 'primary' | 'danger' | 'text'
} & (
  | ComponentProps<'button'>
  | (ComponentProps<typeof Link> & { disabled?: never })
)

export function Button({ variant = 'default', className, ...props }: Props) {
  const classes = [s.button, s[variant], className].filter(Boolean).join(' ')
  if ('to' in props) {
    // 헤더에서는 현재 페이지를 aria-current로 알린다.
    const RouteLink = variant === 'text' ? NavLink : Link
    return <RouteLink {...props} className={classes} />
  }
  return <button type="button" {...props} className={classes} />
}
