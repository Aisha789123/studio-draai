/*
  contact.js - the small contact form in the Visit section.
  Name, email and a message. The form checks the fields the same way the booking form
  does, and then shows a friendly "sent" message. There is no server: nothing is sent.
  The collection panel can also fill in the message for you ("I'd like to reserve piece 03"),
  see prefill() below.
*/

// A simple email check: something, an @, something, a dot, something.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initContact() {
  const form = document.getElementById('contactForm');
  const success = document.getElementById('contactSuccess');
  const successText = document.getElementById('contactSuccessText');
  const againButton = document.getElementById('contactAgain');

  // Show a message under one field, or clear it when the message is empty.
  function setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const error = document.getElementById(inputId + 'Error');
    error.textContent = message;
    input.closest('.field').classList.toggle('has-error', message !== '');
    input.setAttribute('aria-invalid', message !== '' ? 'true' : 'false');
    if (message !== '') {
      input.setAttribute('aria-describedby', inputId + 'Error');
    } else {
      input.removeAttribute('aria-describedby');
    }
  }

  // Check every field. Returns true when the form can be "sent".
  function validate() {
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const message = form.elements.message.value.trim();
    const problems = [];

    setFieldError('contactName', name.length < 2 ? 'Please fill in your name.' : '');
    if (name.length < 2) {
      problems.push('contactName');
    }

    setFieldError('contactEmail', emailPattern.test(email) ? '' : 'That email address does not look right yet.');
    if (!emailPattern.test(email)) {
      problems.push('contactEmail');
    }

    setFieldError('contactMessage', message.length < 5 ? 'A few more words, please.' : '');
    if (message.length < 5) {
      problems.push('contactMessage');
    }

    if (problems.length > 0) {
      document.getElementById(problems[0]).focus();
      return false;
    }
    return true;
  }

  // Pretend to send the message, and swap the form for a short thank-you.
  function showSuccess() {
    const firstName = form.elements.name.value.trim().split(' ')[0];
    successText.textContent =
      'Thanks, ' + firstName + '. Noor reads everything between firings and will write back to ' +
      form.elements.email.value.trim() + ', usually within two days.';
    form.hidden = true;
    success.hidden = false;
    success.focus();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (validate()) {
      showSuccess();
    }
  });

  // "Write another" brings back an empty form.
  againButton.addEventListener('click', () => {
    form.reset();
    ['contactName', 'contactEmail', 'contactMessage'].forEach((id) => setFieldError(id, ''));
    success.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  });

  return {
    // Put a ready-made message in the form, for example from the collection panel.
    prefill(message) {
      success.hidden = true;
      form.hidden = false;
      form.elements.message.value = message;
    },
    element: document.getElementById('contact')
  };
}
