// The ABConvert client for a page cached for everyone: it reads no request,
// so the page stays static, and it knows every test group's price.
import 'server-only';
import { createPageABConvert } from '@abconvert/headless/next';
import { abconvertOptions } from './abconvert';

export const pageABConvert = () => createPageABConvert(abconvertOptions);
