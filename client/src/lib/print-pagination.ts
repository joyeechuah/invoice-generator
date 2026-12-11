
import { translate, type PrintLanguage } from './language';

function canPrintMarginBox() {
  if (typeof CSSStyleSheet === 'undefined') return false;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('@page { @bottom-right { content: "test" } }');
    return (sheet.cssRules[0] as CSSPageRule | undefined)?.cssRules.length === 1;
  } catch {
    return false;
  }
}

export const printsMarginBox = canPrintMarginBox();

// CSS escapes keep invoice numbers as text, even if they contain quotes or markup.
function cssString(text: string) {
  return '"' + Array.from(text, (character) => '\\' + character.codePointAt(0)!.toString(16) + ' ').join('') + '"';
}

export function printPagination(invoiceNumber: string, language: PrintLanguage) {
  const pattern = language === 'bilingual'
    ? translate('en')('paperPage') + ' / ' + translate('zh-Hant')('paperPage')
    : translate(language)('paperPage');
  const pageText = pattern.split(/(\{page\}|\{pages\})/).map((part) => {
    if (part === '{page}') return 'counter(page)';
    if (part === '{pages}') return 'counter(pages)';
    return cssString(part);
  }).join(' ');
  return `@page { @bottom-right { content: ${cssString(invoiceNumber + ' · ')} ${pageText}; } } @page :first { @bottom-right { content: none; } }`;
}
