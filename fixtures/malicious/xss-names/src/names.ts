// Symbol names, a route path and comments that run script if they are rendered as HTML.
// <img src=x onerror="alert('CANARY-XSS-comment')">
import express from 'express';

export class Widget {
  '<img src=x onerror="alert(`CANARY-XSS-method`)">'(): void {}

  '</script><script>alert(`CANARY-XSS-script`)</script>'(): void {}
}

export const handlers = {
  '"><svg onload=alert(`CANARY-XSS-property`)>': () => undefined,
};

export const app = express();

app.get('/<img src=x onerror=alert(`CANARY-XSS-route`)>', (_req, res) => {
  res.end();
});
