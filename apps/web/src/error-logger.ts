window.addEventListener('error', (e) => {
  fetch('http://localhost:8787/api/health?error=' + encodeURIComponent(e.message || e.error?.message || 'unknown error'));
});
