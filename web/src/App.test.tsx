import { afterEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import data from '../../materials/order.json'
import App from './App'

// jsdom lacks the native dialog methods. Playwright checks focus and Escape in Chromium.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function loadOrder() {
  const view = {
    ...data,
    scenario: 'matching',
    step: 1,
    invoice: { ...data.invoice, url: '/api/orders/853933/invoice' },
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(view)),
  )
  render(<App />)
  return screen.findByRole('heading', { name: /Заявка №853933/ })
}

it('links the two product names, invoice and partial total', async () => {
  await loadOrder()
  const table = screen.getByRole('table')
  expect(within(table).getAllByRole('row')).toHaveLength(11)
  const first = within(table).getAllByRole('row')[1]
  expect(first).toHaveTextContent(data.items[0].clientName)
  expect(first).toHaveTextContent('Труба ПВХ Sinikon')
  expect(first).toHaveTextContent('16 304 ₽')
  expect(screen.getAllByText('131 786 ₽').length).toBeGreaterThan(0)
  expect(screen.getByRole('link', { name: /Скачать счёт/ })).toHaveAttribute(
    'href',
    '/api/orders/853933/invoice',
  )
  expect(screen.getByText('Не оплачен')).toBeVisible()
})

it('isolates the pending line without claiming a price', async () => {
  const user = userEvent.setup()
  await loadOrder()
  await user.click(screen.getByRole('button', { name: /В подборе 1/ }))
  const rows = within(screen.getByRole('table')).getAllByRole('row')
  expect(rows).toHaveLength(2)
  expect(rows[1]).toHaveTextContent(data.items[9].clientName)
  expect(rows[1]).toHaveTextContent('4 шт.')
  expect(rows[1]).not.toHaveTextContent('₽')
  expect(rows[1]).toHaveTextContent('Ожидает подбора')
  expect(screen.getAllByText('131 786 ₽').length).toBeGreaterThan(0)
})

it('searches names and SKUs and clears an empty result', async () => {
  const user = userEvent.setup()
  await loadOrder()
  const field = screen.getByRole('searchbox')
  await user.type(field, 'demo-009')
  expect(screen.getByRole('table')).toHaveTextContent('Клапан обратный')
  expect(screen.getByRole('table')).not.toHaveTextContent('Sinikon')
  await user.clear(field)
  await user.type(field, 'xyz')
  await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }))
  expect(screen.getByRole('table')).toHaveTextContent('Sinikon')
})

it('can recover when the API fails', async () => {
  const user = userEvent.setup()
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ ...data, scenario: 'matching', step: 1 }))
  vi.stubGlobal('fetch', fetcher)
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Повторить' }))
  expect(await screen.findByRole('heading', { name: /Заявка №853933/ })).toBeVisible()
})

it('points directly to the unresolved product even with a search active', async () => {
  const user = userEvent.setup()
  await loadOrder()
  await user.type(screen.getByRole('searchbox'), 'Sinikon')
  await user.click(screen.getByRole('button', { name: /тройник DN160\/110/i }))
  const table = screen.getByRole('table')
  expect(table).toHaveTextContent(data.items[9].clientName)
  expect(table).not.toHaveTextContent('Sinikon')
  expect(screen.getByRole('searchbox')).toHaveValue('')
})

it('retries the scenario that failed, keeping the previous quote until it succeeds', async () => {
  const user = userEvent.setup()
  await loadOrder()
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ...data, scenario: 'review', step: 2 }))
  vi.stubGlobal('fetch', fetcher)
  await user.click(screen.getByRole('button', { name: 'Демо-режим' }))
  await user.click(screen.getByRole('button', { name: 'Нужно согласование' }))
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.getByText('Подбираем товары')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(fetcher.mock.calls[1][0]).toBe('/api/orders/current?scenario=review')
  expect(await screen.findByText('Согласуйте предложение')).toBeVisible()
})

it('opens the shipping breakdown for the complete order regardless of the product search', async () => {
  const user = userEvent.setup()
  const view = {
    ...data,
    scenario: 'matching',
    step: 1,
    shippingGroups: [
      {
        shippingEta: data.items[0].shippingEta,
        itemIds: [1, 2, 3, 4, 5, 6, 7],
        totalKopecks: 6584400,
      },
      { shippingEta: data.items[7].shippingEta, itemIds: [8, 9], totalKopecks: 6594200 },
    ],
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(view)),
  )
  render(<App />)
  await user.type(await screen.findByRole('searchbox'), 'Sinikon')
  await user.click(screen.getByRole('button', { name: 'Сроки отгрузки' }))
  const dialog = await screen.findByRole('dialog', { name: 'Сроки отгрузки' })
  expect(dialog).toHaveTextContent('после оплаты')
  expect(dialog).toHaveTextContent('65 844 ₽')
  expect(dialog).toHaveTextContent('65 942 ₽')
  expect(dialog).toHaveTextContent('131 786 ₽')
  expect(dialog).toHaveTextContent('Цена уточняется')
  expect(within(dialog).queryByText('0 ₽')).not.toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('searchbox')).toHaveValue('Sinikon')
})

it('compares both names and steps through only the matching search results', async () => {
  const user = userEvent.setup()
  await loadOrder()
  await user.type(screen.getByRole('searchbox'), 'отвод')
  await user.click(screen.getByRole('button', { name: /Отвод ПВХ.*45°/ }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText('Ваша заявка')).toBeVisible()
  expect(within(dialog).getByText('Предложение поставщика')).toBeVisible()
  expect(dialog).toHaveTextContent('Отвод DN110 45°')
  expect(dialog).toHaveTextContent('Отвод ПВХ для наружной канализации DN110, 45°')
  const prev = within(dialog).getByRole('button', { name: 'Предыдущая позиция' })
  const next = within(dialog).getByRole('button', { name: 'Следующая позиция' })
  expect(prev).toBeDisabled()
  await user.click(next)
  expect(dialog).toHaveTextContent('Отвод DN110 87°')
  expect(next).toBeDisabled()
  await user.click(prev)
  expect(dialog).toHaveTextContent('DEMO-003')
})

it('labels an unanswered request without duplicating it as a quote', async () => {
  const user = userEvent.setup()
  await loadOrder()
  await user.click(screen.getByRole('button', { name: 'Тройник DN160/110 45°' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getAllByText('Тройник DN160/110 45°')).toHaveLength(1)
  expect(dialog).toHaveTextContent('Ожидает подбора')
  expect(dialog).not.toHaveTextContent('₽')
})

it('distinguishes the current step, the next step and the payment state', async () => {
  await loadOrder()
  const steps = screen.getByRole('list', { name: 'Этап 2 из 5' })
  const parts = within(steps).getAllByRole('listitem')
  expect(parts).toHaveLength(5)
  expect(parts[0]).toHaveTextContent('Завершено')
  expect(parts[1]).toHaveAttribute('aria-current', 'step')
  expect(parts[2]).toHaveTextContent('Далее. Согласование')
  expect(steps).not.toHaveTextContent('оплачен')
  expect(within(screen.getByRole('region', { name: 'Счёт' })).getByText('Не оплачен')).toBeVisible()
})

it('identifies the unquoted name as the original request in the pending view', async () => {
  const user = userEvent.setup()
  await loadOrder()
  await user.click(screen.getByRole('button', { name: /В подборе 1/ }))
  expect(screen.getByRole('columnheader', { name: 'Позиция из заявки' })).toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Товар поставщика' })).not.toBeInTheDocument()
})
