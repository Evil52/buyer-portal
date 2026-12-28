import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Info,
  SlidersHorizontal,
} from 'lucide-react'
import {
  fetchOrder,
  money,
  positions,
  pendingLabel,
  scenarios,
  type Scenario,
  type Order,
} from './model'
import { Progress, Invoice } from './Summary'
import { Items, initial } from './Items'
import { CopyButton, Dialog, Payer } from './Dialog'
import s from './App.module.css'
import summary from './Summary.module.css'
import dialog from './Dialog.module.css'

const portalName = 'Кабинет покупателя'

function Demo({ value, onChange }: { value: Scenario; onChange: (id: Scenario) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const firstFocus = useRef(0)
  function move(direction: number) {
    const buttons = menuRef.current?.querySelectorAll('button')
    if (!buttons?.length) {
      firstFocus.current = direction > 0 ? 0 : -1
      setOpen(true)
      return
    }
    const current = Array.from(buttons).findIndex((b) => b === document.activeElement)
    const target =
      current < 0
        ? direction > 0
          ? 0
          : buttons.length - 1
        : (current + direction + buttons.length) % buttons.length
    buttons[target].focus()
  }
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const buttons = menuRef.current?.querySelectorAll('button')
    if (buttons) buttons[firstFocus.current < 0 ? buttons.length - 1 : 0]?.focus()
    firstFocus.current = 0
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        move(e.key === 'ArrowDown' ? 1 : -1)
      }
      if (e.key === 'Escape') {
        setOpen(false)
        ref.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div
      ref={ref}
      className={s.demo}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        className={s.toggle}
        aria-expanded={open}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.stopPropagation()
            e.preventDefault()
            move(e.key === 'ArrowDown' ? 1 : -1)
          }
        }}
        onClick={() => setOpen(!open)}
        aria-label="Демо-режим"
      >
        <SlidersHorizontal size={17} />
        <span>
          Демо<span>-режим</span>
        </span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div ref={menuRef} className={s.options} role="group" aria-label="Этап заявки">
          <p>Показать этап заявки</p>
          {(Object.keys(scenarios) as Scenario[]).map((id) => (
            <button
              key={id}
              aria-pressed={value === id}
              onClick={() => {
                setOpen(false)
                ref.current?.querySelector('button')?.focus()
                onChange(id)
              }}
            >
              {scenarios[id]}
              {value === id && <Check size={17} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function App() {
  const [order, setOrder] = useState<Order | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ id: Scenario; approve: boolean } | null>(null)
  const [modal, setModal] = useState<'payer' | 'approve' | null>(null)
  const [page, setPage] = useState(location.hash)
  const [filters, setFilters] = useState(initial)
  const request = useRef<AbortController | null>(null)
  async function load(id: Scenario, approve = false) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setError(null)
    setPending(true)
    try {
      const result = await fetchOrder(id, approve, controller.signal)
      if (!controller.signal.aborted) {
        setOrder(result)
        setFilters(initial)
        setModal(null)
      }
    } catch {
      if (!controller.signal.aborted) {
        setError({ id, approve })
        setModal(null)
      }
    } finally {
      if (!controller.signal.aborted) setPending(false)
    }
  }
  useEffect(() => {
    void load('matching')
    const navigate = () => {
      setPage(location.hash)
      setFilters(initial)
      setModal(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => {
      request.current?.abort()
      window.removeEventListener('hashchange', navigate)
    }
  }, [])
  const invoices = page === '#invoices',
    list = page === '#orders'
  const title = invoices
    ? 'Счета'
    : list
      ? 'Мои заявки'
      : order
        ? 'Заявка №' + order.number
        : 'Заявка'
  useEffect(() => {
    document.title = title + ' · ' + portalName
  }, [title])
  return (
    <>
      <a
        className={s.skip}
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        К содержимому
      </a>
      <header className={s.top}>
        <div className={'wrap ' + s.bar}>
          <a className={s.brand} href="#order">
            <img src="/mark.svg" alt="" />
            {portalName}
          </a>
          <nav>
            <a href="#orders" data-active={!invoices} aria-current={list ? 'page' : undefined}>
              <ClipboardList />
              Мои заявки
            </a>
            <a href="#invoices" aria-current={invoices ? 'page' : undefined}>
              <FileText />
              Счета
            </a>
          </nav>
          {order && (
            <button className={s.company} onClick={() => setModal('payer')}>
              <span className={s.companyIcon}>
                <Building2 size={20} />
              </span>
              <span>
                {order.payer.name}
                <small>Реквизиты покупателя</small>
              </span>
              <ChevronDown size={16} />
            </button>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="wrap">
        {order && pending && (
          <div className={s.updating} role="status">
            Обновляем заявку…
          </div>
        )}
        {error && (
          <div className={s.error} role="alert">
            {error.approve ? 'Не удалось подтвердить предложение.' : 'Не удалось загрузить заявку.'}{' '}
            Проверьте соединение.
            <button onClick={() => load(error.id, error.approve)}>Повторить</button>
          </div>
        )}
        {!order && pending && (
          <div role="status" className={s.loading}>
            Загружаем заявку…
          </div>
        )}
        {order && (
          <>
            <div className={s.headline}>
              <div>
                <h1>{title}</h1>
                {!invoices && !list && (
                  <CopyButton value={order.number} label="Скопировать номер заявки" />
                )}
              </div>
              <Demo value={order.scenario} onChange={(id) => load(id)} />
            </div>
            {list ? (
              <a className={s.listRow} href="#order">
                <h2>Заявка №{order.number}</h2>
                <span>{scenarios[order.scenario]}</span>
                <strong>
                  {order.totalKopecks === null ? 'Цена уточняется' : money(order.totalKopecks)}
                </strong>
                <ChevronRight size={20} />
              </a>
            ) : invoices ? (
              <div className={s.documents}>
                <Invoice order={order} />
                <a href="#order">
                  Перейти к заявке №{order.number}
                  <ChevronRight size={16} />
                </a>
              </div>
            ) : (
              <>
                <div className={summary.grid} aria-busy={pending}>
                  <Progress
                    order={order}
                    onApprove={() => setModal('approve')}
                    onPending={() => {
                      setFilters({ status: 'pending', query: '' })
                      document.getElementById('items')?.scrollIntoView?.({ block: 'start' })
                    }}
                  />
                  <Invoice order={order} />
                </div>
                <Items key={order.scenario} order={order} filters={filters} onChange={setFilters} />
              </>
            )}
            <footer className={s.foot}>
              <Info size={15} />
              Учебные данные. Счёт не предназначен для оплаты.
            </footer>
            {modal === 'payer' && <Payer payer={order.payer} close={() => setModal(null)} />}
            {modal === 'approve' && (
              <Dialog title="Согласовать предложение?" onClose={() => setModal(null)}>
                <p>
                  Состав заказа — {positions(order.processedCount)} на {money(order.totalKopecks)}.
                  {pendingLabel(order) && ' В подборе — ' + pendingLabel(order) + '.'}
                </p>
                <p className={dialog.notice}>
                  Это демонстрация. Подтверждение не создаст реальный заказ.
                </p>
                <div className={summary.actions + ' ' + dialog.dialogActions}>
                  <button className={summary.cancel} onClick={() => setModal(null)}>
                    Назад
                  </button>
                  <button
                    className={summary.primary}
                    disabled={pending}
                    onClick={() => load('review', true)}
                  >
                    {pending ? 'Подтверждаем…' : 'Подтвердить'}
                  </button>
                </div>
              </Dialog>
            )}
          </>
        )}
      </main>
    </>
  )
}
export default App
