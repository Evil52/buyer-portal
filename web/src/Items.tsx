import { useRef, useState } from 'react'
import {
  ChevronRight,
  Clock3,
  CornerDownRight,
  PackageSearch,
  Search,
  Truck,
  X,
} from 'lucide-react'
import { ItemDetails, ShippingDetails } from './OrderDialogs'
import { money, positions, shippingTime, type Item, type Order } from './model'
import s from './Items.module.css'

export type Filter = 'all' | Item['status']
export type Filters = { status: Filter; query: string }
export const initial: Filters = { status: 'all', query: '' }
type Props = { order: Order; filters: Filters; onChange: (filters: Filters) => void }

function Photo({ item: p }: { item: Item }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={s.photo}>
      {p.status === 'matched' && !failed ? (
        <img onError={() => setFailed(true)} src={'/images/' + p.id + '.webp'} alt="" />
      ) : (
        <PackageSearch size={24} />
      )}
    </span>
  )
}

function Shipping({ item, shipped, paid }: { item: Item; shipped: boolean; paid: boolean }) {
  if (item.status === 'pending') return <span className={s.muted}>Уточняем</span>
  if (shipped) return <span className={s.shipped}>Отгружено</span>
  if (!item.shippingEta) return <>Уточняем</>
  const { interval, from } = shippingTime(item.shippingEta, paid)
  return (
    <span className={s.eta}>
      <Truck size={17} />
      <span>
        {interval.replace(/рабочи(х|й)/, 'раб.')}
        {from && <small>{from}</small>}
      </span>
    </span>
  )
}

function matches(item: Item, filters: Filters) {
  if (filters.status !== 'all' && item.status !== filters.status) return false
  const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е')
  const haystack = normalize([item.clientName, item.supplierName, item.supplierSku].join(' '))
  return normalize(filters.query)
    .trim()
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}

export function Items({ order: o, filters, onChange }: Props) {
  const [selected, select] = useState<number | 'shipping' | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const rows = o.items.filter((item) => matches(item, filters))
  const options: [Filter, string, number][] = [
    ['all', 'Все', o.totalCount],
    ['matched', 'Подобраны', o.processedCount],
    ['pending', 'В подборе', o.totalCount - o.processedCount],
  ]
  const shipped = o.scenario === 'shipped'
  return (
    <section className={s.panel} aria-labelledby="items-title" id="items">
      <header className={s.header}>
        <h2 id="items-title">Состав заявки</h2>
        <div className={s.filters} role="group" aria-label="Статус позиции">
          {options.map(([id, text, count]) => (
            <button
              key={id}
              aria-pressed={filters.status === id}
              onClick={() => onChange({ ...filters, status: id })}
            >
              {text} <span>{count}</span>
            </button>
          ))}
        </div>
        <div className={s.tools}>
          {o.shippingGroups && (
            <button
              className={s.schedule}
              onClick={() => select('shipping')}
              aria-haspopup="dialog"
              aria-label="Сроки отгрузки"
            >
              <Truck size={18} />
              <span>
                Сроки<span> отгрузки</span>
              </span>
            </button>
          )}
          <div className={s.search}>
            <Search size={18} />
            <input
              ref={input}
              type="search"
              aria-label="Поиск по названию или артикулу"
              placeholder="Поиск по товарам"
              value={filters.query}
              onChange={(e) => onChange({ ...filters, query: e.target.value })}
            />
            {filters.query && (
              <button
                aria-label="Очистить поиск"
                onClick={() => {
                  onChange({ ...filters, query: '' })
                  input.current?.focus()
                }}
              >
                <X size={17} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="sr" role="status">
        Найдено позиций: {rows.length}
      </div>
      {rows.length > 0 ? (
        <table aria-label="Позиции заявки" className={s.table}>
          <thead>
            <tr>
              <th scope="col">№</th>
              <th scope="col">
                {filters.status === 'pending' || !o.processedCount
                  ? 'Позиция из заявки'
                  : 'Товар поставщика'}
              </th>
              <th scope="col">Кол-во</th>
              <th scope="col">Цена за ед.</th>
              <th scope="col">Сумма</th>
              <th scope="col">Отгрузка</th>
              <th scope="col">
                <span className="sr">Подробнее</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} onClick={() => select(p.id)}>
                <td>{p.id}</td>
                <td>
                  <div className={s.product}>
                    <Photo item={p} />
                    <div>
                      <button
                        aria-haspopup="dialog"
                        className={s.name}
                        onClick={(e) => {
                          e.stopPropagation()
                          select(p.id)
                        }}
                      >
                        {p.supplierName || p.clientName}
                      </button>
                      {p.status === 'matched' ? (
                        <div className={s.request}>
                          <CornerDownRight size={14} />
                          <span>В заявке: {p.clientName}</span>
                        </div>
                      ) : (
                        <div className={s.pending}>
                          <Clock3 size={14} />
                          Ожидает подбора
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <small>Кол-во</small>
                  {p.quantity} {p.unit}
                </td>
                <td>
                  <small>Цена за ед.</small>
                  {money(p.unitPriceKopecks)}
                </td>
                <td>
                  <small>Сумма</small>
                  <strong>{money(p.lineTotalKopecks)}</strong>
                </td>
                <td>
                  <small>Отгрузка</small>
                  <Shipping item={p} shipped={shipped} paid={o.paymentStatus === 'paid'} />
                </td>
                <td>
                  <ChevronRight size={18} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={s.empty}>
          <PackageSearch size={30} />
          <h3>Нет подходящих позиций</h3>
          <button onClick={() => onChange(initial)}>Сбросить фильтры</button>
        </div>
      )}
      {o.totalKopecks !== null && (
        <footer className={s.summary}>
          <span>Итого по счёту за {positions(o.processedCount, true)}</span>
          <strong>{money(o.totalKopecks)}</strong>
        </footer>
      )}
      {selected === 'shipping' && <ShippingDetails order={o} close={() => select(null)} />}
      {typeof selected === 'number' && (
        <ItemDetails
          rows={rows}
          itemId={selected}
          select={select}
          shipped={shipped}
          paid={o.paymentStatus === 'paid'}
          close={() => select(null)}
        />
      )}
    </section>
  )
}
