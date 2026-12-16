// Email recipients need an HTTPS site even when the sender uses the desktop app.
export const publicAppUrl = () =>
  import.meta.env.MODE === 'desktop'
    ? (import.meta.env.VITE_PUBLIC_APP_URL || '').replace(/\/*$/, '/')
    : window.location.origin + import.meta.env.BASE_URL;
