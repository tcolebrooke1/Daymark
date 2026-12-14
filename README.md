# Daymark: Personal Productivity Dashboard

## Overview

Daymark is a responsive personal productivity dashboard designed to help users organize, manage, and track their daily tasks through a clean and intuitive interface.

This project was developed as part of Phase 4 of the Developer Bootcamp at the National Insurance Board (NIB), with a focus on responsive web development using vanilla HTML, CSS, and JavaScript.

## Features

- Select a calendar day to create, edit, complete, or delete its tasks.
- Reschedule a task in Edit task, keeping its completion status.
- Filter the selected day by completion status.
- View daily statistics and track progress with a circular indicator.
- See which dates have tasks and jump back to today.
- Switch between light and dark mode.
- Dynamically update illustrations based on the selected theme.
- Save tasks and theme preferences in the current browser profile.
- Responsive layouts for desktop, tablet, and mobile devices.
- Accessible controls and keyboard navigation.

## Planning a Day

Daymark opens on today’s date. Select a day in the calendar, then enter a task under **My tasks**. The date below the heading shows where new tasks will go. Select that date to jump to the calendar, especially on small screens.

- A ring marks today, a filled circle marks the selected date, and a dot means at least one task is scheduled.
- The month arrows let you browse without changing the task list. Selecting a date or using **Back to today** shows all tasks for that day.
- In **Edit task**, change **Scheduled date** and save. Daymark opens the destination day. The original day no longer contains the task.
- Pending and Completed narrow the list. The counts and progress ring always cover the entire selected day.
- Use Tab to reach the calendar. Move by day or week with the arrow keys, or use Home and End to move to the start or end of the week. Press Enter or Space to select a date.
- At midnight, a view of today follows the new day. A different selected date stays in place. Tasks remain on their scheduled dates until you move or delete them.

## Technologies Used

- **HTML5:** Semantic structure and accessibility.
- **CSS3:** Styling, CSS Grid, Flexbox, custom properties, media queries, and transitions.
- **JavaScript (ES6+):** DOM manipulation, event handling, application state, and dynamic functionality.
- **IndexedDB and localStorage** provide browser storage and cross-tab updates.

The application runs entirely in the browser without an external library or server database.

## Project Structure

    Daymark/
    ├── assets/
    │   ├── productivity-light.webp
    │   └── productivity-dark.webp
    ├── index.html
    ├── style.css
    ├── tasks.js         # Local dates, daily totals, validation and migration
    ├── storage.js       # Browser storage transactions
    ├── script.js        # Interface and events
    ├── tests/
    │   ├── tasks.test.js
    │   └── scheduling.browser.js
    └── README.md

## Running the Application

1. Clone or download the repository.
2. Open the project folder in Visual Studio Code.
3. Launch `index.html` using Live Server on localhost in a modern browser. The app needs no build step or package installation.

## Storage and Upgrades

The `daymark` IndexedDB database holds the current task list. Daymark keeps a JSON copy in localStorage under `daymark-tasks`. The theme uses `daymark-theme`. Keep the same scheme, host and port to access existing tasks. A preview on a different origin has separate storage. Storage for directly opened files can vary by browser. Clearing site data also removes the backups.

Close any tabs still running the old version before upgrading. On the first successful load, Daymark backs up the original list under `daymark-tasks-backup` and assigns undated tasks the browser’s current local date. Existing IDs, descriptions, completion states and scheduled dates stay intact. Dates are stored as `YYYY-MM-DD`. Reloading keeps these assignments.

If the list is unreadable, writes stop. **Reload saved tasks** tries to read it again. **Back up and reset** asks for confirmation, verifies a copy under `daymark-tasks-recovery`, then starts an empty list. Different backups get numbered suffixes. If a save fails, check storage permissions and space, then retry the change.

IndexedDB transactions serialize saves across tabs. Each change reads the latest committed list and checks for conflicting edits. Other tabs refresh through storage events.

## Testing

Run `node --test` from the project folder with Node.js 22 or later. The tests use only the built-in test runner and temporary in-memory storage.

For an optional two-tab integration check with Playwright, run the following in a development copy. It uses a fresh Chromium profile with sample data and no live server.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/scheduling.browser.js
```

To check the interactions manually, use a fresh profile and sample tasks.

1. Add one task today and another on the 15th of a different month. Switch between them, then reload and confirm both tasks are still on their own dates.
2. Complete one task, move it to the other day and verify the dots, totals, filters and progress.
3. Open two tabs on the same origin. Add a different task in each and reload both. Edit the same task in both tabs and verify the second save reports a conflict.
4. Try the date controls with a keyboard and in forced colors. Confirm that focus and the selected day remain distinct.

## Learning Objectives

- Implement responsive layouts using CSS Grid and Flexbox.
- Apply reusable design tokens through CSS custom properties.
- Understand DOM manipulation and JavaScript event handling.
- Manage application state using JavaScript.
- Implement persistent client-side storage.
- Maintain separation between structure, presentation, and functionality.
- Apply accessibility and usability principles.

## Author

Trent Colebrooke

Senior Programmer (Developer I)

National Insurance Board, The Bahamas
