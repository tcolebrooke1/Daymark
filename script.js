const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const taskList = document.getElementById('task-list');
const filterButtons = document.querySelectorAll('.filter-btn');
const themeToggle = document.getElementById('theme-toggle');
const heroArtImage = document.getElementById('hero-art-image');
const editDialog = document.getElementById('edit-dialog');
const deleteDialog = document.getElementById('delete-dialog');
const editInput = document.getElementById('edit-input');
const editDate = document.getElementById('edit-date');
const calendarHeading = document.getElementById('calendar-heading');
const calendarDays = document.getElementById('calendar-days');
const storageWarning = document.getElementById('storage-warning');
const resetStorage = document.getElementById('reset-storage');
const themeStorageKey = 'daymark-theme';
const themeImages = {
    light: 'assets/productivity-light.webp',
    dark: 'assets/productivity-dark.webp'
};

let tasks = [];
let currentFilter = 'all';
let today = dateKey(new Date());
let selectedDate = today;
let calendarMonth = firstOfMonth(today);
let editingTask = null;
let deletingTask = null;
let invalidValue = null;
let saving = false;

function announce(message) {
    document.getElementById('task-status').textContent = message;
}

// A queued edit or deletion can be canceled while another tab is saving.
function withTaskStore(action, signal) {
    const run = () => taskTransaction(action, signal);
    return navigator.locks ? navigator.locks.request(taskStorageKey, { signal }, run) : run();
}

function showStorageError(error) {
    const conflict = error instanceof TaskConflict;
    const invalid = error instanceof InvalidList;
    let message = 'Daymark could not read or save tasks. Check browser permissions and available space, then retry your change.';
    if (conflict) message = 'Another tab changed these tasks. Review the latest list and try again.';
    if (invalid) message = 'Daymark could not read the saved list. Your original data is untouched. Retry or back up the saved data and start a new list.';
    invalidValue = invalid ? error.raw : null;
    resetStorage.hidden = !invalid;
    document.getElementById('storage-message').textContent = message;
    storageWarning.hidden = false;

    const dialog = document.querySelector('.task-dialog[open]');
    if (dialog) {
        const notice = dialog.querySelector('[role="alert"]');
        notice.textContent = conflict ? 'Another tab changed or deleted this task. Copy any edits before canceling and check the latest list.' : message;
        notice.hidden = false;
    }
}

async function refreshTasks() {
    try {
        const latest = await withTaskStore(storage => updateStoredTasks(storage, dateKey(new Date())));
        const changed = JSON.stringify(tasks) !== JSON.stringify(latest);
        tasks = latest;
        storageWarning.hidden = true;
        if (changed) renderDashboard('Task list updated.');
    } catch (error) {
        showStorageError(error);
    }
}

async function saveChange(change, dialog) {
    if (saving) {
        announce('A save is still in progress. Please retry this change.');
        return false;
    }
    saving = true;
    // Escape and Cancel must also cancel writes waiting for another tab's lock.
    const controller = new AbortController();
    const cancel = () => controller.abort();
    dialog?.addEventListener('close', cancel);
    try {
        tasks = await withTaskStore(storage => {
            if (dialog && !dialog.open) throw new DOMException('Dialog closed', 'AbortError');
            return updateStoredTasks(storage, dateKey(new Date()), change);
        }, controller.signal);
        storageWarning.hidden = true;
        return true;
    } catch (error) {
        if (error.name === 'AbortError') return false;
        if (error instanceof TaskConflict) await refreshTasks();
        showStorageError(error);
        return false;
    } finally {
        dialog?.removeEventListener('close', cancel);
        saving = false;
    }
}

document.getElementById('retry-storage').addEventListener('click', async () => {
    await refreshTasks();
    if (storageWarning.hidden) taskInput.focus();
});
resetStorage.addEventListener('click', async () => {
    const original = invalidValue;
    if (!confirm('Keep a backup in this browser and replace the unreadable task list with an empty one?')) return;
    try {
        const key = await withTaskStore(storage => recoverList(storage, original));
        await refreshTasks();
        taskInput.focus();
        announce('Original data backed up under ' + key + '.');
    } catch (error) {
        showStorageError(error);
    }
});

window.addEventListener('storage', event => {
    if (event.key === taskStorageKey || event.key === null) refreshTasks();
    if (event.key === themeStorageKey || event.key === null) loadTheme();
});

function dayLabel(key) {
    return localDay(key).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
}

// Follow the local clock while preserving a deliberately selected day or browsed month.
let clockTimer;
function refreshClock() {
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Good morning!' : hour < 18 ? 'Good afternoon!' : 'Good evening!';
    document.getElementById('greeting').textContent = greeting;
    document.getElementById('today-date').textContent = now.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric'
    });

    const previous = today;
    today = dateKey(now);
    if (today !== previous) {
        if (selectedDate === previous) {
            selectedDate = today;
            if (dateKey(calendarMonth) === dateKey(firstOfMonth(previous))) calendarMonth = firstOfMonth(today);
        }
        renderDashboard('The date has changed.');
    }
    const next = new Date(now);
    next.setHours(hour < 12 ? 12 : hour < 18 ? 18 : 24, 0, 0, 0);
    clearTimeout(clockTimer);
    clockTimer = setTimeout(refreshClock, next - now);
}
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        refreshClock();
        refreshTasks();
    }
});
window.addEventListener('pageshow', event => {
    if (event.persisted) {
        refreshClock();
        refreshTasks();
        loadTheme();
    }
});

function setFilter(filter) {
    currentFilter = filter;
    filterButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
}

filterButtons.forEach(button => button.addEventListener('click', () => {
    setFilter(button.dataset.filter);
    renderTasks('Filter changed.');
}));

function validateTaskInput(input) {
    const text = input.value.trim();
    input.setCustomValidity(text ? '' : 'Please enter a task description.');
    if (!text) input.reportValidity();
    return text;
}

[taskInput, editInput].forEach(input => {
    input.maxLength = taskTextLimit;
    input.addEventListener('input', () => input.setCustomValidity(''));
});

taskForm.addEventListener('submit', async event => {
    event.preventDefault();
    const text = validateTaskInput(taskInput);
    if (!text) return;
    const date = selectedDate;
    if (!await saveChange({ type: 'add', text, date })) return;
    if (taskInput.value.trim() === text) taskInput.value = '';
    if (currentFilter === 'completed') setFilter('pending');
    renderDashboard('Task added.');
    taskInput.focus();
});

// Create a single task row with its controls.
function createTaskItem(task) {
    const item = document.createElement('li');
    item.className = 'task-item';
    item.dataset.id = String(task.id);
    item.classList.toggle('completed', task.completed);

    const label = document.createElement('label');
    label.className = 'task-label';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    const text = document.createElement('span');
    text.className = 'task-text';
    text.textContent = task.text;
    label.append(checkbox, text);

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-btn';
    editButton.textContent = '✎';
    editButton.title = 'Edit task';
    editButton.setAttribute('aria-label', 'Edit ' + task.text);
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-btn';
    deleteButton.textContent = '×';
    deleteButton.title = 'Delete task';
    deleteButton.setAttribute('aria-label', 'Delete ' + task.text);

    checkbox.addEventListener('change', async () => {
        const completed = checkbox.checked;
        if (!await saveChange({ type: 'toggle', original: task })) {
            checkbox.checked = task.completed;
            return;
        }
        renderDashboard(completed ? 'Task completed.' : 'Task marked pending.');
    });
    editButton.addEventListener('click', () => openEditDialog(task));
    deleteButton.addEventListener('click', () => openDeleteDialog(task));
    actions.append(editButton, deleteButton);
    item.append(label, actions);
    return item;
}

// Keep keyboard focus on the same action, or the nearest remaining row after removal.
function renderTasks(message) {
    const focused = document.activeElement;
    const row = focused.closest('.task-item');
    const rowIndex = Array.from(taskList.children).indexOf(row);
    const view = dayView(tasks, selectedDate, currentFilter);
    const label = (selectedDate === today ? 'Today, ' : '') + dayLabel(selectedDate);
    document.getElementById('selected-date').textContent = label;
    document.getElementById('progress-date').textContent = label;
    taskList.replaceChildren(...view.visible.map(createTaskItem));

    const empty = document.getElementById('empty-message');
    empty.hidden = view.visible.length > 0;
    empty.textContent = view.total === 0
        ? 'No tasks for this day. Add one to get started!'
        : 'No tasks match this filter.';
    const unit = view.total === 1 ? ' task' : ' tasks';
    const total = view.total + unit;
    const result = view.visible.length + ' of ' + total;
    document.getElementById('task-count').textContent = currentFilter === 'all' ? total : result;
    updateStats(view);

    if (row) {
        const next = taskList.querySelector(`[data-id="${row.dataset.id}"]`) ||
            taskList.children[rowIndex] || taskList.lastElementChild;
        const selector = focused.matches('input') ? 'input' : '.' + focused.className;
        (next?.querySelector(selector) || taskInput).focus();
    }
    if (message) {
        const filter = currentFilter === 'all' ? 'All tasks' : currentFilter;
        announce(`${message} ${label}. Showing ${filter}, ${result}.`);
    }
}

function renderDashboard(message) {
    renderTasks(message);
    renderCalendar();
}

// A refresh in another tab can replace a dialog's original focus target.
function restoreDialogFocus(task, selector) {
    if (document.activeElement === document.body) {
        const button = taskList.querySelector(`[data-id="${task.id}"] ${selector}`);
        (button || taskInput).focus();
    }
}

editDialog.addEventListener('close', () => restoreDialogFocus(editingTask, '.edit-btn'));
deleteDialog.addEventListener('close', () => restoreDialogFocus(deletingTask, '.delete-btn'));

function openEditDialog(task) {
    editingTask = task;
    document.getElementById('edit-error').hidden = true;
    editInput.setCustomValidity('');
    editInput.value = task.text;
    editDate.value = task.date;
    editDialog.showModal();
    editInput.select();
}

document.getElementById('edit-form').addEventListener('submit', async event => {
    event.preventDefault();
    const text = validateTaskInput(editInput);
    const date = editDate.value;
    if (!text || !isDay(date)) return;
    const original = editingTask;
    if (!await saveChange({ type: 'edit', original, text, date }, editDialog)) return;
    editDialog.close();
    if (original.date !== date) {
        selectedDate = date;
        calendarMonth = firstOfMonth(date);
    }
    renderDashboard(original.date === date ? 'Task updated.' : 'Task rescheduled.');
    taskList.querySelector(`[data-id="${original.id}"] .edit-btn`)?.focus();
});
document.getElementById('cancel-edit').addEventListener('click', () => editDialog.close());

function openDeleteDialog(task) {
    deletingTask = task;
    document.getElementById('delete-error').hidden = true;
    document.getElementById('delete-task-name').textContent = task.text;
    deleteDialog.showModal();
}

document.getElementById('delete-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!await saveChange({ type: 'delete', original: deletingTask }, deleteDialog)) return;
    deleteDialog.close();
    renderDashboard('Task deleted.');
});
document.getElementById('cancel-delete').addEventListener('click', () => deleteDialog.close());

// The filter affects visible rows. Totals and progress always cover the entire selected day.
function updateStats({ total, completed, pending, percentage }) {
    document.getElementById('total-count').textContent = total;
    document.getElementById('pending-count').textContent = pending;
    document.getElementById('completed-count').textContent = completed;
    document.getElementById('progress-percent').textContent = percentage + '%';
    const ring = document.getElementById('progress-ring');
    ring.style.setProperty('--progress', percentage + '%');
    ring.setAttribute('aria-valuenow', String(percentage));
    document.getElementById('progress-message').textContent = total === 0
        ? 'Ready when you are.'
        : completed === total ? 'All done. Nice work!' : `${completed} of ${total} tasks completed`;
}

// Apply a theme, update the action label and switch the banner image.
// Only save the theme on user interaction.
function setTheme(dark) {
    document.body.classList.toggle('dark', dark);
    document.getElementById('theme-icon').textContent = dark ? '☀' : '☾';
    document.getElementById('theme-text').textContent = dark ? 'Light mode' : 'Dark mode';
    heroArtImage.src = dark ? themeImages.dark : themeImages.light;
}
function loadTheme() {
    try {
        setTheme(localStorage.getItem(themeStorageKey) === 'dark');
    } catch (error) {
        setTheme(false);
    }
}
themeToggle.addEventListener('click', function () {
    const dark = !document.body.classList.contains('dark');
    setTheme(dark);
    try {
        localStorage.setItem(themeStorageKey, dark ? 'dark' : 'light');
    } catch (error) {
        announce('Theme changed for this page. Your preference could not be saved.');
    }
});

// Month arrows only browse. Selecting a day changes where new tasks will be saved.
function firstOfMonth(key) {
    return localDay(key.slice(0, 7) + '-01');
}

function selectDate(key) {
    selectedDate = key;
    calendarMonth = firstOfMonth(key);
    setFilter('all');
    renderDashboard('Day selected.');
    if (window.matchMedia('(max-width: 1100px)').matches) {
        const heading = document.getElementById('tasks-heading');
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'center' });
    }
}

function renderCalendar(focusKey) {
    const firstDay = calendarMonth.getDay();
    const last = new Date(calendarMonth);
    last.setMonth(last.getMonth() + 1, 0);
    const daysInMonth = last.getDate();
    const weeks = Math.ceil((firstDay + daysInMonth) / 7);
    const month = dateKey(calendarMonth).slice(0, 7);
    const counts = new Map();
    for (const task of tasks) counts.set(task.date, (counts.get(task.date) || 0) + 1);

    const title = calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (calendarHeading.textContent !== title) calendarHeading.textContent = title;
    document.getElementById('prev-month').disabled = month === '0001-01';
    document.getElementById('next-month').disabled = month === '9999-12';

    // One tab stop for the calendar. Arrow keys can reach every day, including other months.
    const focusedDate = calendarDays.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    const target = [focusKey, focusedDate, selectedDate, today, dateKey(calendarMonth)]
        .find(key => key && key.startsWith(month));
    const rows = document.createDocumentFragment();
    for (let week = 0; week < weeks; week++) {
        const row = document.createElement('tr');
        for (let weekday = 0; weekday < 7; weekday++) {
            const cell = row.insertCell();
            const day = week * 7 + weekday - firstDay + 1;
            if (day < 1 || day > daysInMonth) continue;
            const key = month + '-' + String(day).padStart(2, '0');
            const count = counts.get(key) || 0;
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.date = key;
            button.textContent = day;
            button.tabIndex = key === target ? 0 : -1;
            button.classList.toggle('has-tasks', count > 0);
            button.setAttribute('aria-label', dayLabel(key) + ', ' + count + (count === 1 ? ' task' : ' tasks'));
            button.setAttribute('aria-pressed', String(key === selectedDate));
            if (key === today) button.setAttribute('aria-current', 'date');
            button.addEventListener('click', () => selectDate(key));
            cell.appendChild(button);
        }
        rows.appendChild(row);
    }
    calendarDays.replaceChildren(rows);
    if (focusKey || focusedDate) calendarDays.querySelector('[tabindex="0"]').focus();
}

calendarDays.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const date = localDay(event.target.dataset.date);
    const offsets = {
        ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
        Home: -date.getDay(), End: 6 - date.getDay()
    };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    date.setDate(date.getDate() + offsets[event.key]);
    const key = dateKey(date);
    if (!isDay(key)) return;
    calendarMonth = firstOfMonth(key);
    renderCalendar(key);
});

function changeMonth(offset) {
    calendarMonth.setMonth(calendarMonth.getMonth() + offset);
    renderCalendar();
}

document.getElementById('prev-month').addEventListener('click', () => changeMonth(-1));
document.getElementById('next-month').addEventListener('click', () => changeMonth(1));
document.getElementById('calendar-today').addEventListener('click', () => {
    refreshClock();
    selectDate(today);
});
document.getElementById('choose-date').addEventListener('click', () => {
    calendarMonth = firstOfMonth(selectedDate);
    renderCalendar(selectedDate);
    document.querySelector('.calendar-panel').scrollIntoView({ block: 'center' });
});

loadTheme();
refreshClock();
renderDashboard();
refreshTasks();
