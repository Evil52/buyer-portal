import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import data from '../../materials/order.json'
import App from './App'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})
const offer = { ...data.items[0], id: 37, shippingEta: 'В наличии' }
const first = { ...data.items[9], id: 41, clientName: 'Блок питания', unit: 'м' }
const second = { ...first, id: 42, clientName: 'Запасной кабель' }
const demo = {
  ...data,
  number: 'B-12',
  scenario: 'matching',
  step: 1,
  items: [offer, first, second],
  processedCount: 1,
  totalCount: 3,
  totalKopecks: offer.lineTotalKopecks,
  invoice: { number: 'C-12', url: '/invoices/doc?lang=ru' },
}

async function start(view = demo) {
  const fetcher = vi.fn(async () => Response.json(view))
  vi.stubGlobal('fetch', fetcher)
  render(<App />)
  await screen.findByRole('heading', { name: 'Заявка №B-12' })
  return fetcher
}

it('uses a current order, actual pending names, units and grammatical forms', async () => {
  const user = userEvent.setup()
  const fetcher = await start()
  expect(fetcher).toHaveBeenCalledWith('/api/orders/current?scenario=matching', expect.anything())
  expect(document.body).not.toHaveTextContent(/тройник/i)
  const status = screen.getByRole('region', { name: 'Ход заявки' })
  expect(status).toHaveTextContent('1 из 3 позиций')
  expect(within(status).getByRole('button')).toHaveTextContent('2 позиции')
  expect(screen.getByRole('region', { name: 'Счёт' })).toHaveTextContent('1 позиция')
  expect(screen.getByRole('link', { name: /Открыть счёт/ })).toHaveAttribute(
    'href',
    '/invoices/doc?lang=ru&preview=1',
  )
  const row = screen.getAllByRole('row')[1]
  expect(row).not.toHaveTextContent('после оплаты')
  const image = row.querySelector('img')
  if (image) fireEvent.error(image)
  expect(row.querySelector('img')).toBeNull()
  await user.click(within(status).getByRole('button'))
  await user.click(screen.getByRole('button', { name: 'Блок питания' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('4 м. Цена')
})

it('handles a complete quote and a missing ETA', async () => {
  await start({ ...demo, items: [{ ...offer, shippingEta: '' }], totalCount: 1 })
  expect(screen.getByRole('region', { name: 'Ход заявки' })).not.toHaveTextContent(
    /уточняем|тройник/i,
  )
  expect(screen.getByRole('region', { name: 'Счёт' })).not.toHaveTextContent('может измениться')
  expect(screen.getByRole('table')).toHaveTextContent('Уточняем')
})

it('returns focus to search and the payer button and copies identifiers', async () => {
  const user = userEvent.setup()
  await start()
  const search = screen.getByRole('searchbox')
  await user.type(search, 'блок')
  await user.click(screen.getByRole('button', { name: 'Очистить поиск' }))
  expect(search).toHaveFocus()
  const payer = screen.getByRole('button', { name: /Реквизиты/ })
  await user.click(payer)
  for (const [name, value] of [
    ['ИНН', data.payer.inn],
    ['КПП', data.payer.kpp],
  ]) {
    await user.click(screen.getByRole('button', { name: 'Скопировать ' + name }))
    expect(await navigator.clipboard.readText()).toBe(value)
  }
  await user.click(screen.getByRole('button', { name: 'Закрыть' }))
  expect(payer).toHaveFocus()
})

it('shows progress for a delayed response and ignores a superseded request', async () => {
  const user = userEvent.setup()
  const fetcher = await start()
  let resolve!: (r: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  const slow = { promise, resolve }
  fetcher.mockReturnValueOnce(slow.promise)
  const menu = screen.getByRole('button', { name: 'Демо-режим' })
  await user.click(menu)
  await user.click(screen.getByRole('button', { name: 'Нужно согласование' }))
  expect(screen.getByText('Обновляем заявку…')).toBeVisible()
  fetcher.mockResolvedValueOnce(
    Response.json({ ...demo, scenario: 'packing', step: 3, paymentStatus: 'paid' }),
  )
  await user.click(menu)
  await user.click(screen.getByRole('button', { name: 'Сборка заказа' }))
  await screen.findByText('Собираем заказ')
  slow.resolve(Response.json({ ...demo, scenario: 'review', step: 2 }))
  await slow.promise
  expect(screen.queryByText('Обновляем заявку…')).toBeNull()
  expect(screen.getByText('Собираем заказ')).toBeVisible()
})

it('separates approval and payment with one priced item', async () => {
  const user = userEvent.setup()
  const fetcher = await start({ ...demo, scenario: 'review', step: 2 })
  await user.click(screen.getByRole('button', { name: 'Согласовать 1 позицию' }))
  expect(screen.getByRole('dialog')).not.toHaveTextContent(/тройник/i)
  fetcher.mockResolvedValueOnce(Response.json({ ...demo, scenario: 'approved', step: 2 }))
  await user.click(screen.getByRole('button', { name: 'Подтвердить' }))
  expect(await screen.findByText('Предложение согласовано')).toBeVisible()
  expect(screen.getByText('Не оплачен')).toBeVisible()
})

it('supports keyboard navigation without confusing an order with the list', async () => {
  const user = userEvent.setup()
  await start()
  await user.click(screen.getByText('К содержимому'))
  expect(screen.getByRole('main')).toHaveFocus()
  const menu = screen.getByRole('button', { name: 'Демо-режим' })
  menu.focus()
  await user.keyboard('{ArrowUp}')
  expect(screen.getByRole('button', { name: 'Заказ отгружен' })).toHaveFocus()
  await user.keyboard('{ArrowDown}')
  expect(screen.getByRole('button', { name: 'Заявка принята' })).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(menu).toHaveFocus()
  const orders = screen.getByRole('link', { name: 'Мои заявки' })
  expect(orders).not.toHaveAttribute('aria-current')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  await user.click(orders)
  await screen.findByRole('heading', { name: 'Мои заявки' })
  expect(orders).toHaveAttribute('aria-current', 'page')
  await user.click(screen.getByRole('link', { name: 'Счета' }))
  await screen.findByRole('heading', { name: 'Счета' })
})

it('offers a restart if rendering fails', () => {
  const broken = () => {
    throw new Error('test')
  }
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = broken
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Обновить страницу')
})

it('handles clipboard failure and preserves the dialog until explicitly closed', async () => {
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('permission denied'))
  await start()
  await user.click(screen.getByRole('button', { name: /Реквизиты покупателя/ }))
  await user.click(screen.getByRole('button', { name: 'Скопировать ИНН' }))
  expect(await screen.findByText('Выделите и скопируйте вручную')).toBeVisible()
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('navigates with plain arrow keys, ignores modifiers and stops at both ends', async () => {
  const user = userEvent.setup()
  await start()
  await user.click(screen.getByRole('button', { name: 'Блок питания' }))
  const dialog = screen.getByRole('dialog')
  await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
  expect(dialog).toHaveTextContent('Блок питания')
  await user.keyboard('{ArrowLeft}{ArrowLeft}')
  expect(dialog).toHaveTextContent('В наличии')
  await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
  expect(dialog).toHaveTextContent('Запасной кабель')
})

it('keeps the previous payment state when approval fails', async () => {
  const user = userEvent.setup()
  const fetcher = await start({ ...demo, scenario: 'review', step: 2 })
  const approve = screen.getByRole('button', { name: 'Согласовать 1 позицию' })
  await user.click(approve)
  await user.click(screen.getByRole('button', { name: 'Назад' }))
  await user.click(approve)
  fetcher.mockResolvedValueOnce(new Response(null, { status: 409 }))
  await user.click(screen.getByRole('button', { name: 'Подтвердить' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось подтвердить')
  expect(screen.getByText('Не оплачен')).toBeVisible()
})

it('explains an already paid schedule with an undated line', async () => {
  const user = userEvent.setup()
  const view = {
    ...demo,
    scenario: 'packing',
    step: 3,
    paymentStatus: 'paid',
    shippingGroups: [
      {
        shippingEta: '1 рабочий день после оплаты',
        itemIds: [37],
        totalKopecks: demo.totalKopecks,
      },
      { shippingEta: null, itemIds: [38], totalKopecks: 1200 },
    ],
    items: [
      { ...offer, shippingEta: '1 рабочий день после оплаты' },
      { ...offer, shippingEta: null, id: 38 },
      second,
    ],
    processedCount: 2,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(view)),
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Сроки отгрузки' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('с момента оплаты')
  expect(dialog).toHaveTextContent('1 рабочий день')
  expect(dialog).toHaveTextContent('Срок уточняется')
})

it('renders an unpriced list before a quote is issued', async () => {
  history.replaceState(null, '', '#orders')
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        ...demo,
        scenario: 'received',
        step: 0,
        paymentStatus: 'none',
        invoice: null,
        totalKopecks: null,
      }),
    ),
  )
  render(<App />)
  expect(await screen.findByText('Цена уточняется')).toBeVisible()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  await userEvent.setup().click(screen.getByRole('link', { name: /Заявка №B-12/ }))
  expect(await screen.findByText('Счёт пока не выставлен')).toBeVisible()
})
