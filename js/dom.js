const TOAST_MS = 3500;

let toastTimer;

export function elementFrom(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

export function markOnlyPressed(buttons, pressedButton) {
  buttons.forEach((button) => button.setAttribute('aria-pressed', String(button === pressedButton)));
}

export function goHome() {
  location.replace('#/');
}

export function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), TOAST_MS);
}

export function downloadFile(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(link.href);
}
