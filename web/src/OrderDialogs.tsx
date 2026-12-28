import { ChevronDown, ChevronLeft, ChevronRight, Clock3, Truck } from 'lucide-react'
import { Dialog } from './Dialog'
import { money, positions, shippingTime, type Item, type Order } from './model'
import s from './OrderDialogs.module.css'

type BrowseProps = {
  rows: Item[]
  itemId: number
  paid: boolean
  select: (id: number) => void
  shipped: boolean
  close: () => void
}

export function ItemDetails({ rows, itemId, select, shipped, paid, close }: Readonly<BrowseProps>) {
  const index = rows.findIndex((item) => item.id === itemId)
  const p = rows[index]
  if (!p) return null
  const time = shippingTime(p.shippingEta, paid)
  const prev = index > 0
  const next = index + 1 < rows.length
  return (
    <Dialog
      wide
      title={'Позиция №' + p.id}
      onClose={close}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (event.key === 'ArrowLeft' && prev) select(rows[index - 1].id)
        if (event.key === 'ArrowRight' && next) select(rows[index + 1].id)
      }}
    >
      <div aria-live="polite" aria-atomic="true">
        <div className={s.comparison}>
          <section>
            <h3>Ваша заявка</h3>
            <div>{p.clientName}</div>
          </section>
          <section>
            <h3>Предложение поставщика</h3>
            {p.status === 'matched' ? (
              <>
                <div>{p.supplierName}</div>
                <small>Артикул {p.supplierSku}</small>
              </>
            ) : (
              <span className={s.pending}>
                <Clock3 size={16} />
                Ожидает подбора
              </span>
            )}
          </section>
        </div>
        {p.status === 'matched' ? (
          <>
            <div className={s.numbers}>
              <div>
                <small>Количество</small>
                {p.quantity} {p.unit}
              </div>
              <div>
                <small>Цена за ед.</small>
                {money(p.unitPriceKopecks)}
              </div>
              <div>
                <small>Сумма</small>
                <strong>{money(p.lineTotalKopecks)}</strong>
              </div>
            </div>
            <div className={s.lead}>
              <Truck size={18} />
              {shipped ? 'Отгружено' : time.description}
            </div>
          </>
        ) : (
          <p className={s.unquoted}>
            Вы запросили {p.quantity} {p.unit.endsWith('.') ? p.unit : p.unit + '.'} Цена и срок
            отгрузки пока неизвестны. В сумму эта позиция не входит.
          </p>
        )}
      </div>
      {rows.length > 1 && (
        <div className={s.pager}>
          <button
            aria-label="Предыдущая позиция"
            disabled={!prev}
            onClick={() => select(rows[index - 1].id)}
          >
            <ChevronLeft size={17} />
            Назад
          </button>
          <span>
            {index + 1} из {rows.length}
          </span>
          <button
            aria-label="Следующая позиция"
            disabled={!next}
            onClick={() => select(rows[index + 1].id)}
          >
            Далее
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </Dialog>
  )
}

export function ShippingDetails({ order, close }: Readonly<{ order: Order; close: () => void }>) {
  const pending = order.items.filter((item) => item.status === 'pending')
  const paid = order.paymentStatus === 'paid'
  const allAfterPayment = order.shippingGroups?.every(
    (g) => !g.shippingEta || shippingTime(g.shippingEta, paid).from,
  )
  const groups = (order.shippingGroups ?? []).map((group) => ({
    title:
      shippingTime(group.shippingEta, paid).interval +
      (allAfterPayment ? '' : ' ' + shippingTime(group.shippingEta, paid).from),
    items: order.items.filter((p) => group.itemIds.includes(p.id)),
    total: money(group.totalKopecks),
    pending: false,
  }))
  if (pending.length)
    groups.push({ title: 'В подборе', items: pending, total: 'Цена уточняется', pending: true })
  return (
    <Dialog wide title="Сроки отгрузки" onClose={close}>
      {allAfterPayment && (
        <p className={s.hint}>
          {paid
            ? 'Счёт оплачен. Срок считаем с момента оплаты.'
            : 'Срок отсчитывается после оплаты счёта.'}
        </p>
      )}
      <div className={s.scale} aria-hidden="true">
        {groups.map((g) => (
          <div key={g.title} data-pending={g.pending}>
            {g.items.map((p) => (
              <span key={p.id} />
            ))}
          </div>
        ))}
      </div>
      <div className={s.groups}>
        {groups.map((g) => (
          <details key={g.title} data-pending={g.pending}>
            <summary>
              <span className={s.label}>
                {g.title}
                <small>{positions(g.items.length)}</small>
              </span>
              <span className={s.amount}>{g.total}</span>
              <ChevronDown size={18} />
            </summary>
            <ul>
              {g.items.map((p) => (
                <li key={p.id}>
                  <span>{p.supplierName || p.clientName}</span>
                  <span>
                    {p.quantity} {p.unit}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <div className={s.total}>
        <span>Итого по счёту</span>
        <strong>{money(order.totalKopecks)}</strong>
      </div>
    </Dialog>
  )
}
