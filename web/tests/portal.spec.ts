import { expect, test as base } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const test = base.extend<{ browserErrors: void }>({
  browserErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
      })
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

test('serves the quoted total and keeps the pending line unpriced', async ({ request }) => {
  const response = await request.get('/api/orders/current')
  expect(response.ok()).toBe(true)
  if (process.env.PLAYWRIGHT_DEMO === '1') {
    expect(response.url()).toBe('https://eviltest.ru/api/orders/current')
    expect(response.headers()['x-portal-slot']).toMatch(/^(blue|green)$/)
  }
  const order = await response.json()
  expect(order).toMatchObject({ number: '853933', processedCount: 9, totalKopecks: 13178600 })
  expect(order.items).toHaveLength(10)
  expect(order.items.filter((item: { status: string }) => item.status === 'pending')).toEqual([
    expect.objectContaining({ lineTotalKopecks: null }),
  ])
})

test('keeps the portal name in the header and tab across sections', async ({ page }) => {
  const response = await page.goto('/')
  const name = 'Кабинет покупателя'
  const orderTitle = 'Заявка №853933 · ' + name
  expect(await response?.text()).toContain('<title>' + name + '</title>')
  const home = page.getByRole('link', { name, exact: true })
  await expect(home).toBeVisible()
  await expect(page).toHaveTitle(orderTitle)
  for (const section of ['Мои заявки', 'Счета']) {
    await page.getByRole('link', { name: section, exact: true }).click()
    await expect(page).toHaveTitle(section + ' · ' + name)
  }
  await home.click()
  await expect(page).toHaveTitle(orderTitle)
})

test('invoice is downloadable and identical to the supplied PDF', async ({ page }) => {
  await page.goto('/')
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: /Скачать счёт/ }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/853933\.pdf$/)
  expect(await readFile(await file.path())).toEqual(await readFile('../materials/invoice-demo.pdf'))
})

test('payer details, six scenarios and approval without payment', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Реквизиты покупателя/ }).click()
  await expect(page.getByRole('dialog')).toContainText('buyer@example.com')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Реквизиты покупателя/ })).toBeFocused()
  const demo = async (label: string) => {
    await page.getByRole('button', { name: /Демо-режим/ }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
  }
  await demo('Заявка принята')
  await expect(page.getByText('Счёт пока не выставлен')).toBeVisible()
  await expect(page.getByRole('link', { name: /Скачать счёт/ })).toHaveCount(0)
  await demo('Нужно согласование')
  await page.getByRole('button', { name: /Согласовать 9 позиций/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByText('Предложение согласовано')).toBeVisible()
  await expect(page.getByText('Не оплачен')).toBeVisible()
  await demo('Сборка заказа')
  await expect(page.getByText('Оплачен', { exact: true })).toBeVisible()
  await expect(page.getByRole('table')).not.toContainText('после оплаты')
  await demo('Заказ отгружен')
  await expect(page.getByRole('heading', { name: 'Заказ отгружен' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Не оплачен')).toBeVisible()
})

for (const width of [320, 390, 600, 768, 1024, 1025, 1440, 1920]) {
  test('readable at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByText('Ожидает подбора', { exact: true }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const shipping = page.getByRole('button', { name: 'Сроки отгрузки' })
    if (width >= 390) expect(await shipping.innerText()).toBe('Сроки отгрузки')
    const button = (await shipping.boundingBox())!
    const search = (await page.getByRole('searchbox').boundingBox())!
    expect(button.x + button.width <= search.x || button.y + button.height <= search.y).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await page.getByRole('button', { name: /В подборе 1/ }).click()
    await expect(page.getByRole('table')).not.toContainText('Sinikon')
    await expect(page.getByRole('table')).toContainText('Тройник DN160/110')
  })
}

test('line details and navigation keep the same invoice', async ({ page }) => {
  await page.goto('/')
  const item = page.getByRole('button', { name: 'Клапан обратный канализационный DN110' })
  await item.click()
  const details = page.getByRole('dialog')
  await expect(details).toContainText('DEMO-009')
  await expect(details).toContainText('5–7 рабочих дней после оплаты')
  await expect(details).toContainText('17 242 ₽')
  await page.keyboard.press('Escape')
  await expect(details).not.toBeVisible()
  await page.getByRole('link', { name: 'Мои заявки' }).click()
  await page.getByRole('link', { name: /Заявка №853933/ }).click()
  await page.getByRole('link', { name: 'Счета' }).click()
  await expect(page.getByRole('link', { name: /Скачать счёт/ })).toHaveAttribute(
    'href',
    '/api/orders/853933/invoice',
  )
  await page.getByRole('link', { name: /Перейти к заявке/ }).click()
  await expect(page.getByRole('table')).toBeVisible()
})

for (const width of [320, 1280]) {
  test('shipping windows and product comparison at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const schedule = page.getByRole('button', { name: 'Сроки отгрузки' })
    await schedule.click()
    const dialog = page.getByRole('dialog')
    const groups = dialog.locator('details')
    await expect(groups).toHaveCount(3)
    const second = groups.nth(1)
    await expect(second).toContainText('65 942 ₽')
    await second.locator('summary').click()
    await expect(second.getByRole('listitem')).toHaveCount(2)
    await expect(second.getByText('Клапан обратный канализационный DN110')).toBeVisible()
    await groups.last().locator('summary').click()
    await expect(groups.last()).not.toContainText('₽')
    await expect(groups.last().getByText('Тройник DN160/110 45°')).toBeVisible()
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await page.keyboard.press('Escape')
    await expect(schedule).toBeFocused()
    await page.getByRole('button', { name: /Труба ПВХ Sinikon/ }).click()
    await expect(dialog).toContainText('3 м')
    await expect(dialog).toContainText('3000 мм')
    await page.keyboard.press('ArrowRight')
    await expect(dialog).toContainText('DEMO-002')
    await page.keyboard.press('ArrowLeft')
    await expect(dialog).toContainText('DEMO-001')
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Демо-режим' }).click()
    await page.getByRole('button', { name: 'Заказ отгружен' }).click()
    await expect(page.getByRole('heading', { name: 'Заказ отгружен' })).toBeVisible()
    await expect(schedule).toHaveCount(0)
  })
}

test('keeps the column names visible while reading the last lines', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const last = page.getByRole('button', { name: 'Тройник DN160/110 45°', exact: true })
  await last.scrollIntoViewIfNeeded()
  await expect(page.getByRole('columnheader', { name: 'Сумма' })).toBeInViewport()
})

test('keyboard shortcut, scenario menu and search retain focus', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('table').waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  const demo = page.getByRole('button', { name: 'Демо-режим' })
  await demo.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Заявка принята' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(demo).toBeFocused()
  const search = page.getByRole('searchbox')
  await search.fill('клапан')
  await page.getByRole('button', { name: 'Очистить поиск' }).click()
  await expect(search).toBeFocused()
})

test('clicking the backdrop closes payer details without losing the opener', async ({ page }) => {
  await page.goto('/')
  const payer = page.getByRole('button', { name: /Реквизиты покупателя/ })
  await payer.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(payer).toBeFocused()
})
