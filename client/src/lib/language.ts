import en from './languages/en.ts';
import zhHant from './languages/zh-Hant.ts';

export const dictionaries = { en, 'zh-Hant': zhHant } satisfies Record<string, Record<keyof typeof en, string>>;
export type Language = keyof typeof dictionaries;
export type Message = keyof typeof en;
export type PrintLanguage = Language | 'bilingual';
export type Values = Record<string, string | number>;
export type Translate = (key: Message, values?: Values) => string;
export const languageKey = 'seamay_app_language_v1';

export const translate = (language: Language): Translate => (key, values = {}) =>
  dictionaries[language][key].replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token);

export function isPrintLanguage(value: unknown): value is PrintLanguage {
  return value === 'en' || value === 'zh-Hant' || value === 'bilingual';
}

export function printLanguageFor(invoice?: { printLanguage?: PrintLanguage }): PrintLanguage {
  return invoice?.printLanguage ?? 'en';
}

export class InvoiceMessage extends Error {
  constructor(public readonly key: Message, public readonly values?: Values) {
    super(translate('en')(key, values));
  }
}

const number = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatMoney = (amount: number) => 'RM ' + number.format(amount);
export const formatPrintedDate = (isoDate: string) => isoDate.split('-').reverse().join('/');

export function formatQuantity(value: string) {
  const match = /^([0-9]+)(\.[0-9]*)?$/.exec(value);
  if (!match) return value;
  const [, whole, fraction = ''] = match;
  const head = whole.length % 3 || 3;
  const groups = whole.slice(head).match(/[0-9]{3}/g) ?? [];
  return [whole.slice(0, head), ...groups].join(',') + fraction;
}
