/*
  header.js - the top bar and the mobile menu.
  The header hides when you scroll down (more room for the pots) and comes back as soon as
  you scroll up. On small screens the "Menu" button opens a full-screen menu with big links.
  js/main.js starts this and passes in a scrollTo function, so menu links use the same
  smooth scrolling as the rest of the page.
*/

// How far you need to scroll before the header starts hiding, in pixels.
const hideAfter = 120;

/*
  The header floats over the page, so it must switch to light text when a dark section
  (the kiln or the footer) slides underneath it. We watch a thin strip at the top of the
  window: when a dark section is in that strip, the body gets .is-dark.
*/
function watchDarkSections() {
  const darkSections = document.querySelectorAll('.kiln, .site-footer');
  const underHeader = new Set();
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          underHeader.add(entry.target);
        } else {
          underHeader.delete(entry.target);
        }
      });
      document.body.classList.toggle('is-dark', underHeader.size > 0);
    },
    { rootMargin: '0px 0px -95% 0px' }
  );
  darkSections.forEach((section) => observer.observe(section));
}

export function initHeader({ scrollTo }) {
  watchDarkSections();
  const header = document.getElementById('siteHeader');
  const menuToggle = document.getElementById('menuToggle');
  const mobileMenu = document.getElementById('mobileMenu');
  let lastScrollY = window.scrollY;
  let menuIsOpen = false;

  // Show or hide the header depending on the scroll direction.
  function updateHeaderOnScroll() {
    const scrollY = window.scrollY;
    const goingDown = scrollY > lastScrollY;
    const movedEnough = Math.abs(scrollY - lastScrollY) > 4;

    header.classList.toggle('is-scrolled', scrollY > 20);

    if (!menuIsOpen && movedEnough) {
      header.classList.toggle('is-hidden', goingDown && scrollY > hideAfter);
    }
    if (movedEnough) {
      lastScrollY = scrollY;
    }
  }

  function openMenu() {
    menuIsOpen = true;
    mobileMenu.hidden = false;
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.querySelector('.menu-toggle__label').textContent = 'Close';
    document.body.classList.add('menu-open');
    header.classList.remove('is-hidden');
    animateMenuLinksIn();
  }

  function closeMenu() {
    menuIsOpen = false;
    mobileMenu.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.querySelector('.menu-toggle__label').textContent = 'Menu';
    document.body.classList.remove('menu-open');
  }

  // The big menu links slide up one after another, if GSAP is available.
  function animateMenuLinksIn() {
    if (!window.gsap || !document.documentElement.classList.contains('has-motion')) {
      return;
    }
    window.gsap.fromTo(
      mobileMenu.querySelectorAll('.mobile-menu__list a'),
      { yPercent: 60, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.7, ease: 'power3.out', stagger: 0.05 }
    );
  }

  menuToggle.addEventListener('click', () => {
    if (menuIsOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  // Close the menu with the Escape key.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuIsOpen) {
      closeMenu();
      menuToggle.focus();
    }
  });

  // Every link that points to a section on this page scrolls there smoothly.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetId = link.getAttribute('href');
      const target = targetId === '#top' ? document.body : document.querySelector(targetId);
      if (!target) {
        return;
      }
      event.preventDefault();
      if (menuIsOpen) {
        closeMenu();
      }
      scrollTo(target);
    });
  });

  // If the screen grows wide while the menu is open, close it.
  window.matchMedia('(min-width: 1081px)').addEventListener('change', (event) => {
    if (event.matches && menuIsOpen) {
      closeMenu();
    }
  });

  window.addEventListener('scroll', updateHeaderOnScroll, { passive: true });
  updateHeaderOnScroll();
}
