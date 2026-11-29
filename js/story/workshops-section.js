/*
  workshops-section.js - the list of workshops and the booking form.
  It builds one row per workshop from js/data/workshops.js. The "Book" button in a row
  opens a small form (a <dialog>) with name, email and date. The form checks the fields,
  then shows a friendly confirmation. There is no server: nothing is actually sent.
*/

import { workshops, maxSpots } from '../data/workshops.js';
import { formatPrice } from '../data/pieces.js';
import { padNumber } from '../utils/helpers.js';

// A simple email check: something, an @, something, a dot, something.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initWorkshops() {
  renderWorkshopList();
  setUpBookingDialog();
}

// Count the free places over all dates of one workshop.
function totalSpotsLeft(workshop) {
  return workshop.sessions.reduce((total, session) => total + session.spotsLeft, 0);
}

// One line per date, like "Sat 12 Dec ... 2 of 6 left".
function buildSessionLine(session) {
  const item = document.createElement('li');
  item.className = 'workshop__session mono';
  if (session.spotsLeft === 0) {
    item.classList.add('is-full');
  } else if (session.spotsLeft <= 2) {
    item.classList.add('is-low');
  }

  const date = document.createElement('span');
  date.className = 'workshop__date';
  date.textContent = session.label;

  const time = document.createElement('span');
  time.className = 'workshop__time';
  time.textContent = session.time;

  const spots = document.createElement('span');
  spots.className = 'workshop__spots';
  spots.textContent = session.spotsLeft === 0 ? 'Full' : session.spotsLeft + ' of ' + maxSpots + ' left';

  item.append(date, spots, time);
  return item;
}

function renderWorkshopList() {
  const list = document.getElementById('workshopList');

  workshops.forEach((workshop, index) => {
    const row = document.createElement('li');
    row.className = 'workshop';
    row.setAttribute('data-reveal', '');

    const isFull = totalSpotsLeft(workshop) === 0;

    row.innerHTML = `
      <p class="workshop__index mono">${padNumber(index + 1, 2)}</p>
      <div class="workshop__main">
        <h3 class="workshop__title">${workshop.title}</h3>
        <p class="workshop__text">${workshop.text}</p>
      </div>
      <ul class="workshop__sessions" aria-label="Dates"></ul>
      <div class="workshop__facts">
        <p class="workshop__price">${formatPrice(workshop.price)}</p>
        <p class="mono">${workshop.duration}</p>
        <p class="mono workshop__level">${workshop.level}</p>
      </div>
      <button class="button ${index === 0 ? 'button--solid' : 'button--line'} workshop__action" type="button" data-workshop="${workshop.id}">
        ${isFull ? 'Join the waiting list' : 'Book a spot'}
      </button>
    `;

    const sessionList = row.querySelector('.workshop__sessions');
    workshop.sessions.forEach((session) => {
      sessionList.append(buildSessionLine(session));
    });

    list.append(row);
  });
}

function setUpBookingDialog() {
  const dialog = document.getElementById('bookingDialog');
  const form = document.getElementById('bookingForm');
  const title = document.getElementById('bookingTitle');
  const dateSelect = document.getElementById('bookingDate');
  const success = document.getElementById('bookingSuccess');
  const successText = document.getElementById('bookingSuccessText');
  let currentWorkshop = workshops[0];

  // Fill the date menu with the dates of the chosen workshop. Full dates cannot be picked.
  function fillDates(workshop) {
    dateSelect.innerHTML = '';
    const placeholder = new Option('Choose a date', '');
    dateSelect.append(placeholder);
    workshop.sessions.forEach((session) => {
      const spotsText = session.spotsLeft === 0 ? 'full' : session.spotsLeft + ' of ' + maxSpots + ' left';
      const option = new Option(session.label + ', ' + session.time + ' (' + spotsText + ')', session.date);
      option.disabled = session.spotsLeft === 0;
      dateSelect.append(option);
    });
  }

  function openBooking(workshopId) {
    currentWorkshop = workshops.find((workshop) => workshop.id === workshopId) || workshops[0];
    title.textContent = currentWorkshop.title;
    fillDates(currentWorkshop);
    form.reset();
    clearErrors();
    form.hidden = false;
    success.hidden = true;
    dialog.showModal();
    form.querySelector('#bookingName').focus();
  }

  function closeBooking() {
    dialog.close();
  }

  // Show a message under one field, or clear it when message is empty.
  function setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const error = document.getElementById(inputId + 'Error');
    const field = input.closest('.field');
    error.textContent = message;
    field.classList.toggle('has-error', message !== '');
    input.setAttribute('aria-invalid', message !== '' ? 'true' : 'false');
    if (message !== '') {
      input.setAttribute('aria-describedby', inputId + 'Error');
    } else {
      input.removeAttribute('aria-describedby');
    }
  }

  function clearErrors() {
    setFieldError('bookingName', '');
    setFieldError('bookingEmail', '');
    setFieldError('bookingDate', '');
  }

  // Check every field. Returns true when the form can be "sent".
  function validateBooking() {
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const date = form.elements.date.value;
    let firstProblem = null;

    if (name.length < 2) {
      setFieldError('bookingName', 'Please fill in your name.');
      firstProblem = firstProblem || 'bookingName';
    } else {
      setFieldError('bookingName', '');
    }

    if (!emailPattern.test(email)) {
      setFieldError('bookingEmail', 'That email address does not look right yet.');
      firstProblem = firstProblem || 'bookingEmail';
    } else {
      setFieldError('bookingEmail', '');
    }

    if (date === '') {
      setFieldError('bookingDate', 'Pick one of the dates.');
      firstProblem = firstProblem || 'bookingDate';
    } else {
      setFieldError('bookingDate', '');
    }

    if (firstProblem) {
      document.getElementById(firstProblem).focus();
      return false;
    }
    return true;
  }

  // Pretend to send the booking and show a friendly confirmation.
  function showSuccess() {
    const name = form.elements.name.value.trim().split(' ')[0];
    const session = currentWorkshop.sessions.find((item) => item.date === form.elements.date.value);
    successText.textContent =
      'Thanks, ' + name + '. Your spot for “' + currentWorkshop.title + '” on ' + session.label +
      ' is saved. Wear something that can get muddy, and leave the rings at home. ' +
      'A confirmation is on its way to ' + form.elements.email.value.trim() + '.';
    form.hidden = true;
    success.hidden = false;
    document.getElementById('bookingDone').focus();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (validateBooking()) {
      showSuccess();
    }
  });

  // Clear a field's error as soon as the visitor starts fixing it.
  form.addEventListener('input', (event) => {
    if (event.target.id && document.getElementById(event.target.id + 'Error')) {
      setFieldError(event.target.id, '');
    }
  });

  // Every "Book" button on the page opens the form.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-workshop]');
    if (button) {
      openBooking(button.getAttribute('data-workshop'));
    }
  });

  document.getElementById('bookingClose').addEventListener('click', closeBooking);
  document.getElementById('bookingDone').addEventListener('click', closeBooking);

  // Clicking on the dark area around the form closes it too.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      closeBooking();
    }
  });
}
