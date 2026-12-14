

# Daymark: Personal Productivity Dashboard

## Overview

Daymark is a responsive personal productivity dashboard designed to help users organize, manage, and track their daily tasks through a clean and intuitive interface.

This project was developed as part of Phase 4 of the Developer Bootcamp at the National Insurance Board (NIB), with a focus on responsive web development using vanilla HTML, CSS, and JavaScript.

## Features

- Create, edit, complete, and delete tasks.
- Filter tasks by completion status.
- View dynamic task statistics.
- Track task completion through a circular progress indicator.
- Choose a calendar day to view its tasks and daily progress.
- Switch between light and dark mode.
- Dynamically update illustrations based on the selected theme.
- Save tasks and theme preferences using LocalStorage.
- Responsive layouts for desktop, tablet, and mobile devices.
- Accessible controls and keyboard navigation.

## Technologies Used

- **HTML5:** Semantic structure and accessibility.
- **CSS3:** Styling, CSS Grid, Flexbox, custom properties, media queries, and transitions.
- **JavaScript (ES6+):** DOM manipulation, event handling, application state, and dynamic functionality.
- **LocalStorage:** Client-side data persistence.

The application does not require external libraries, frameworks, APIs, or databases.

## Project Structure

    Daymark/
    ├── assets/
    │   ├── productivity-light.webp
    │   └── productivity-dark.webp
    ├── index.html
    ├── style.css
    ├── script.js
    └── README.md

## Running the Application

1. Clone or download the repository.
2. Open the project folder in Visual Studio Code.
3. Launch `index.html` using Live Server. Use the same browser, host and port to see saved tasks.

No additional dependencies or installation steps are required.

## Using the Calendar

Choose a date to see its tasks, then enter a new task. A dot marks days with tasks. Use the month arrows to browse or **Back to today** to return to the current date. You can also use the arrow keys to move between days and Enter to select one.

To move a task, select **Edit task**, change its scheduled date and save. The list opens on the new date. Filters narrow the list while the statistics still count every task on that day.

## How Saving Works

Each task has an ID, description, completion status and date. Daymark saves the array as JSON in localStorage and reads it back on page load. Older tasks without dates are backed up and assigned to the local day when you first open this version.

This project is designed for one browser tab at a time. Editing in multiple tabs can overwrite changes. Clearing site data removes the saved tasks and backup.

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
