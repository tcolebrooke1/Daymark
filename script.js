// DOM references and application state.
const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const taskList = document.getElementById('task-list');
const filterButtons = document.querySelectorAll('.filter-btn');
const themeToggle = document.getElementById('theme-toggle');
const heroArtImage = document.getElementById('hero-art-image');
const editDialog = document.getElementById('edit-dialog');
const deleteDialog = document.getElementById('delete-dialog');
const editInput = document.getElementById('edit-input');
const storageWarning = document.getElementById('storage-warning');
const taskStorageKey = 'daymark-tasks';
const themeStorageKey = 'daymark-theme';
const themeImages = {
    light: 'assets/productivity-light.webp',
    dark: 'assets/productivity-dark.webp'
};

let tasks = [];
let currentFilter = 'all';
let nextId = 1;
let editingId = null;
let deletingId = null;

// Restore valid, unique tasks from LocalStorage.
function loadTasks() {
    try {
        const saved = JSON.parse(localStorage.getItem(taskStorageKey) || '[]');
        if (!Array.isArray(saved)) return;
        const seenIds = new Set();
        tasks = saved.filter(function (task) {
            if (!task || !Number.isSafeInteger(task.id) || task.id < 1 ||
                task.id >= Number.MAX_SAFE_INTEGER || seenIds.has(task.id) ||
                typeof task.text !== 'string' || !task.text.trim() ||
                task.text.length > 200 || typeof task.completed !== 'boolean') return false;
            seenIds.add(task.id);
            return true;
        });
        nextId = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
        if (nextId >= Number.MAX_SAFE_INTEGER) {
            tasks.forEach((task, index) => { task.id = index + 1; });
            nextId = tasks.length + 1;
        }
    } catch (error) {
        storageWarning.hidden = false;
        console.warn('Could not load saved tasks.', error);
    }
}

function saveTasks() {
    try {
        localStorage.setItem(taskStorageKey, JSON.stringify(tasks));
        storageWarning.hidden = true;
    } catch (error) {
        storageWarning.hidden = false;
        console.warn('Tasks could not be saved.', error);
    }
}

function announce(message) {
    document.getElementById('task-status').textContent = message;
}

// Display the date and greeting using the browser's local time.
function updateGreeting() {
    const now = new Date();
    const hour = now.getHours();
    let greeting = 'Good evening!';
    if (hour < 12) greeting = 'Good morning!';
    else if (hour < 18) greeting = 'Good afternoon!';
    document.getElementById('greeting').textContent = greeting;
    document.getElementById('today-date').textContent = now.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric'
    });
}

// Apply the selected filter and synchronize the filter buttons.
function setFilter(filter) {
    currentFilter = filter;
    filterButtons.forEach(function (button) {
        const active = button.dataset.filter === filter;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    renderTasks();
}

filterButtons.forEach(function (button) {
    button.addEventListener('click', function () {
        setFilter(button.dataset.filter);
    });
});

// Reject whitespace-only task descriptions.
function validateTaskInput(input) {
    const text = input.value.trim();
    input.setCustomValidity(text ? '' : 'Please enter a task description.');
    if (!text) input.reportValidity();
    return text;
}

[taskInput, editInput].forEach(function (input) {
    input.addEventListener('input', function () { input.setCustomValidity(''); });
});

taskForm.addEventListener('submit', function (event) {
    event.preventDefault();
    const text = validateTaskInput(taskInput);
    if (!text) return;
    tasks.push({ id: nextId++, text: text, completed: false });
    taskInput.value = '';
    saveTasks();
    // A new task is pending, so switch away from Completed if necessary.
    setFilter(currentFilter === 'completed' ? 'pending' : currentFilter);
    announce('Task added.');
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

    checkbox.addEventListener('change', function () {
        task.completed = checkbox.checked;
        saveTasks();
        if (currentFilter === 'all') {
            item.classList.toggle('completed', task.completed);
            updateStats();
        } else {
            renderTasks();
            document.querySelector('.filter-btn.active').focus();
        }
        announce(task.completed ? 'Task completed.' : 'Task marked pending.');
    });
    editButton.addEventListener('click', function () { openEditDialog(task); });
    deleteButton.addEventListener('click', function () { openDeleteDialog(task); });
    actions.append(editButton, deleteButton);
    item.append(label, actions);
    return item;
}

// Render the tasks that match the current filter.
function renderTasks() {
    const visibleTasks = tasks.filter(function (task) {
        if (currentFilter === 'completed') return task.completed;
        if (currentFilter === 'pending') return !task.completed;
        return true;
    });
    taskList.replaceChildren();
    visibleTasks.forEach(task => taskList.appendChild(createTaskItem(task)));

    const emptyMessage = document.getElementById('empty-message');
    emptyMessage.hidden = visibleTasks.length > 0;
    emptyMessage.textContent = tasks.length === 0
        ? 'No tasks yet. Add something to get started!'
        : 'No tasks match this filter.';
    updateStats();
}

// Edit an existing task using a native dialog.
function openEditDialog(task) {
    editingId = task.id;
    editInput.setCustomValidity('');
    editInput.value = task.text;
    editDialog.showModal();
    editInput.select();
}

document.getElementById('edit-form').addEventListener('submit', function (event) {
    event.preventDefault();
    const text = validateTaskInput(editInput);
    if (!text) return;
    const task = tasks.find(entry => entry.id === editingId);
    if (!task) { editDialog.close(); return; }
    task.text = text;
    saveTasks();
    editDialog.close();
    renderTasks();
    taskList.querySelector(`[data-id="${task.id}"] .edit-btn`)?.focus();
    announce('Task updated.');
});
document.getElementById('cancel-edit').addEventListener('click', () => editDialog.close());
editDialog.addEventListener('close', function () {
    editingId = null;
    editInput.setCustomValidity('');
});

// Ask for confirmation before removing a task.
function openDeleteDialog(task) {
    deletingId = task.id;
    document.getElementById('delete-task-name').textContent = task.text;
    deleteDialog.showModal();
}
document.getElementById('delete-form').addEventListener('submit', function (event) {
    event.preventDefault();
    tasks = tasks.filter(entry => entry.id !== deletingId);
    saveTasks();
    deleteDialog.close();
    renderTasks();
    taskInput.focus();
    announce('Task deleted.');
});
document.getElementById('cancel-delete').addEventListener('click', () => deleteDialog.close());
deleteDialog.addEventListener('close', function () { deletingId = null; });

// Calculate statistics from all tasks, not only visible tasks.
function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter(task => task.completed).length;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.round(completed / total * 100);
    document.getElementById('total-count').textContent = total;
    document.getElementById('pending-count').textContent = pending;
    document.getElementById('completed-count').textContent = completed;
    document.getElementById('task-count').textContent = total + (total === 1 ? ' task' : ' tasks');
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
        console.warn('Theme preference could not be saved.', error);
    }
});

// Browse months independently of the task list.
const calendarHeading = document.getElementById('calendar-heading');
const calendarDays = document.getElementById('calendar-days');
let calendarMonth = new Date();
calendarMonth.setDate(1);

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const today = new Date();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const weeks = Math.ceil((firstDay + daysInMonth) / 7);

    calendarHeading.textContent = calendarMonth.toLocaleDateString('en-US', {
        month: 'long', year: 'numeric'
    });
    calendarDays.replaceChildren();

    for (let week = 0; week < weeks; week++) {
        const row = document.createElement('tr');
        for (let weekday = 0; weekday < 7; weekday++) {
            const cell = document.createElement('td');
            const day = week * 7 + weekday - firstDay + 1;
            if (day >= 1 && day <= daysInMonth) {
                const date = document.createElement('span');
                date.textContent = day;
                if (year === today.getFullYear() && month === today.getMonth() && day === today.getDate()) {
                    date.setAttribute('aria-current', 'date');
                }
                cell.appendChild(date);
            }
            row.appendChild(cell);
        }
        calendarDays.appendChild(row);
    }
}

function changeMonth(offset) {
    calendarMonth.setMonth(calendarMonth.getMonth() + offset);
    renderCalendar();
}

document.getElementById('prev-month').addEventListener('click', () => changeMonth(-1));
document.getElementById('next-month').addEventListener('click', () => changeMonth(1));
document.getElementById('calendar-today').addEventListener('click', function () {
    calendarMonth = new Date();
    calendarMonth.setDate(1);
    renderCalendar();
});

// Initialize the dashboard.
loadTasks();
loadTheme();
updateGreeting();
renderCalendar();
renderTasks();
