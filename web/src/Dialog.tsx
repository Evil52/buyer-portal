import {
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEventHandler,
} from 'react'
import { Check, Copy, X } from 'lucide-react'
import type { Order } from './model'
import s from './Dialog.module.css'

export function Dialog({
  title,
  children,
  onClose,
  wide,
  onKeyDown,
}: Readonly<{
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
}>) {
  const heading = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const opener = document.activeElement
    const dialog = ref.current!
    dialog.closedBy = 'any'
    dialog.showModal()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      aria-labelledby={heading}
      ref={ref}
      className={s.dialog}
      data-wide={wide}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className={s.dialogBody}>
        <header>
          <h2 id={heading}>{title}</h2>
          <button className={s.icon} onClick={onClose} aria-label="Закрыть">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function CopyButton({ value, label }: Readonly<{ value: string; label: string }>) {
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
      {result && <output>{result}</output>}
    </button>
  )
}

export function Payer({ payer, close }: Readonly<{ payer: Order['payer']; close: () => void }>) {
  return (
    <Dialog title="Реквизиты покупателя" onClose={close}>
      <p className={s.modalSubtitle}>Покупатель и плательщик</p>
      <h3>{payer.name}</h3>
      <dl>
        <dt>ИНН</dt>
        <dd>
          {payer.inn}
          <CopyButton value={payer.inn} label="Скопировать ИНН" />
        </dd>
        <dt>КПП</dt>
        <dd>
          {payer.kpp}
          <CopyButton value={payer.kpp} label="Скопировать КПП" />
        </dd>
        <dt>Адрес</dt>
        <dd>{payer.address}</dd>
        <dt>Эл. почта</dt>
        <dd>{payer.email}</dd>
      </dl>
      <p className={s.notice}>Учебные реквизиты. Не используйте их для оплаты.</p>
    </Dialog>
  )
}
