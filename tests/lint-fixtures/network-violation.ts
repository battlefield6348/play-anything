// Deliberate violation: network request outside packages/ai.
export const r = fetch('https://example.com');
export const s = new WebSocket('wss://example.com');
