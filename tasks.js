// Local calendar dates are day labels. Converting them to UTC could shift a task by one day.
function dateKey(date) {
    const pad = value => String(value).padStart(2, '0');
    return [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

function localDay(key) {
    return new Date(key + 'T12:00:00');
}

function isDay(key) {
    return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) &&
        key >= '0001-01-01' && dateKey(localDay(key)) === key;
}

function dayView(tasks, date, filter) {
    const daily = tasks.filter(task => task.date === date);
    const total = daily.length;
    const completed = daily.filter(task => task.completed).length;
    const pending = total - completed;
    const rounded = total ? Math.round(100 * completed / total) : 0;
    const percentage = pending ? Math.min(99, rounded) : rounded;
    const visible = filter === 'all' ? daily : daily.filter(task => task.completed === (filter === 'completed'));
    return { visible, total, completed, pending, percentage };
}

const taskStorageKey = 'daymark-tasks';
const backupKey = 'daymark-tasks-backup';
const taskTextLimit = 200;

class InvalidList extends Error {
    constructor(raw) {
        super('Unreadable task list');
        this.raw = raw;
    }
}
class TaskConflict extends Error {}

function decodeTasks(raw, today) {
    if (raw === null) return { tasks: [], migrated: false };
    let tasks;
    try {
        tasks = JSON.parse(raw);
    } catch {
        throw new InvalidList(raw);
    }
    if (!Array.isArray(tasks)) throw new InvalidList(raw);

    // Validate the whole list before writing anything. Never silently discard a bad row.
    const ids = new Set();
    let migrated = false;
    for (const task of tasks) {
        if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || ids.has(task.id) ||
            typeof task.text !== 'string' || !task.text.trim() || task.text.length > taskTextLimit ||
            typeof task.completed !== 'boolean') throw new InvalidList(raw);
        ids.add(task.id);
        if (!Object.hasOwn(task, 'date')) {
            task.date = today;
            migrated = true;
        }
        if (!isDay(task.date)) throw new InvalidList(raw);
    }
    return { tasks, migrated };
}

// A new task should not reuse a recently deleted ID held by a dialog in another tab.
function newTaskId(tasks) {
    const value = new Uint32Array(1);
    do {
        crypto.getRandomValues(value);
    } while (value[0] === 0 || tasks.some(task => task.id === value[0]));
    return value[0];
}

// Apply just one change to the latest list. A stale dialog cannot undo a newer edit.
function applyTaskChange(tasks, change) {
    if (change.type === 'add') {
        tasks.push({ id: newTaskId(tasks), text: change.text, date: change.date, completed: false });
        return;
    }
    const original = change.original;
    const index = tasks.findIndex(task => task.id === original.id);
    const current = tasks[index];
    if (!current || current.date !== original.date || current.text !== original.text ||
        current.completed !== original.completed) throw new TaskConflict();
    if (change.type === 'delete') tasks.splice(index, 1);
    if (change.type === 'edit') Object.assign(current, { text: change.text, date: change.date });
    if (change.type === 'toggle') current.completed = !current.completed;
}

// Keep the first migration backup even if recovery is needed later.
function backUp(storage, raw, key) {
    const base = key;
    let suffix = 1;
    while (storage.getItem(key) !== null) {
        if (storage.getItem(key) === raw) return key;
        key = base + '-' + suffix++;
    }
    storage.setItem(key, raw);
    if (storage.getItem(key) !== raw) throw new Error('Backup failed');
    return key;
}

function updateStoredTasks(storage, today, change) {
    const raw = storage.getItem(taskStorageKey);
    const { tasks, migrated } = decodeTasks(raw, today);
    if (migrated) backUp(storage, raw, backupKey);
    if (change) applyTaskChange(tasks, change);
    if (migrated || change) {
        const serialized = JSON.stringify(tasks);
        decodeTasks(serialized, today);
        if (storage.getItem(taskStorageKey) !== raw) throw new TaskConflict();
        storage.setItem(taskStorageKey, serialized);
    }
    return tasks;
}

function recoverList(storage, original) {
    if (original === null || storage.getItem(taskStorageKey) !== original) throw new TaskConflict();
    const key = backUp(storage, original, 'daymark-tasks-recovery');
    if (storage.getItem(taskStorageKey) !== original) throw new TaskConflict();
    storage.setItem(taskStorageKey, '[]');
    return key;
}

// Export the same functions to Node's built-in test runner. No build step is needed.
if (typeof module !== 'undefined') {
    module.exports = { dateKey, localDay, isDay, dayView, updateStoredTasks, recoverList, InvalidList, TaskConflict };
}
