/*
  newsletter.js - the sign-up form in the footer.
  It checks the email address and shows a short confirmation under the field.
  Nothing is sent anywhere; it only shows how the real form would behave.
*/

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initNewsletter() {
  const form = document.getElementById('newsletterForm');
  const input = document.getElementById('newsletterEmail');
  const message = document.getElementById('newsletterMessage');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = input.value.trim();

    if (!emailPattern.test(email)) {
      message.textContent = 'Please enter a valid email address.';
      message.classList.add('is-error');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }

    message.classList.remove('is-error');
    input.setAttribute('aria-invalid', 'false');
    message.textContent = 'Thank you. We will email ' + email + ' when new pieces are available.';
    form.reset();
  });
}
