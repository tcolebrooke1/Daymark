// The list holds every day. The selected date and filter decide which rows to show.
const taskInput = document.getElementById('task-input');
const taskList = document.getElementById('task-list');
const filters = document.querySelectorAll('.filter-btn');
const editDialog = document.getElementById('edit-dialog');
const editInput = document.getElementById('edit-input');
const editDate = document.getElementById('edit-date');
const deleteDialog = document.getElementById('delete-dialog');
const calendar = document.getElementById('calendar-days');
const warning = document.getElementById('storage-warning');

let tasks = [];
let today = dateKey(new Date());
let selectedDate = today;
let month = firstOfMonth(today);
let filter = 'all';
let selectedTask;
let canSave = true;

// Use local dates in the same YYYY-MM-DD format as the date input.
function dateKey(date) {
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return String(date.getFullYear()).padStart(4, '0') + '-' + mm + '-' + dd;
}

function firstOfMonth(key) {
    return new Date(key.slice(0, 7) + '-01T12:00:00');
}

function loadTasks() {
    try {
        const raw = localStorage.getItem('daymark-tasks');
        if (raw === null) return;
        const saved = JSON.parse(raw);
        if (!Array.isArray(saved)) throw new Error('Invalid list');
        let needsDates = false;
        for (const task of saved) {
            if (!Number.isSafeInteger(task.id) || typeof task.text !== 'string' || typeof task.completed !== 'boolean') {
                throw new Error('Invalid task');
            }
            if (task.date === undefined) {
                task.date = today;
                needsDates = true;
            }
            if (dateKey(new Date(task.date + 'T12:00:00')) !== task.date) {
                throw new Error('Invalid date');
            }
        }
        tasks = saved;
        if (needsDates) {
            localStorage.setItem('daymark-tasks-backup', raw);
            saveTasks();
        }
    } catch {
        // Leave unreadable data alone so a new task cannot overwrite it.
        canSave = false;
        warning.hidden = false;
    }
}

function saveTasks() {
    if (!canSave) return;
    try {
        localStorage.setItem('daymark-tasks', JSON.stringify(tasks));
        warning.hidden = true;
    } catch {
        warning.hidden = false;
    }
}

// Every task change follows the same two steps.
function saveAndDisplay(message) {
    saveTasks();
    displayDay(message);
}

function description(input) {
    const text = input.value.trim();
    input.setCustomValidity(text ? '' : 'Please enter a task description.');
    if (!text) input.reportValidity();
    return text;
}

taskInput.oninput = () => taskInput.setCustomValidity('');
editInput.oninput = () => editInput.setCustomValidity('');

document.getElementById('task-form').onsubmit = event => {
    event.preventDefault();
    const text = description(taskInput);
    if (!text) return;
    let id = Date.now();
    while (tasks.some(task => task.id === id)) id++;
    tasks.push({ id, text, completed: false, date: selectedDate });
    if (filter === 'completed') filter = 'pending';
    taskInput.value = '';
    saveAndDisplay('Task added.');
    taskInput.focus();
};

// Copy the HTML template and connect its controls to this specific task.
function createRow(task) {
    const row = document.getElementById('task-row').content.firstElementChild.cloneNode(true);
    const checkbox = row.querySelector('input');
    const edit = row.querySelector('.edit-btn');
    const remove = row.querySelector('.delete-btn');
    row.dataset.id = task.id;
    row.querySelector('.task-text').textContent = task.text;
    row.classList.toggle('completed', task.completed);
    checkbox.checked = task.completed;
    checkbox.onchange = () => {
        task.completed = checkbox.checked;
        saveAndDisplay(task.completed ? 'Task completed.' : 'Task marked pending.');
        const sameBox = taskList.querySelector(`[data-id="${task.id}"] input`);
        (sameBox || taskInput).focus();
    };

    edit.setAttribute('aria-label', 'Edit ' + task.text);
    edit.onclick = () => {
        selectedTask = task;
        editInput.value = task.text;
        editInput.setCustomValidity('');
        editDate.value = task.date;
        editDialog.showModal();
        editInput.select();
    };
    remove.setAttribute('aria-label', 'Delete ' + task.text);
    remove.onclick = () => {
        selectedTask = task;
        document.getElementById('delete-task-name').textContent = task.text;
        deleteDialog.showModal();
    };
    return row;
}

document.getElementById('edit-form').onsubmit = event => {
    event.preventDefault();
    const text = description(editInput);
    if (!text) return;
    selectedTask.text = text;
    selectedTask.date = editDate.value;
    editDialog.close();
    saveTasks();
    selectDay(selectedTask.date, 'Task updated.');
    taskList.querySelector(`[data-id="${selectedTask.id}"] .edit-btn`).focus();
};

document.getElementById('delete-form').onsubmit = event => {
    event.preventDefault();
    tasks = tasks.filter(task => task !== selectedTask);
    deleteDialog.close();
    saveAndDisplay('Task deleted.');
    taskInput.focus();
};
document.getElementById('cancel-edit').onclick = () => editDialog.close();
document.getElementById('cancel-delete').onclick = () => deleteDialog.close();

for (const button of filters) {
    button.onclick = () => {
        filter = button.dataset.filter;
        displayDay('Filter changed.');
    };
}

function displayDay(message) {
    const daily = tasks.filter(task => task.date === selectedDate);
    let visible = daily;
    if (filter === 'pending') visible = daily.filter(task => !task.completed);
    if (filter === 'completed') visible = daily.filter(task => task.completed);

    for (const button of filters) {
        button.setAttribute('aria-pressed', button.dataset.filter === filter);
    }
    const label = new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { dateStyle: 'full' });
    document.getElementById('selected-date').textContent = label;
    document.getElementById('progress-date').textContent = label;
    taskList.replaceChildren();
    for (const task of visible) taskList.append(createRow(task));

    const empty = document.getElementById('empty-message');
    empty.hidden = visible.length > 0;
    empty.textContent = daily.length ? 'No tasks match this filter.' : 'No tasks for this day. Add one to get started!';
    const total = daily.length + (daily.length === 1 ? ' task' : ' tasks');
    const count = filter === 'all' ? total : visible.length + ' of ' + total;
    document.getElementById('task-count').textContent = count;
    document.getElementById('task-status').textContent = `${message} ${label}. Showing ${filter}, ${count}.`;
    updateStats(daily);
    drawCalendar();
}

// Count the full day, even when the list is filtered.
function updateStats(daily) {
    const total = daily.length;
    const completed = daily.filter(task => task.completed).length;
    const pending = total - completed;
    let percentage = total ? Math.round(completed / total * 100) : 0;
    if (pending && percentage === 100) percentage = 99;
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

// Browsing months only changes the calendar. Selecting a date changes the list.
function selectDay(key, message) {
    selectedDate = key;
    month = firstOfMonth(key);
    filter = 'all';
    displayDay(message);
}

function drawCalendar() {
    const heading = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    document.getElementById('calendar-heading').textContent = heading;
    calendar.replaceChildren();
    let row = calendar.insertRow();
    for (let i = 0; i < month.getDay(); i++) row.insertCell();

    const date = new Date(month);
    while (date.getMonth() === month.getMonth()) {
        if (row.cells.length === 7) row = calendar.insertRow();
        const key = dateKey(date);
        const button = document.createElement('button');
        const hasTasks = tasks.some(task => task.date === key);
        button.dataset.date = key;
        button.textContent = date.getDate();
        button.classList.toggle('has-tasks', hasTasks);
        button.setAttribute('aria-label', date.toDateString() + (hasTasks ? ', has tasks' : ''));
        button.setAttribute('aria-pressed', key === selectedDate);
        if (key === today) button.setAttribute('aria-current', 'date');
        button.tabIndex = key === selectedDate ? 0 : -1;
        button.onclick = () => {
            selectDay(key, 'Date selected.');
            taskInput.focus();
        };
        row.insertCell().append(button);
        date.setDate(date.getDate() + 1);
    }
    if (!calendar.querySelector('[tabindex="0"]')) calendar.querySelector('button').tabIndex = 0;
}

calendar.onkeydown = event => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!step[event.key]) return;
    event.preventDefault();
    const date = new Date(event.target.dataset.date + 'T12:00:00');
    date.setDate(date.getDate() + step[event.key]);
    month = new Date(date);
    month.setDate(1);
    drawCalendar();
    calendar.querySelector(`[data-date="${dateKey(date)}"]`).focus();
};

function changeMonth(offset) {
    month.setMonth(month.getMonth() + offset);
    drawCalendar();
}
document.getElementById('prev-month').onclick = () => changeMonth(-1);
document.getElementById('next-month').onclick = () => changeMonth(1);
document.getElementById('choose-date').onclick = () => {
    month = firstOfMonth(selectedDate);
    drawCalendar();
    calendar.querySelector('[aria-pressed="true"]').focus();
};
document.getElementById('calendar-today').onclick = () => {
    updateClock();
    selectDay(today, 'Back to today.');
    taskInput.focus();
};

function updateClock() {
    const now = new Date();
    const hour = now.getHours();
    let greeting = 'Good evening!';
    if (hour < 12) greeting = 'Good morning!';
    else if (hour < 18) greeting = 'Good afternoon!';
    document.getElementById('greeting').textContent = greeting;
    document.getElementById('today-date').textContent = now.toDateString();
    if (today !== dateKey(now)) {
        const followingToday = selectedDate === today;
        today = dateKey(now);
        if (followingToday) selectDay(today, 'New day.');
        else drawCalendar();
    }
}

function setTheme(dark) {
    document.body.classList.toggle('dark', dark);
    document.getElementById('theme-icon').textContent = dark ? '☀' : '☾';
    document.getElementById('theme-text').textContent = dark ? 'Light mode' : 'Dark mode';
    document.getElementById('hero-art-image').src = dark ? 'assets/productivity-dark.webp' : 'assets/productivity-light.webp';
}

document.getElementById('theme-toggle').onclick = () => {
    const dark = !document.body.classList.contains('dark');
    setTheme(dark);
    try {
        localStorage.setItem('daymark-theme', dark ? 'dark' : 'light');
    } catch {
        document.getElementById('task-status').textContent = 'Theme preference could not be saved.';
    }
};

try {
    setTheme(localStorage.getItem('daymark-theme') === 'dark');
} catch {
    setTheme(false);
}
loadTasks();
updateClock();
displayDay('Ready.');
setInterval(updateClock, 60000);
document.addEventListener('visibilitychange', updateClock);
