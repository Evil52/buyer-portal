export type Item = {
  id: number
  clientName: string
  quantity: number
  unit: string
  status: 'matched' | 'pending'
  supplierName: string | null
  supplierSku: string | null
  unitPriceKopecks: number | null
  lineTotalKopecks: number | null
  shippingEta: string | null
}

export const scenarios = {
  received: 'Заявка принята',
  matching: 'Подбор товаров',
  review: 'Нужно согласование',
  approved: 'Предложение согласовано',
  packing: 'Сборка заказа',
  shipped: 'Заказ отгружен',
} as const
export type Scenario = keyof typeof scenarios

export type ShippingGroup = {
  shippingEta: string | null
  itemIds: number[]
  totalKopecks: number
}

export type Order = {
  shippingGroups?: ShippingGroup[]
  number: string
  paymentStatus: 'none' | 'unpaid' | 'paid'
  scenario: Scenario
  step: number
  totalCount: number
  processedCount: number
  totalKopecks: number | null
  items: Item[]
  payer: { name: string; inn: string; kpp: string; email: string; address: string }
  invoice: { number: string; url: string } | null
}

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
export function money(value: number | null) {
  return value === null ? '—' : rubles.format(value / 100)
}

export async function fetchOrder(
  scenario: Scenario,
  approve = false,
  signal?: AbortSignal,
): Promise<Order> {
  const path = '/api/orders/853933' + (approve ? '/approve' : '')
  const res = await fetch(path + '?scenario=' + scenario, {
    method: approve ? 'POST' : 'GET',
    signal,
  })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.json()
}

const countForms = new Intl.PluralRules('ru')
export function positions(n: number) {
  const form = countForms.select(n)
  return n + ' ' + (form === 'one' ? 'позиция' : form === 'few' ? 'позиции' : 'позиций')
}
