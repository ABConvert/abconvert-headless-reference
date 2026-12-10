// A preview link passes through here once: it turns on Next.js Draft Mode for
// that browser, so the cached pages render per request with the test in
// Preview. Every other visitor keeps the cached copy.
import { previewRoute } from '@abconvert/headless/next';

export const GET = previewRoute();
