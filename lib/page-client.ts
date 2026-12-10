// The ABConvert client for a page cached for everyone: it reads no request,
// so the page stays static, and it knows every test group's price.
import 'server-only';
import { createPageABConvert } from '@abconvert/headless/next';
import { abconvertOptions } from './abconvert';
import { readConfigVersion } from './config-version';

export const pageABConvert = async () => {
  const configVersion = await readConfigVersion('page');
  return createPageABConvert({ ...abconvertOptions, ...(configVersion ? { configVersion } : {}) });
};
