import { useRef, type ReactNode, type HTMLAttributes, type KeyboardEvent } from 'react'

interface Tab { key: string; label: ReactNode; disabled?: boolean }
interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  tabs: Tab[]
  activeKey: string
  onChange: (key: string) => void
  label?: string
}
export function Tabs({ tabs, activeKey, onChange, label = 'View', className = '', ...props }: TabsProps) {
  const buttons = useRef<Map<string, HTMLButtonElement>>(new Map())
  function move(event: KeyboardEvent<HTMLButtonElement>, key: string) {
    const available = tabs.filter(tab => !tab.disabled)
    const index = available.findIndex(tab => tab.key === key)
    let next: Tab | undefined
    if (event.key === 'ArrowRight') next = available[(index + 1) % available.length]
    else if (event.key === 'ArrowLeft') next = available[(index + available.length - 1) % available.length]
    else if (event.key === 'Home') next = available[0]
    else if (event.key === 'End') next = available[available.length - 1]
    if (!next) return
    event.preventDefault()
    onChange(next.key)
    buttons.current.get(next.key)?.focus()
  }
  return <div className={className} {...props}>
    <div role="group" aria-label={label} className="tab-list">
      {tabs.map(tab => <button type="button" key={tab.key}
        ref={node => { if (node) buttons.current.set(tab.key, node); else buttons.current.delete(tab.key) }}
        aria-pressed={activeKey === tab.key} disabled={tab.disabled} onKeyDown={event => move(event, tab.key)} onClick={() => onChange(tab.key)}
        className={`tab-item ${activeKey === tab.key ? 'tab-item-active' : 'tab-item-inactive'} disabled:cursor-not-allowed disabled:opacity-50`}>{tab.label}</button>)}
    </div>
  </div>
}
