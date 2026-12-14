const test = require('node:test');
const assert = require('node:assert/strict');
const {
    dateKey, localDay, isDay, dayView, updateStoredTasks, recoverList, InvalidList, TaskConflict
} = require('../tasks.js');

const today = '2026-12-14';
const tomorrow = '2026-12-15';
const listKey = 'daymark-tasks';
const backupKey = 'daymark-tasks-backup';
const milk = { id: 1, text: 'Buy milk', completed: false, date: today };
const addMilk = { type: 'add', text: milk.text, date: today };

// A fresh stand-in for localStorage for each test.
function makeStorage(raw = null) {
    const data = new Map([[listKey, raw]]);
    return {
        getItem(key) { return data.get(key) ?? null; },
        setItem(key, value) { data.set(key, String(value)); }
    };
}

test('date keys use the local calendar even near midnight', () => {
    assert.equal(dateKey(new Date(2026, 0, 1, 0, 1)), '2026-01-01');
    assert.equal(dateKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
    assert.equal(dateKey(localDay('2024-02-29')), '2024-02-29');
    assert.ok(isDay('2024-02-29'));
    for (const invalid of ['2025-02-29', '2026-04-31', '2026-1-01', '0000-01-01', '', null]) {
        assert.equal(isDay(invalid), false);
    }
});

test('filters change visible rows while totals cover the whole selected day', () => {
    const done = { ...milk, id: 2, text: 'Call Sam', completed: true };
    const tasks = [milk, done, { ...milk, id: 3, date: tomorrow }];
    const totals = { total: 2, completed: 1, pending: 1, percentage: 50 };
    assert.deepEqual(dayView(tasks, today, 'pending'), { ...totals, visible: [milk] });
    assert.deepEqual(dayView(tasks, today, 'completed'), { ...totals, visible: [done] });
    assert.deepEqual(dayView(tasks, today, 'all'), { ...totals, visible: [milk, done] });
});

test('only a nonempty, fully completed day reaches 100%', () => {
    for (const [done, total, expected] of [[0, 0, 0], [1, 3, 33], [2, 3, 67], [199, 200, 99], [200, 200, 100]]) {
        const tasks = Array.from({ length: total }, (_, i) => ({ ...milk, id: i + 1, completed: i < done }));
        assert.equal(dayView(tasks, today, 'all').percentage, expected);
    }
});

test('migration backs up the original once and dates only undated tasks', () => {
    const legacy = { id: 5, text: 'Read', completed: true };
    const scheduled = { ...milk, date: tomorrow };
    const raw = JSON.stringify([legacy, scheduled], null, 2);
    const storage = makeStorage(raw);
    const expected = [{ ...legacy, date: today }, scheduled];
    assert.deepEqual(updateStoredTasks(storage, today), expected);
    assert.equal(storage.getItem(backupKey), raw);
    storage.setItem = () => assert.fail('Reload should not rewrite tasks or backups');
    assert.deepEqual(updateStoredTasks(storage, tomorrow), expected);
});

test('moving, completing and deleting a task leave the other day intact', () => {
    const storage = makeStorage();
    const [original] = updateStoredTasks(storage, today, addMilk);
    const [, second] = updateStoredTasks(storage, today, { ...addMilk, text: 'Walk' });
    const [moved] = updateStoredTasks(storage, today, {
        type: 'edit', original, text: 'Buy bread', date: tomorrow
    });
    assert.deepEqual(moved, { ...original, text: 'Buy bread', date: tomorrow });
    const [done] = updateStoredTasks(storage, today, { type: 'toggle', original: moved });
    assert.deepEqual(done, { ...moved, completed: true });
    updateStoredTasks(storage, today, { type: 'delete', original: done });
    assert.deepEqual(updateStoredTasks(storage, tomorrow), [second]);
});

test('two tabs can add independently and a stale edit cannot overwrite a newer one', () => {
    const storage = makeStorage();
    const [original] = updateStoredTasks(storage, today, addMilk);
    const [first, second] = updateStoredTasks(storage, today, { ...addMilk, text: 'Walk' });
    assert.equal(first.text, milk.text);
    assert.equal(second.text, 'Walk');
    assert.notEqual(first.id, second.id);
    const latest = updateStoredTasks(storage, today, { type: 'toggle', original: first });
    const edit = { type: 'edit', original, text: 'Buy cereal', date: today };
    assert.throws(() => updateStoredTasks(storage, today, edit), TaskConflict);
    assert.deepEqual(updateStoredTasks(storage, today), latest);
});

test('a bad list is protected until explicit recovery backs it up', () => {
    for (const raw of ['{bad', '{}', JSON.stringify([milk, null]), JSON.stringify([milk, milk])]) {
        const storage = makeStorage(raw);
        assert.throws(() => updateStoredTasks(storage, today, addMilk), InvalidList);
        assert.equal(storage.getItem(listKey), raw);
        const key = recoverList(storage, raw);
        assert.equal(storage.getItem(key), raw);
        assert.deepEqual(updateStoredTasks(storage, today), []);
        assert.throws(() => recoverList(storage, raw), TaskConflict);
    }
});

test('a failed backup or save preserves the existing list', () => {
    const raw = JSON.stringify([{ id: 1, text: 'Read', completed: false }]);
    for (const failed of [backupKey, listKey]) {
        const storage = makeStorage(raw);
        const save = storage.setItem;
        storage.setItem = (key, value) => {
            if (key === failed) throw new Error('Quota exceeded');
            save(key, value);
        };
        assert.throws(() => updateStoredTasks(storage, today), /Quota exceeded/);
        assert.equal(storage.getItem(listKey), raw);
    }
});

test('new IDs stay safe and unique near the largest integer, even after reload', () => {
    const storage = makeStorage(JSON.stringify([milk, { ...milk, id: Number.MAX_SAFE_INTEGER - 1 }]));
    updateStoredTasks(storage, today, addMilk);
    updateStoredTasks(storage, today, addMilk);
    const ids = updateStoredTasks(storage, tomorrow).map(task => task.id);
    assert.equal(new Set(ids).size, 4);
    assert.ok(ids.every(Number.isSafeInteger));
});

test('recovering a second damaged list keeps the original backup intact', () => {
    const storage = makeStorage('bad data');
    const key = recoverList(storage, 'bad data');
    storage.setItem(listKey, 'different bad data');
    const secondKey = recoverList(storage, 'different bad data');
    assert.equal(storage.getItem(key), 'bad data');
    assert.equal(storage.getItem(secondKey), 'different bad data');
});
