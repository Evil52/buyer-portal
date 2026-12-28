import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEventHandler,
} from 'react'
import { Check, Copy, X } from 'lucide-react'
import type { Order } from './model'
import s from './App.module.css'

export function Dialog({
  title,
  children,
  onClose,
  wide,
  onKeyDown,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-labelledby="modal-heading"
      ref={ref}
      className={s.dialog}
      data-wide={wide}
      onKeyDown={onKeyDown}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={s.dialogBody}>
        <header>
          <h2 id="modal-heading">{title}</h2>
          <button className={s.icon} onClick={onClose} aria-label="Закрыть">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState('')
  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(''), 2000)
    return () => clearTimeout(timer)
  }, [result])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setResult('Скопировано')
    } catch {
      setResult('Выделите и скопируйте вручную')
    }
  }
  return (
    <button aria-label={label} title={label} className={s.copy} onClick={copy}>
      {result === 'Скопировано' ? <Check size={18} /> : <Copy size={18} />}
      {result && <span role="status">{result}</span>}
    </button>
  )
}

export function Payer({ payer, close }: { payer: Order['payer']; close: () => void }) {
  return (
    <Dialog title="Реквизиты покупателя" onClose={close}>
      <p className={s.modalSubtitle}>Покупатель и плательщик</p>
      <h3>{payer.name}</h3>
      <dl>
        <dt>ИНН</dt>
        <dd>{payer.inn}</dd>
        <dt>КПП</dt>
        <dd>{payer.kpp}</dd>
        <dt>Адрес</dt>
        <dd>{payer.address}</dd>
        <dt>Эл. почта</dt>
        <dd>{payer.email}</dd>
      </dl>
      <p className={s.notice}>Учебные реквизиты. Не используйте их для оплаты.</p>
    </Dialog>
  )
}
