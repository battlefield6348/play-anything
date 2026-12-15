// Deliberate violation: network requests outside packages/ai.
export const a = fetch('https://example.com');
export const b = new WebSocket('wss://example.com');
export const c = new EventSource('https://example.com');
export const d = new XMLHttpRequest();
export const e = globalThis.fetch('https://example.com');
export const f = navigator.sendBeacon('https://example.com');
export const g = window.fetch('https://example.com');
export const h = new self.WebSocket('wss://example.com');
