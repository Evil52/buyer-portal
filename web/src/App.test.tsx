import { afterEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import data from '../../materials/order.json'
import App from './App'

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
