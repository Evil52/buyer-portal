import { Check, Download, Eye, FileClock } from 'lucide-react'
import { money, type Order } from './model'
import s from './App.module.css'

const steps = ['Принята', 'Подбор', 'Согласование', 'Сборка', 'Отгрузка']
type Props = { order: Order; onApprove: () => void; onPending: () => void }
export function Progress({ order: o, onApprove, onPending }: Props) {
  const n = o.processedCount
  const copy = {
    received: [
      'Заявка принята',
      <>
        Получили список из {o.totalCount} позиций. Проверим наличие у поставщиков. От вас пока
        ничего не требуется.
      </>,
    ],
    matching: [
      'Подбираем товары',
      <>
        Подобрали{' '}
        <strong>
          {n} из {o.totalCount} позиций
        </strong>
        . Уточняем цену на{' '}
        <button className={s.inlineLink} onClick={onPending}>
          тройник DN160/110
        </button>
        . От вас пока ничего не требуется.
      </>,
    ],
    review: [
      'Согласуйте предложение',
      <>Проверьте товары и сроки. Тройник DN160/110 подберём отдельно.</>,
    ],
    approved: [
      'Предложение согласовано',
      <>
        Вы подтвердили {n} позиций. После оплаты начнём сборку. Учебный счёт оплачивать не нужно.
      </>,
    ],
    packing: [
      'Собираем заказ',
      <>
        Оплата получена. Готовим {n} позиций к отгрузке. Тройник DN160/110 подбираем отдельно. От
        вас ничего не требуется.
      </>,
    ],
    shipped: [
      'Заказ отгружен',
      <>
        Отгрузили все {n} согласованных позиций. Предложение по тройнику DN160/110 подготовим
        отдельно.
      </>,
    ],
  } as const
  const [title, description] = copy[o.scenario]
  return (
    <section className={s.progress} aria-label="Ход заявки">
      <img src="/images/order.svg" alt="" className={s.art} />
      <div className={s.description} aria-live="polite">
        <h2>{title}</h2>
        <p>{description}</p>
        {o.scenario === 'review' && (
          <button className={s.agree} onClick={onApprove}>
            Согласовать {n} позиций
          </button>
        )}
      </div>
      <ol className={s.steps} aria-label={`Этап ${o.step + 1} из ${steps.length}`}>
        {steps.map((label, i) => {
          const done = i < o.step || (i === o.step && ['approved', 'shipped'].includes(o.scenario))
          const current = i === o.step
          const stage = done
            ? 'Завершено'
            : current
              ? 'Сейчас'
              : i === o.step + 1
                ? 'Далее'
                : 'Впереди'
          return (
            <li
              key={label}
              aria-current={current ? 'step' : undefined}
              className={done ? s.done : current ? s.current : ''}
            >
              <span className={s.node}>{done ? <Check size={14} strokeWidth={3} /> : null}</span>
              <span className="sr">{stage}. </span>
              {label}
              {i === 1 && <span className={s.longLabel}> товаров</span>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function Invoice({ order: o }: { order: Order }) {
  if (!o.invoice)
    return (
      <section className={s.noInvoice}>
        <FileClock size={30} />
        <h2>Счёт пока не выставлен</h2>
        <p>Здесь появятся сумма и PDF, когда поставщик подтвердит цены.</p>
      </section>
    )
  const paid = o.paymentStatus === 'paid'
  return (
    <section aria-label="Счёт" className={s.invoice}>
      <div className={s.billHeader}>
        <h2>Счёт № {o.invoice.number}</h2>
        <span className={paid ? s.paid : s.unpaid}>{paid ? 'Оплачен' : 'Не оплачен'}</span>
      </div>
      <div className={s.total}>{money(o.totalKopecks)}</div>
      <p>
        {o.scenario === 'matching' ? (
          <>В счёте {o.processedCount} позиций. Когда подберём тройник, сумма может измениться.</>
        ) : paid ? (
          <>За {o.processedCount} позиций. В PDF указан статус на момент выставления счёта.</>
        ) : (
          <>За {o.processedCount} позиций. Тройник DN160/110 в счёт не входит.</>
        )}
      </p>
      <div className={s.actions}>
        <a className={s.primary} href={o.invoice.url} download>
          <Download size={18} />
          Скачать счёт <span>PDF</span>
        </a>
        <a
          className={s.preview}
          href={o.invoice.url + '?preview=1'}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Открыть счёт в новой вкладке"
          title="Открыть счёт в новой вкладке"
        >
          <Eye size={20} />
        </a>
      </div>
    </section>
  )
}
