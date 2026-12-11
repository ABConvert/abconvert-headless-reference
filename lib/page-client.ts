// The ABConvert client for a page cached for everyone in a country: it reads
// no request, so the page stays static, and it knows every test group's price
// for that country. The browser client takes the country from it too, for the
// cart and checkout links.
import 'server-only';
import { createPageABConvert } from '@abconvert/headless/next';
import { abconvertOptions, type Country } from './abconvert';
import { readConfigVersion } from './config-version';

export const pageABConvert = async (country: Country) => {
  const configVersion = await readConfigVersion('page');
  return createPageABConvert({ ...abconvertOptions, country, ...(configVersion ? { configVersion } : {}) });
};
