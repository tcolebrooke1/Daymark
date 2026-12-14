// Optional integration check. Uses a fresh browser profile and serves only local app files.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

test('daily lists, migration and concurrent saves survive a reload', async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const context = await browser.newContext({ timezoneId: 'America/Nassau' });
    const url = 'http://localhost:3210/index.html';
    const files = ['index.html', 'style.css', 'script.js', 'tasks.js', 'storage.js',
        'assets/productivity-light.webp', 'assets/productivity-dark.webp'];
    await context.route('**/*', route => {
        const file = new URL(route.request().url()).pathname.slice(1);
        return files.includes(file) ? route.fulfill({ path: path.join(__dirname, '..', file) }) : route.abort();
    });

    const first = await context.newPage();
    // Already the 15th in UTC, still the 14th in Nassau.
    await first.clock.setFixedTime(new Date('2026-05-15T02:00:00Z'));
    const legacy = JSON.stringify([{ id: 7, text: 'Read notes', completed: true }]);
    await first.goto(url);
    await first.evaluate(raw => localStorage.setItem('daymark-tasks', raw), legacy);
    await first.reload();
    await first.locator('[data-id="7"]').waitFor();
    assert.equal(await first.evaluate(() => localStorage.getItem('daymark-tasks-backup')), legacy);
    await first.click('[data-date="2026-05-15"]');
    await first.fill('#task-input', 'Call Sam');
    await first.press('#task-input', 'Enter');
    await first.getByText('Call Sam', { exact: true }).waitFor();
    await first.click('#calendar-today');
    assert.deepEqual(await first.locator('.task-text').allTextContents(), ['Read notes']);

    const second = await context.newPage();
    await second.goto(url);
    await second.locator('[data-id="7"]').waitFor();
    const tabs = [first, second];
    const expected = ['Read notes'];
    for (let round = 1; round <= 10; round++) {
        const names = ['Milk ' + round, 'Bread ' + round];
        expected.push(...names);
        await Promise.all(tabs.map((tab, i) => tab.fill('#task-input', names[i])));
        // Submit both drafts without waiting for the first write to finish.
        await Promise.all(tabs.map(tab => tab.evaluate(() => document.querySelector('#task-form').requestSubmit())));
        await Promise.all(tabs.map(tab => tab.waitForFunction(count =>
            document.querySelectorAll('.task-item').length === count, expected.length)));
    }
    await first.reload();
    await first.locator('[data-id="7"]').waitFor();
    assert.deepEqual((await first.locator('.task-text').allTextContents()).sort(), expected.sort());
    await first.click('[data-date="2026-05-15"]');
    assert.deepEqual(await first.locator('.task-text').allTextContents(), ['Call Sam']);
});
