/**
 * @fileoverview Main application controller for ElectIQ.
 * Handles initialization, navigation, section management, theme control,
 * and Google Services bootstrapping.
 * @module app
 */

import { APP_CONFIG, CHART_CONFIG, PARTICLE_SYMBOLS } from './constants.js';
import { enforceCSP, validateInput } from './security.js';
import { qs, qsa, throttle, showToast, createElement } from './utils.js';
import { initAccessibility, announce, prefersReducedMotion, toggleHighContrast, adjustFontSize } from './accessibility.js';
import { initAssistant } from './assistant.js';
import { initTimeline } from './timeline.js';
import { initSimulator } from './simulator.js';
import { initQuiz } from './quiz.js';
import { initFirebase, trackSectionView, logAnalyticsEvent, signInWithGoogle, getLeaderboard, submitFeedback } from './firebase-config.js';
import { initGoogleServices } from './google-services.js';

/**
 * Initializes the entire application.
 * Called when the DOM is fully loaded.
 * @returns {Promise<void>}
 */
async function initApp() {
  /* Security first */
  enforceCSP();

  /* Accessibility setup */
  initAccessibility();

  /* Navigation setup */
  setupNavigation();
  setupMobileMenu();
  setupScrollEffects();

  /* Initialize Firebase (Auth, Firestore, Analytics) */
  await initFirebase();
  logAnalyticsEvent('app_initialized', { version: APP_CONFIG.APP_VERSION });

  /* Initialize feature modules */
  initTimeline();
  initAssistant();
  initSimulator();
  initQuiz();

  /* Initialize Google Services (Translate, Calendar, Maps) */
  initGoogleServices();

  /* Setup accessibility toolbar */
  setupAccessibilityToolbar();

  /* Animate hero section */
  animateHero();

  /* Google Charts integration (lazy-loaded) */
  loadGoogleCharts();

  /* Setup Google Sign-In, Leaderboard, and Feedback */
  setupGoogleSignIn();
  loadLeaderboard();
  setupFeedbackForm();

  announce('ElectIQ application loaded. Navigate using the menu or scroll through sections.');
}

/**
 * Sets up the main navigation with smooth scrolling and active state tracking.
 */
function setupNavigation() {
  const navLinks = qsa('.nav__link');

  navLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const targetId = link.getAttribute('href')?.replace('#', '');
      if (targetId) {
        navigateToSection(targetId);
        /* Close mobile menu if open */
        const navMenu = qs('.nav__menu');
        if (navMenu) {
          navMenu.classList.remove('nav__menu--open');
        }
      }
    });
  });

  /* Track active section on scroll */
  const sections = qsa('section[id]');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          updateActiveNav(entry.target.id);
          trackSectionView(entry.target.id);
        }
      });
    },
    { threshold: APP_CONFIG.INTERSECTION_THRESHOLD }
  );

  sections.forEach((section) => observer.observe(section));
}

/**
 * Navigates to a specific section with smooth scrolling.
 * @param {string} sectionId - The ID of the target section.
 */
function navigateToSection(sectionId) {
  const section = qs(`#${sectionId}`);
  if (!section) {
    return;
  }

  section.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  });

  updateActiveNav(sectionId);
  announce(`Navigated to ${sectionId.replace(/-/g, ' ')} section`);
}

/**
 * Updates the active navigation link visual state.
 * @param {string} sectionId - The currently active section ID.
 */
function updateActiveNav(sectionId) {
  const navLinks = qsa('.nav__link');
  navLinks.forEach((link) => {
    const href = link.getAttribute('href')?.replace('#', '');
    const isActive = href === sectionId;
    link.classList.toggle('nav__link--active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

/**
 * Sets up the mobile hamburger menu toggle.
 */
function setupMobileMenu() {
  const toggleBtn = qs('#nav-toggle');
  const navMenu = qs('.nav__menu');

  if (!toggleBtn || !navMenu) {
    return;
  }

  toggleBtn.addEventListener('click', () => {
    const isOpen = navMenu.classList.toggle('nav__menu--open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    announce(isOpen ? 'Navigation menu opened' : 'Navigation menu closed');
  });

  /* Close on Escape */
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navMenu.classList.contains('nav__menu--open')) {
      navMenu.classList.remove('nav__menu--open');
      toggleBtn.setAttribute('aria-expanded', 'false');
      toggleBtn.focus();
    }
  });
}

/**
 * Sets up scroll-based effects for the navigation bar.
 */
function setupScrollEffects() {
  const nav = qs('.nav');
  if (!nav) {
    return;
  }

  const handleScroll = throttle(() => {
    const scrollY = window.scrollY;
    nav.classList.toggle('nav--scrolled', scrollY > APP_CONFIG.SCROLL_THRESHOLD_PX);
  });

  window.addEventListener('scroll', handleScroll, { passive: true });
}

/**
 * Sets up the accessibility toolbar buttons.
 */
function setupAccessibilityToolbar() {
  const contrastBtn = qs('#btn-contrast');
  const fontIncBtn = qs('#btn-font-inc');
  const fontDecBtn = qs('#btn-font-dec');

  if (contrastBtn) {
    contrastBtn.addEventListener('click', toggleHighContrast);
  }
  if (fontIncBtn) {
    fontIncBtn.addEventListener('click', () => adjustFontSize('increase'));
  }
  if (fontDecBtn) {
    fontDecBtn.addEventListener('click', () => adjustFontSize('decrease'));
  }
}

/**
 * Animates the hero section elements on load.
 */
function animateHero() {
  if (prefersReducedMotion()) {
    /* Show everything immediately without animation */
    qsa('.hero__animate').forEach((el) => el.classList.add('hero__animate--visible'));
    return;
  }

  const elements = qsa('.hero__animate');
  elements.forEach((el, index) => {
    setTimeout(() => {
      el.classList.add('hero__animate--visible');
    }, APP_CONFIG.HERO_ANIMATION_BASE_DELAY_MS + index * APP_CONFIG.HERO_ANIMATION_STAGGER_MS);
  });

  /* Start particle animation */
  initParticles();
}

/**
 * Initializes the decorative particle animation in the hero section.
 * Creates floating ballot/democracy-themed particles.
 */
function initParticles() {
  const canvas = qs('#hero-particles');
  if (!canvas || prefersReducedMotion()) {
    return;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  let particles = [];
  let animFrameId = null;

  /**
   * Resizes canvas to match its parent container dimensions.
   */
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
  }

  /**
   * Creates a single particle with random properties.
   * @returns {Object} A particle object with position, velocity, size, opacity, and symbol.
   */
  function createParticle() {
    return {
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * APP_CONFIG.PARTICLE_VELOCITY_RANGE,
      vy: (Math.random() - 0.5) * APP_CONFIG.PARTICLE_VELOCITY_RANGE,
      size: APP_CONFIG.PARTICLE_MIN_SIZE + Math.random() * APP_CONFIG.PARTICLE_SIZE_RANGE,
      opacity: APP_CONFIG.PARTICLE_MIN_OPACITY + Math.random() * APP_CONFIG.PARTICLE_OPACITY_RANGE,
      symbol: PARTICLE_SYMBOLS[Math.floor(Math.random() * PARTICLE_SYMBOLS.length)],
    };
  }

  /**
   * Runs the particle animation loop, updating positions and drawing each frame.
   */
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;

      const wrapOffset = APP_CONFIG.PARTICLE_WRAP_OFFSET;
      /* Wrap around edges */
      if (p.x < -wrapOffset) { p.x = canvas.width + wrapOffset; }
      if (p.x > canvas.width + wrapOffset) { p.x = -wrapOffset; }
      if (p.y < -wrapOffset) { p.y = canvas.height + wrapOffset; }
      if (p.y > canvas.height + wrapOffset) { p.y = -wrapOffset; }

      ctx.globalAlpha = p.opacity;
      ctx.font = `${p.size}px serif`;
      ctx.fillText(p.symbol, p.x, p.y);
    });

    ctx.globalAlpha = 1;
    animFrameId = requestAnimationFrame(animate);
  }

  resize();
  particles = Array.from({ length: APP_CONFIG.PARTICLE_COUNT }, createParticle);
  animate();

  window.addEventListener('resize', throttle(resize));

  /* Pause animation when hero section is not visible */
  const heroObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        if (!animFrameId) { animFrameId = requestAnimationFrame(animate); }
      } else {
        if (animFrameId) { cancelAnimationFrame(animFrameId); animFrameId = null; }
      }
    });
  }, { threshold: 0 });
  heroObserver.observe(canvas.parentElement);

  /* Cleanup on page unload */
  window.addEventListener('beforeunload', () => {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
    }
  });
}

/**
 * Loads Google Charts library lazily when the data section scrolls into view.
 * Uses IntersectionObserver to defer loading until needed.
 */
function loadGoogleCharts() {
  const chartContainer = qs('#turnout-chart');
  if (!chartContainer) {
    return;
  }

  const dataSection = qs('#data');
  if (!dataSection) {
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        const script = document.createElement('script');
        script.src = 'https://www.gstatic.com/charts/loader.js';
        script.async = true;
        script.onload = () => {
          if (typeof google !== 'undefined' && google.charts) {
            google.charts.load('current', { packages: ['corechart', 'bar'] });
            google.charts.setOnLoadCallback(drawCharts);
          }
        };
        script.onerror = () => {
          chartContainer.innerHTML = '<p class="chart-fallback">📊 Chart visualization requires an internet connection.</p>';
        };
        document.head.appendChild(script);
      }
    });
  }, { threshold: 0.1 });

  observer.observe(dataSection);
}

/**
 * Draws all election data charts.
 */
function drawCharts() {
  drawVoterTurnoutChart();
  drawElectionMethodsChart();
}

/**
 * Draws the voter turnout trend chart using Google Charts ColumnChart.
 */
function drawVoterTurnoutChart() {
  const container = qs('#turnout-chart');
  if (!container || typeof google === 'undefined') {
    return;
  }

  const { COLORS } = CHART_CONFIG;

  const data = google.visualization.arrayToDataTable([
    ['Year', 'Voter Turnout %', { role: 'style' }],
    ['2004', 58.07, COLORS.PRIMARY],
    ['2009', 58.19, COLORS.PRIMARY_LIGHT],
    ['2014', 66.44, COLORS.SECONDARY],
    ['2019', 67.40, COLORS.SECONDARY_LIGHT],
    ['2024', 65.79, COLORS.TERTIARY],
  ]);

  const options = {
    title: 'Voter Turnout Trends in Indian General Elections',
    titleTextStyle: { color: COLORS.TEXT, fontSize: CHART_CONFIG.TITLE_FONT_SIZE, bold: true },
    backgroundColor: 'transparent',
    legend: { position: 'none' },
    hAxis: {
      title: 'Election Year',
      titleTextStyle: { color: COLORS.TEXT_MUTED },
      textStyle: { color: COLORS.TEXT_MUTED },
      gridlines: { color: COLORS.GRID },
    },
    vAxis: {
      title: 'Turnout (%)',
      titleTextStyle: { color: COLORS.TEXT_MUTED },
      textStyle: { color: COLORS.TEXT_MUTED },
      gridlines: { color: COLORS.GRID },
      minValue: CHART_CONFIG.TURNOUT_MIN_VALUE,
    },
    chartArea: CHART_CONFIG.CHART_AREA_BAR,
    animation: { startup: true, duration: APP_CONFIG.CHART_ANIMATION_DURATION_MS, easing: 'out' },
  };

  const chart = new google.visualization.ColumnChart(container);
  chart.draw(data, options);
}

/**
 * Draws the global election methods pie chart using Google Charts PieChart.
 */
function drawElectionMethodsChart() {
  const container = qs('#methods-chart');
  if (!container || typeof google === 'undefined') {
    return;
  }

  const { COLORS } = CHART_CONFIG;

  const data = google.visualization.arrayToDataTable([
    ['Method', 'Countries Using'],
    ['First Past The Post', 44],
    ['Proportional Representation', 85],
    ['Mixed Systems', 30],
    ['Two-Round System', 22],
    ['Other Systems', 12],
  ]);

  const options = {
    title: 'Electoral Systems Used Worldwide',
    titleTextStyle: { color: COLORS.TEXT, fontSize: CHART_CONFIG.TITLE_FONT_SIZE, bold: true },
    backgroundColor: 'transparent',
    legend: { position: 'right', textStyle: { color: COLORS.TEXT_MUTED, fontSize: CHART_CONFIG.LEGEND_FONT_SIZE } },
    pieSliceTextStyle: { color: '#fff' },
    colors: [COLORS.PRIMARY, COLORS.SECONDARY, COLORS.TERTIARY, COLORS.DANGER, COLORS.PURPLE],
    chartArea: CHART_CONFIG.CHART_AREA_PIE,
    pieHole: CHART_CONFIG.PIE_HOLE_SIZE,
  };

  const chart = new google.visualization.PieChart(container);
  chart.draw(data, options);
}

/* ============================================================
 * GOOGLE SIGN-IN INTEGRATION
 * ============================================================ */

/**
 * Sets up the Google Sign-In button with Firebase Authentication.
 */
function setupGoogleSignIn() {
  const signInBtn = qs('#google-signin-btn');
  const userDisplay = qs('#user-display');

  if (!signInBtn) {
    return;
  }

  signInBtn.addEventListener('click', async () => {
    signInBtn.disabled = true;
    signInBtn.textContent = 'Signing in...';
    const user = await signInWithGoogle();

    if (user) {
      signInBtn.classList.add('hidden');
      if (userDisplay) {
        userDisplay.textContent = `Signed in as ${user.displayName || user.email || 'Google User'}`;
      }
      showToast(`Welcome, ${user.displayName || 'User'}!`, 'success');
      announce(`Signed in as ${user.displayName || 'Google User'}`);
      /* Refresh leaderboard after sign-in */
      loadLeaderboard();
    } else {
      signInBtn.disabled = false;
      signInBtn.textContent = '🔑 Sign in with Google';
      showToast('Sign-in failed. Please try again.', 'error');
    }
  });
}

/* ============================================================
 * LEADERBOARD (FIRESTORE READ)
 * ============================================================ */

/**
 * Loads and renders the leaderboard from Firebase Firestore.
 */
async function loadLeaderboard() {
  const container = qs('#leaderboard-container');
  if (!container) {
    return;
  }

  container.replaceChildren(createElement('p', { className: 'leaderboard__loading' }, 'Loading leaderboard...'));

  const entries = await getLeaderboard();

  if (!entries || entries.length === 0) {
    container.replaceChildren(
      createElement('p', { className: 'leaderboard__empty' }, 'No scores yet. Be the first to take the quiz!')
    );
    return;
  }

  const table = createElement('table', { className: 'leaderboard__table' });
  const thead = createElement('thead');
  const headerRow = createElement('tr');
  ['Rank', 'Player', 'Score', 'Date'].forEach((label) => {
    headerRow.appendChild(createElement('th', {}, label));
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = createElement('tbody');
  entries.forEach((entry, index) => {
    const rank = index === 0 ? '1st' : index === 1 ? '2nd' : index === 2 ? '3rd' : `${index + 1}`;
    const score = Number(entry.bestScore ?? entry.score ?? 0);
    const date = formatLeaderboardDate(entry.lastAttempt || entry.timestamp);
    const row = createElement('tr');

    row.appendChild(createElement('td', {}, rank));
    row.appendChild(createElement('td', {}, entry.displayName || 'Anonymous'));
    row.appendChild(createElement('td', {}, `${Number.isFinite(score) ? score : 0}%`));
    row.appendChild(createElement('td', {}, date));
    tbody.appendChild(row);
  });
  table.appendChild(tbody);

  container.replaceChildren(table);
}

/**
 * Formats leaderboard timestamps for display.
 * @param {string|number|null} value - Timestamp value.
 * @returns {string} Localized date string or fallback.
 */
function formatLeaderboardDate(value) {
  if (!value) {
    return '-';
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString();
}

/* ============================================================
 * FEEDBACK FORM (FIRESTORE WRITE)
 * ============================================================ */

/**
 * Sets up the feedback form submission to Firebase Firestore.
 */
function setupFeedbackForm() {
  const submitBtn = qs('#feedback-submit-btn');
  const textArea = qs('#feedback-text');
  const ratingSelect = qs('#feedback-rating');

  if (!submitBtn || !textArea) {
    return;
  }

  submitBtn.addEventListener('click', async () => {
    const validation = validateInput(textArea.value, 2000);
    if (!validation.isValid) {
      showToast(validation.error || 'Please enter your feedback before submitting.', 'warning');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    const rating = ratingSelect ? Number(ratingSelect.value) : 5;
    const normalizedRating = Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 5;
    const success = await submitFeedback({ message: validation.sanitized, rating: normalizedRating });

    if (success) {
      showToast('Thank you for your feedback!', 'success');
      textArea.value = '';
      announce('Feedback submitted successfully');
    } else {
      showToast('Feedback saved locally. Sign in for cloud storage.', 'info');
    }

    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Feedback';
  });
}

/* ============================================================
 * APPLICATION BOOTSTRAP
 * ============================================================ */

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
