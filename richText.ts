import type {
  EditorFontKey,
  EditorFontSize,
  HeadingStyleKey,
  ImageAlignKey,
  ImageWidthPercent,
  IndentLevel,
  InlineFontSizePx,
  LineHeightKey,
  ParagraphSpaceKey,
  TextAlignKey,
} from '../types';

export interface EditorFontOption {
  key: EditorFontKey;
  label: string;
  shortLabel: string;
  cssFamily: string;
  docxFont: string;
  pdfFont: 'helvetica' | 'times' | 'courier';
}

export const EDITOR_FONT_OPTIONS: EditorFontOption[] = [
  {
    key: 'sans',
    label: 'Sans-serif (Plus Jakarta / Inter)',
    shortLabel: 'Sans-serif',
    cssFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    docxFont: 'Calibri',
    pdfFont: 'helvetica',
  },
  {
    key: 'serif',
    label: 'Serif (Merriweather / Lora)',
    shortLabel: 'Serif',
    cssFamily: "'Merriweather', 'Lora', Georgia, serif",
    docxFont: 'Georgia',
    pdfFont: 'times',
  },
  {
    key: 'mono',
    label: 'Monospace (JetBrains Mono)',
    shortLabel: 'Monospace',
    cssFamily: "'JetBrains Mono', ui-monospace, monospace",
    docxFont: 'Courier New',
    pdfFont: 'courier',
  },
];

export interface EditorFontSizeOption {
  size: EditorFontSize;
  label: string;
  shortLabel: string;
}

export const EDITOR_FONT_SIZE_OPTIONS: EditorFontSizeOption[] = [
  { size: 14, label: 'Kecil (14px)', shortLabel: '14px' },
  { size: 16, label: 'Normal (16px)', shortLabel: '16px' },
  { size: 18, label: 'Sedang (18px)', shortLabel: '18px' },
  { size: 22, label: 'Besar (22px)', shortLabel: '22px' },
  { size: 26, label: 'Judul (26px)', shortLabel: '26px' },
];

export const ALLOWED_EDITOR_SIZES: readonly EditorFontSize[] = [14, 16, 18, 22, 26];
export const ALLOWED_INLINE_FONT_SIZES: readonly InlineFontSizePx[] = [
  10, 11, 12, 14, 16, 18, 20, 22, 26, 30,
];
export const ALLOWED_IMAGE_WIDTHS: readonly ImageWidthPercent[] = [25, 50, 75, 100];
export const ALLOWED_LINE_HEIGHTS: readonly LineHeightKey[] = ['1', '1.15', '1.5', '2'];

export const HEADING_STYLE_OPTIONS: Array<{
  key: HeadingStyleKey;
  label: string;
  shortLabel: string;
}> = [
  { key: 'normal', label: 'Teks normal', shortLabel: 'Teks normal' },
  { key: 'title', label: 'Judul', shortLabel: 'Judul' },
  { key: 'subtitle', label: 'Subjudul', shortLabel: 'Subjudul' },
  { key: 'h1', label: 'Heading 1', shortLabel: 'Heading 1' },
  { key: 'h2', label: 'Heading 2', shortLabel: 'Heading 2' },
  { key: 'h3', label: 'Heading 3', shortLabel: 'Heading 3' },
];

export const LINE_HEIGHT_OPTIONS: Array<{ key: LineHeightKey; label: string }> = [
  { key: '1', label: '1.0 (Rapat)' },
  { key: '1.15', label: '1.15' },
  { key: '1.5', label: '1.5 (Nyaman)' },
  { key: '2', label: '2.0 (Ganda)' },
];

export const PARAGRAPH_SPACE_OPTIONS: Array<{
  key: ParagraphSpaceKey;
  label: string;
}> = [
  { key: 'compact', label: 'Rapat' },
  { key: 'normal', label: 'Normal' },
  { key: 'relaxed', label: 'Lega' },
];

export const TEXT_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Bawaan kertas', value: '' },
  { label: 'Arang Hangat', value: '#2C2A25' },
  { label: 'Coklat Redup', value: '#665E52' },
  { label: 'Terakota', value: '#C86D3B' },
  { label: 'Hijau Sage', value: '#5C7356' },
  { label: 'Sage Lembut', value: '#7FA17E' },
  { label: 'Ochre Emas', value: '#9A6520' },
  { label: 'Merah Bata', value: '#B0413E' },
  { label: 'Indigo Malam', value: '#4338CA' },
  { label: 'Krem Gading', value: '#EFE9DC' },
];

export const HIGHLIGHT_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Tanpa sorotan', value: '' },
  { label: 'Kuning Hangat', value: '#FDE68A' },
  { label: 'Persik Lembut', value: '#FED7AA' },
  { label: 'Biru Langit', value: '#BAE6FD' },
  { label: 'Hijau Mint', value: '#BBF7D0' },
  { label: 'Mawar Pucat', value: '#FBCFE8' },
  { label: 'Lavender Lembut', value: '#DDD6FE' },
  { label: 'Abu Kabut', value: '#E2E8F0' },
];

export const MAX_WRITING_HTML_CHARS = 185000;
export const MAX_IMAGE_DATA_URL_CHARS = 120000;

export function normalizeEditorFont(value: unknown, fallback: EditorFontKey = 'sans'): EditorFontKey {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (clean === 'sans' || clean === 'serif' || clean === 'mono') {
    return clean;
  }
  if (
    clean.includes('merriweather') ||
    clean.includes('lora') ||
    clean.includes('fraunces') ||
    clean.includes('georgia') ||
    clean.includes('times') ||
    clean.includes('serif')
  ) {
    if (!clean.includes('sans')) return 'serif';
  }
  if (
    clean.includes('jetbrains') ||
    clean.includes('courier') ||
    clean.includes('monospace') ||
    clean.includes('mono')
  ) {
    return 'mono';
  }
  if (clean.includes('inter') || clean.includes('jakarta') || clean.includes('sans')) {
    return 'sans';
  }
  return fallback;
}

export function normalizeEditorFontSize(
  value: unknown,
  fallback: EditorFontSize = 16
): EditorFontSize {
  let num: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    num = Math.round(value);
  } else if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2})(?:px)?$/i);
    if (match) {
      num = parseInt(match[1], 10);
    }
  }
  if (num !== null && (ALLOWED_EDITOR_SIZES as readonly number[]).includes(num)) {
    return num as EditorFontSize;
  }
  return fallback;
}

export function normalizeInlineFontSize(
  value: unknown,
  fallback?: InlineFontSizePx
): InlineFontSizePx | undefined {
  let num: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    num = Math.round(value);
  } else if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2})(?:\.\d+)?(?:px)?$/i);
    if (match) {
      num = parseInt(match[1], 10);
    }
  }
  if (num !== null && (ALLOWED_INLINE_FONT_SIZES as readonly number[]).includes(num)) {
    return num as InlineFontSizePx;
  }
  return fallback;
}

export function getEditorFontOption(key: EditorFontKey): EditorFontOption {
  return EDITOR_FONT_OPTIONS.find((item) => item.key === key) || EDITOR_FONT_OPTIONS[0];
}

export function getCssFontFamily(key: EditorFontKey): string {
  return getEditorFontOption(key).cssFamily;
}

export function normalizeTextAlign(value: unknown): TextAlignKey {
  if (typeof value !== 'string') return 'left';
  const clean = value.trim().toLowerCase();
  if (clean === 'center' || clean === 'right' || clean === 'justify') {
    return clean;
  }
  return 'left';
}

export function normalizeLineHeight(value: unknown): LineHeightKey | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const clean = String(value).trim();
  if ((ALLOWED_LINE_HEIGHTS as readonly string[]).includes(clean)) {
    return clean as LineHeightKey;
  }
  return undefined;
}

export function normalizeParagraphSpace(value: unknown): ParagraphSpaceKey | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim().toLowerCase();
  if (clean === 'compact' || clean === '0.35em') return 'compact';
  if (clean === 'relaxed' || clean === '1.55em' || clean === '1.45em') return 'relaxed';
  return undefined;
}

export function normalizeIndentLevel(value: unknown): IndentLevel {
  let num = 0;
  if (typeof value === 'number' && Number.isFinite(value)) {
    num = Math.round(value);
  } else if (typeof value === 'string') {
    const clean = value.trim();
    if (/^\d$/.test(clean)) {
      num = parseInt(clean, 10);
    } else {
      const pxMatch = clean.match(/^(\d{1,3})px$/i);
      if (pxMatch) {
        num = Math.round(parseInt(pxMatch[1], 10) / 28);
      }
    }
  }
  return Math.max(0, Math.min(5, num)) as IndentLevel;
}

export function sanitizeCssColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!clean || clean === 'transparent' || clean === 'inherit' || clean === 'initial') {
    return null;
  }
  const hex6 = clean.match(/^#([0-9a-f]{6})$/i);
  if (hex6) {
    return `#${hex6[1].toUpperCase()}`;
  }
  const hex3 = clean.match(/^#([0-9a-f]{3})$/i);
  if (hex3) {
    const [r, g, b] = hex3[1].toUpperCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const rgbMatch = clean.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10)));
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10)));
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10)));
    const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  return null;
}

export function sanitizeLinkHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return null;
    }
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    } else {
      return null;
    }
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeImageAlign(
  value: unknown,
  fallback: ImageAlignKey = 'center'
): ImageAlignKey {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (clean === 'left' || clean === 'center' || clean === 'right') {
    return clean;
  }
  return fallback;
}

export function normalizeImageWidth(
  value: unknown,
  fallback: ImageWidthPercent = 100
): ImageWidthPercent {
  let num: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    num = Math.round(value);
  } else if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,3})%?$/);
    if (match) {
      num = parseInt(match[1], 10);
    }
  }
  if (num === null) return fallback;
  if ((ALLOWED_IMAGE_WIDTHS as readonly number[]).includes(num)) {
    return num as ImageWidthPercent;
  }
  let closest: ImageWidthPercent = fallback;
  let minDiff = Infinity;
  for (const allowed of ALLOWED_IMAGE_WIDTHS) {
    const diff = Math.abs(allowed - num);
    if (diff < minDiff) {
      minDiff = diff;
      closest = allowed;
    }
  }
  return closest;
}

/**
 * Validates and normalizes image src URLs or compressed raster data URIs.
 * Blocks javascript:, vbscript:, SVG data URIs, and arbitrary schemes.
 */
export function sanitizeImageSrc(rawSrc: unknown): string | null {
  if (typeof rawSrc !== 'string') return null;
  const trimmed = rawSrc.trim();
  if (!trimmed) return null;

  if (/^data:/i.test(trimmed)) {
    if (trimmed.length > MAX_IMAGE_DATA_URL_CHARS) return null;
    const match = trimmed.match(
      /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i
    );
    if (!match) return null;
    const subtype = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase();
    return `data:image/${subtype};base64,${match[2]}`;
  }

  if (trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function looksLikeRichHtml(raw: string): boolean {
  if (!raw) return false;
  return /<\/?(p|div|br|strong|b|em|i|u|s|del|strike|span|img|figure|h[1-6]|ul|ol|li|blockquote|a|mark)\b[^>]*>/i.test(
    raw
  );
}

export function plainTextToRichHtml(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.trim()) return '';
  const lines = normalized.split('\n');
  return lines
    .map((line) => (line.length > 0 ? `<p>${escapeHtml(line)}</p>` : '<p></p>'))
    .join('');
}

const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'option',
  'link',
  'meta',
  'base',
  'head',
]);

function parseInlineStyleMap(styleText: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!styleText) return map;
  styleText.split(';').forEach((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (prop && val) {
      map.set(prop, val);
    }
  });
  return map;
}

function serializeSanitizedImageTag(
  el: Element,
  fallbackAlign: ImageAlignKey = 'center'
): string | null {
  const safeSrc = sanitizeImageSrc(el.getAttribute('src'));
  if (!safeSrc) return null;

  const rawAlt = (el.getAttribute('alt') || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 200);

  const styles = parseInlineStyleMap(el.getAttribute('style'));
  const align = normalizeImageAlign(
    el.getAttribute('data-align') || styles.get('text-align') || fallbackAlign,
    fallbackAlign
  );
  const widthPercent = normalizeImageWidth(
    el.getAttribute('data-width') || el.getAttribute('width') || styles.get('width'),
    100
  );

  return `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(rawAlt)}" data-align="${align}" data-width="${widthPercent}">`;
}

function serializeSanitizedInlineNode(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push(escapeHtml(node.textContent || ''));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_TAGS.has(tag) || tag === 'img') return;

  if (tag === 'br') {
    out.push('<br>');
    return;
  }

  const innerParts: string[] = [];
  el.childNodes.forEach((child) => serializeSanitizedInlineNode(child, innerParts));
  const inner = innerParts.join('');

  if (tag === 'strong' || tag === 'b') {
    if (inner) out.push(`<strong>${inner}</strong>`);
    return;
  }
  if (tag === 'em' || tag === 'i') {
    if (inner) out.push(`<em>${inner}</em>`);
    return;
  }
  if (tag === 'u') {
    if (inner) out.push(`<u>${inner}</u>`);
    return;
  }
  if (tag === 's' || tag === 'del' || tag === 'strike') {
    if (inner) out.push(`<s>${inner}</s>`);
    return;
  }
  if (tag === 'a') {
    const safeHref = sanitizeLinkHref(el.getAttribute('href'));
    if (safeHref && inner) {
      out.push(
        `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
      );
    } else if (inner) {
      out.push(inner);
    }
    return;
  }
  if (tag === 'mark') {
    const styles = parseInlineStyleMap(el.getAttribute('style'));
    const safeBg = sanitizeCssColor(
      el.getAttribute('data-color') || styles.get('background-color') || '#FDE68A'
    );
    if (safeBg && inner) {
      out.push(`<span style="background-color: ${escapeHtml(safeBg)}">${inner}</span>`);
    } else if (inner) {
      out.push(inner);
    }
    return;
  }
  if (tag === 'span') {
    const styles = parseInlineStyleMap(el.getAttribute('style'));
    const allowedStyles: string[] = [];
    const rawFont = styles.get('font-family');
    if (rawFont) {
      const fontKey = normalizeEditorFont(rawFont);
      allowedStyles.push(`font-family: ${getCssFontFamily(fontKey)}`);
    }
    const rawSize = styles.get('font-size');
    if (rawSize) {
      const parsed = normalizeInlineFontSize(rawSize);
      if (parsed !== undefined) {
        allowedStyles.push(`font-size: ${parsed}px`);
      }
    }
    const rawColor = styles.get('color');
    if (rawColor) {
      const safeColor = sanitizeCssColor(rawColor);
      if (safeColor) {
        allowedStyles.push(`color: ${safeColor}`);
      }
    }
    const rawBg = styles.get('background-color');
    if (rawBg) {
      const safeBg = sanitizeCssColor(rawBg);
      if (safeBg) {
        allowedStyles.push(`background-color: ${safeBg}`);
      }
    }
    if (allowedStyles.length > 0 && inner) {
      out.push(`<span style="${escapeHtml(allowedStyles.join('; '))}">${inner}</span>`);
    } else if (inner) {
      out.push(inner);
    }
    return;
  }

  if (inner) out.push(inner);
}

function buildBlockAttributesString(el: Element, allowRole: boolean): {
  tagName: 'p' | 'h1' | 'h2' | 'h3';
  attrs: string;
  imgFallbackAlign: ImageAlignKey;
} {
  const rawTag = el.tagName.toLowerCase();
  const styles = parseInlineStyleMap(el.getAttribute('style'));
  const alignAttr = el.getAttribute('align');
  const align = normalizeTextAlign(styles.get('text-align') || alignAttr || 'left');
  const lineHeight = normalizeLineHeight(
    el.getAttribute('data-line-height') || styles.get('line-height')
  );
  const paragraphSpace = normalizeParagraphSpace(
    el.getAttribute('data-space') || styles.get('margin-bottom')
  );
  const indent = normalizeIndentLevel(
    el.getAttribute('data-indent') || styles.get('margin-left')
  );
  const imgFallbackAlign: ImageAlignKey =
    align === 'left' || align === 'right' || align === 'center' ? align : 'center';

  let tagName: 'p' | 'h1' | 'h2' | 'h3' = 'p';
  if (rawTag === 'h1') tagName = 'h1';
  else if (rawTag === 'h2') tagName = 'h2';
  else if (rawTag === 'h3' || rawTag === 'h4' || rawTag === 'h5' || rawTag === 'h6') tagName = 'h3';

  const rawRole = allowRole ? (el.getAttribute('data-role') || '').trim().toLowerCase() : '';
  const safeRole =
    tagName === 'h1' && rawRole === 'title'
      ? 'title'
      : tagName === 'p' && rawRole === 'subtitle'
        ? 'subtitle'
        : '';

  const attrParts: string[] = [];
  if (safeRole) attrParts.push(`data-role="${safeRole}"`);
  if (lineHeight) attrParts.push(`data-line-height="${lineHeight}"`);
  if (paragraphSpace) attrParts.push(`data-space="${paragraphSpace}"`);
  if (indent > 0) attrParts.push(`data-indent="${indent}"`);

  const styleParts: string[] = [];
  if (align !== 'left') styleParts.push(`text-align: ${align}`);
  if (lineHeight) styleParts.push(`line-height: ${lineHeight}`);
  if (paragraphSpace === 'compact') styleParts.push('margin-bottom: 0.35em');
  else if (paragraphSpace === 'relaxed') styleParts.push('margin-bottom: 1.55em');
  if (indent > 0) styleParts.push(`margin-left: ${indent * 28}px`);
  if (styleParts.length > 0) {
    attrParts.push(`style="${escapeHtml(styleParts.join('; '))}"`);
  }

  return {
    tagName,
    attrs: attrParts.length > 0 ? ` ${attrParts.join(' ')}` : '',
    imgFallbackAlign,
  };
}

function sanitizeSectionTextAttr(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function serializeSanitizedTemplateSection(el: Element, out: string[]): void {
  const rawNumber = sanitizeSectionTextAttr(el.getAttribute('data-section-number'), 12).replace(
    /[^0-9a-zA-Z.-]/g,
    ''
  );
  const sectionLabel =
    sanitizeSectionTextAttr(el.getAttribute('data-section-label'), 120) || 'Bagian';
  const sectionHint = sanitizeSectionTextAttr(el.getAttribute('data-section-hint'), 300);

  const innerBlocks: string[] = [];
  let inlineBuffer: string[] = [];

  const flushInlineBuffer = () => {
    const joined = inlineBuffer.join('').trim();
    inlineBuffer = [];
    if (joined) {
      innerBlocks.push(`<p>${joined}</p>`);
    }
  };

  el.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = child.textContent || '';
      if (txt.trim()) {
        inlineBuffer.push(escapeHtml(txt));
      }
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;

    const childEl = child as Element;
    const childTag = childEl.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(childTag)) return;

    if (childTag === 'img') {
      flushInlineBuffer();
      const imgHtml = serializeSanitizedImageTag(childEl, 'center');
      if (imgHtml) innerBlocks.push(imgHtml);
      return;
    }

    if (
      childTag === 'p' ||
      childTag === 'div' ||
      childTag === 'figure' ||
      childTag === 'blockquote' ||
      childTag === 'h1' ||
      childTag === 'h2' ||
      childTag === 'h3' ||
      childTag === 'h4' ||
      childTag === 'h5' ||
      childTag === 'h6' ||
      childTag === 'li' ||
      childTag === 'ul' ||
      childTag === 'ol'
    ) {
      flushInlineBuffer();
      if (childTag === 'div' && childEl.hasAttribute('data-template-section')) {
        childEl.childNodes.forEach((nested) => {
          if (nested.nodeType === Node.ELEMENT_NODE) {
            serializeSanitizedBlock(nested as Element, innerBlocks);
          } else {
            serializeSanitizedInlineNode(nested, inlineBuffer);
          }
        });
        flushInlineBuffer();
      } else {
        serializeSanitizedBlock(childEl, innerBlocks);
      }
      return;
    }

    serializeSanitizedInlineNode(childEl, inlineBuffer);
  });

  flushInlineBuffer();

  if (innerBlocks.length === 0) {
    innerBlocks.push('<p></p>');
  }

  const attrs: string[] = ['data-template-section="1"'];
  if (rawNumber) attrs.push(`data-section-number="${escapeHtml(rawNumber)}"`);
  attrs.push(`data-section-label="${escapeHtml(sectionLabel)}"`);
  if (sectionHint) attrs.push(`data-section-hint="${escapeHtml(sectionHint)}"`);

  out.push(`<div ${attrs.join(' ')}>${innerBlocks.join('')}</div>`);
}

function serializeSanitizedBlock(el: Element, out: string[]): void {
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_TAGS.has(tag)) return;

  if (tag === 'div' && el.hasAttribute('data-template-section')) {
    serializeSanitizedTemplateSection(el, out);
    return;
  }

  if (tag === 'img') {
    const imgHtml = serializeSanitizedImageTag(el, 'center');
    if (imgHtml) out.push(imgHtml);
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    const isTaskList = tag === 'ul' && el.getAttribute('data-type') === 'taskList';
    const itemStrings: string[] = [];

    el.childNodes.forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const childEl = child as Element;
      const childTag = childEl.tagName.toLowerCase();
      if (childTag !== 'li') return;

      const isTaskItem = isTaskList || childEl.getAttribute('data-type') === 'taskItem';
      const checkedAttr = childEl.getAttribute('data-checked');
      const isChecked = checkedAttr === 'true' || checkedAttr === '';

      const itemBlocks: string[] = [];
      let inlineBuffer: string[] = [];

      const flushItemInline = () => {
        const joined = inlineBuffer.join('').replace(/^(<br>)+|(<br>)+$/g, '');
        inlineBuffer = [];
        if (joined) {
          itemBlocks.push(`<p>${joined}</p>`);
        }
      };

      const walkLiChildren = (parent: Element) => {
        parent.childNodes.forEach((liChild) => {
          if (liChild.nodeType === Node.TEXT_NODE) {
            const txt = liChild.textContent || '';
            if (txt) inlineBuffer.push(escapeHtml(txt));
            return;
          }
          if (liChild.nodeType !== Node.ELEMENT_NODE) return;
          const liChildEl = liChild as Element;
          const liChildTag = liChildEl.tagName.toLowerCase();
          if (BLOCKED_TAGS.has(liChildTag)) return;

          // Skip TipTap's wrapper label containing input checkbox
          if (isTaskItem && liChildTag === 'label') return;

          if (liChildTag === 'div') {
            walkLiChildren(liChildEl);
            return;
          }
          if (liChildTag === 'ul' || liChildTag === 'ol') {
            flushItemInline();
            serializeSanitizedBlock(liChildEl, itemBlocks);
            return;
          }
          if (liChildTag === 'p' || liChildTag === 'h1' || liChildTag === 'h2' || liChildTag === 'h3') {
            flushItemInline();
            serializeSanitizedBlock(liChildEl, itemBlocks);
            return;
          }
          if (liChildTag === 'img') {
            flushItemInline();
            const imgHtml = serializeSanitizedImageTag(liChildEl, 'center');
            if (imgHtml) out.push(imgHtml);
            return;
          }
          serializeSanitizedInlineNode(liChildEl, inlineBuffer);
        });
      };

      walkLiChildren(childEl);
      flushItemInline();

      if (itemBlocks.length === 0) {
        itemBlocks.push('<p></p>');
      }

      if (isTaskItem) {
        itemStrings.push(
          `<li data-type="taskItem" data-checked="${isChecked ? 'true' : 'false'}"><div>${itemBlocks.join('')}</div></li>`
        );
      } else {
        itemStrings.push(`<li>${itemBlocks.join('')}</li>`);
      }
    });

    if (itemStrings.length > 0) {
      if (isTaskList) {
        out.push(`<ul data-type="taskList">${itemStrings.join('')}</ul>`);
      } else {
        out.push(`<${tag}>${itemStrings.join('')}</${tag}>`);
      }
    }
    return;
  }

  const { tagName, attrs, imgFallbackAlign } = buildBlockAttributesString(
    el,
    tag === 'p' || tag === 'h1'
  );

  const innerParts: string[] = [];
  let emittedImageInBlock = false;

  const flushParagraph = (keepIfEmpty: boolean) => {
    const inner = innerParts.join('').replace(/^(<br>)+|(<br>)+$/g, '');
    innerParts.length = 0;
    if (inner || keepIfEmpty) {
      out.push(`<${tagName}${attrs}>${inner}</${tagName}>`);
    }
  };

  const walkBlockChildren = (parent: Node) => {
    parent.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const childEl = child as Element;
        const childTag = childEl.tagName.toLowerCase();
        if (BLOCKED_TAGS.has(childTag)) return;
        if (childTag === 'img') {
          flushParagraph(false);
          const imgHtml = serializeSanitizedImageTag(childEl, imgFallbackAlign);
          if (imgHtml) {
            out.push(imgHtml);
            emittedImageInBlock = true;
          }
          return;
        }
        if (childTag === 'figure' || childTag === 'div' || childTag === 'p') {
          walkBlockChildren(childEl);
          return;
        }
      }
      serializeSanitizedInlineNode(child, innerParts);
    });
  };

  walkBlockChildren(el);
  flushParagraph(!emittedImageInBlock && tag !== 'figure');
}

/**
 * Sanitizes rich editor HTML strictly to an allowlist of safe formatting tags, safe links, safe images, and safe inline styles.
 * Legacy plain-text inputs are preserved cleanly as paragraph HTML when non-empty.
 */
export function sanitizeRichHtml(raw: string): string {
  if (!raw) return '';
  if (!looksLikeRichHtml(raw)) {
    return plainTextToRichHtml(raw);
  }

  if (typeof DOMParser === 'undefined') {
    return plainTextToRichHtml(richHtmlToPlainText(raw));
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const blocks: string[] = [];
  let inlineBuffer: string[] = [];

  const flushInlineBuffer = () => {
    const joined = inlineBuffer.join('').trim();
    if (joined) {
      blocks.push(`<p>${joined}</p>`);
    }
    inlineBuffer = [];
  };

  doc.body.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent || '';
      if (txt.trim()) {
        inlineBuffer.push(escapeHtml(txt));
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) return;

    if (tag === 'img') {
      flushInlineBuffer();
      const imgHtml = serializeSanitizedImageTag(el, 'center');
      if (imgHtml) blocks.push(imgHtml);
      return;
    }

    if (
      tag === 'p' ||
      tag === 'div' ||
      tag === 'figure' ||
      tag === 'blockquote' ||
      tag === 'h1' ||
      tag === 'h2' ||
      tag === 'h3' ||
      tag === 'h4' ||
      tag === 'h5' ||
      tag === 'h6' ||
      tag === 'li' ||
      tag === 'ul' ||
      tag === 'ol'
    ) {
      flushInlineBuffer();
      serializeSanitizedBlock(el, blocks);
      return;
    }

    serializeSanitizedInlineNode(el, inlineBuffer);
  });

  flushInlineBuffer();

  const result = blocks.join('');
  if (
    !richHtmlToPlainText(result).trim() &&
    !/<img\b/i.test(result) &&
    !hasTemplateSections(result)
  ) {
    return '';
  }
  return result;
}

/**
 * Returns true if the rich content uses separated template section boxes.
 */
export function hasTemplateSections(raw: string): boolean {
  if (!raw) return false;
  return /<div\b[^>]*\bdata-template-section\s*=/i.test(raw);
}

/**
 * Returns true if the rich content has any visible prose OR embedded images.
 */
export function richHtmlHasVisibleContent(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  if (richHtmlToPlainText(raw).trim().length > 0) return true;
  return /<img\b/i.test(sanitizeRichHtml(raw));
}

/**
 * Ensures any content loaded into TipTap is valid sanitized HTML.
 */
export function ensureEditorHtml(raw: string): string {
  if (!raw || !raw.trim()) return '';
  return sanitizeRichHtml(raw);
}

/**
 * Extracts clean plain text (no HTML tags, no image markup or base64 data)
 * for word count, reading time, cards, search, diffing, and TXT export.
 */
export function richHtmlToPlainText(
  raw: string,
  options?: { includeSectionLabels?: boolean }
): string {
  if (!raw) return '';
  if (!looksLikeRichHtml(raw)) {
    return raw.replace(/\r\n/g, '\n');
  }

  const includeSectionLabels = Boolean(options?.includeSectionLabels);

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const lines: string[] = [];

    const extractInlineText = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent || '';
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (BLOCKED_TAGS.has(tag) || tag === 'img' || tag === 'label') return '';
      if (tag === 'br') return '\n';
      let acc = '';
      el.childNodes.forEach((c) => {
        acc += extractInlineText(c);
      });
      return acc;
    };

    const extractList = (listEl: Element, ordered: boolean, isTask: boolean, depth: number) => {
      let idx = 1;
      const pad = depth > 0 ? '  '.repeat(depth) : '';
      listEl.childNodes.forEach((child) => {
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const li = child as Element;
        if (li.tagName.toLowerCase() !== 'li') return;

        const checked = li.getAttribute('data-checked') === 'true' || li.getAttribute('data-checked') === '';
        const prefix = isTask
          ? checked
            ? '[x] '
            : '[ ] '
          : ordered
            ? `${idx}. `
            : '- ';
        idx += 1;

        const directParts: string[] = [];
        const nestedLists: Array<{ el: Element; ordered: boolean; isTask: boolean }> = [];

        const walkLi = (node: Element) => {
          node.childNodes.forEach((c) => {
            if (c.nodeType === Node.TEXT_NODE) {
              directParts.push(c.textContent || '');
              return;
            }
            if (c.nodeType !== Node.ELEMENT_NODE) return;
            const cEl = c as Element;
            const cTag = cEl.tagName.toLowerCase();
            if (BLOCKED_TAGS.has(cTag) || cTag === 'img' || cTag === 'label') return;
            if (cTag === 'ul' || cTag === 'ol') {
              nestedLists.push({
                el: cEl,
                ordered: cTag === 'ol',
                isTask: cTag === 'ul' && cEl.getAttribute('data-type') === 'taskList',
              });
              return;
            }
            if (cTag === 'div' || cTag === 'p') {
              const txt = extractInlineText(cEl).replace(/\u00A0/g, ' ').trim();
              if (txt) directParts.push(txt);
              return;
            }
            directParts.push(extractInlineText(cEl).replace(/\u00A0/g, ' '));
          });
        };

        walkLi(li);
        const lineText = directParts.join(' ').replace(/\s+/g, ' ').trim();
        if (lineText) {
          lines.push(`${pad}${prefix}${lineText}`);
        }
        nestedLists.forEach((nested) =>
          extractList(nested.el, nested.ordered, nested.isTask, depth + 1)
        );
      });
    };

    const extractContainer = (container: Node, targetLines: string[]) => {
      let currentLoose = '';
      const flushLoose = () => {
        if (currentLoose.length > 0) {
          targetLines.push(currentLoose);
          currentLoose = '';
        }
      };

      container.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          currentLoose += node.textContent || '';
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        if (BLOCKED_TAGS.has(tag) || tag === 'img' || tag === 'figure') return;

        if (tag === 'div' && el.hasAttribute('data-template-section')) {
          flushLoose();
          const sectionLines: string[] = [];
          extractContainer(el, sectionLines);
          const cleanedSectionLines = sectionLines.filter((l) => l.trim().length > 0);
          if (includeSectionLabels) {
            const num = sanitizeSectionTextAttr(el.getAttribute('data-section-number'), 12);
            const label =
              sanitizeSectionTextAttr(el.getAttribute('data-section-label'), 120) || 'Bagian';
            const headerText = num ? `${num}. ${label}` : label;
            targetLines.push(headerText);
            if (cleanedSectionLines.length > 0) {
              targetLines.push(...cleanedSectionLines);
            } else {
              targetLines.push('(Belum diisi)');
            }
            targetLines.push('');
          } else if (cleanedSectionLines.length > 0) {
            targetLines.push(...cleanedSectionLines);
          }
          return;
        }

        if (tag === 'ul' || tag === 'ol') {
          flushLoose();
          const prevLen = lines.length;
          extractList(
            el,
            tag === 'ol',
            tag === 'ul' && el.getAttribute('data-type') === 'taskList',
            0
          );
          if (targetLines !== lines && lines.length > prevLen) {
            const added = lines.splice(prevLen);
            targetLines.push(...added);
          }
          return;
        }

        if (
          tag === 'p' ||
          tag === 'div' ||
          tag === 'blockquote' ||
          tag === 'li' ||
          tag === 'h1' ||
          tag === 'h2' ||
          tag === 'h3' ||
          tag === 'h4' ||
          tag === 'h5' ||
          tag === 'h6'
        ) {
          flushLoose();
          targetLines.push(extractInlineText(el).replace(/\u00A0/g, ' '));
          return;
        }

        currentLoose += extractInlineText(el);
      });
      flushLoose();
    };

    extractContainer(doc.body, lines);

    return lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return raw
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface RichTextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color?: string;
  backgroundColor?: string;
  linkHref?: string;
  fontKey?: EditorFontKey;
  fontSizePx?: InlineFontSizePx;
}

export interface RichParagraphBlock {
  kind: 'paragraph';
  blockStyle: HeadingStyleKey;
  align: TextAlignKey;
  lineHeight?: LineHeightKey;
  paragraphSpace?: ParagraphSpaceKey;
  indent: IndentLevel;
  runs: RichTextRun[];
}

export interface RichListItemBlock {
  kind: 'listItem';
  listType: 'bullet' | 'ordered' | 'task';
  orderNumber?: number;
  checked?: boolean;
  align: TextAlignKey;
  lineHeight?: LineHeightKey;
  paragraphSpace?: ParagraphSpaceKey;
  indent: IndentLevel;
  runs: RichTextRun[];
}

export interface RichImageBlock {
  kind: 'image';
  src: string;
  alt: string;
  align: ImageAlignKey;
  widthPercent: ImageWidthPercent;
}

export interface RichTemplateSectionBlock {
  kind: 'templateSection';
  sectionNumber?: string;
  sectionLabel: string;
  sectionHint?: string;
  blocks: RichContentBlock[];
}

export type RichContentBlock =
  | RichParagraphBlock
  | RichListItemBlock
  | RichImageBlock
  | RichTemplateSectionBlock;

interface ActiveRunMarks {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color?: string;
  backgroundColor?: string;
  linkHref?: string;
  fontKey?: EditorFontKey;
  fontSizePx?: InlineFontSizePx;
}

function collectRunsFromNode(
  node: Node,
  marks: ActiveRunMarks,
  runs: RichTextRun[]
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || '').replace(/\u00A0/g, ' ');
    if (text) {
      const prev = runs[runs.length - 1];
      if (
        prev &&
        prev.bold === marks.bold &&
        prev.italic === marks.italic &&
        prev.underline === marks.underline &&
        prev.strike === marks.strike &&
        prev.color === marks.color &&
        prev.backgroundColor === marks.backgroundColor &&
        prev.linkHref === marks.linkHref &&
        prev.fontKey === marks.fontKey &&
        prev.fontSizePx === marks.fontSizePx
      ) {
        prev.text += text;
      } else {
        runs.push({ text, ...marks });
      }
    }
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_TAGS.has(tag) || tag === 'img' || tag === 'label') return;

  if (tag === 'br') {
    runs.push({ text: '\n', ...marks });
    return;
  }

  const nextMarks: ActiveRunMarks = { ...marks };
  if (tag === 'strong' || tag === 'b') nextMarks.bold = true;
  if (tag === 'em' || tag === 'i') nextMarks.italic = true;
  if (tag === 'u') nextMarks.underline = true;
  if (tag === 's' || tag === 'del' || tag === 'strike') nextMarks.strike = true;

  if (tag === 'a') {
    const safeHref = sanitizeLinkHref(el.getAttribute('href'));
    if (safeHref) {
      nextMarks.linkHref = safeHref;
      nextMarks.underline = true;
    }
  }

  if (tag === 'span') {
    const styles = parseInlineStyleMap(el.getAttribute('style'));
    const rawFont = styles.get('font-family');
    if (rawFont) {
      nextMarks.fontKey = normalizeEditorFont(rawFont);
    }
    const rawSize = styles.get('font-size');
    if (rawSize) {
      const parsed = normalizeInlineFontSize(rawSize);
      if (parsed !== undefined) {
        nextMarks.fontSizePx = parsed;
      }
    }
    const rawColor = styles.get('color');
    if (rawColor) {
      const safeColor = sanitizeCssColor(rawColor);
      if (safeColor) nextMarks.color = safeColor;
    }
    const rawBg = styles.get('background-color');
    if (rawBg) {
      const safeBg = sanitizeCssColor(rawBg);
      if (safeBg) nextMarks.backgroundColor = safeBg;
    }
  }

  el.childNodes.forEach((child) => collectRunsFromNode(child, nextMarks, runs));
}

function getElementBlockStyle(el: Element): HeadingStyleKey {
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute('data-role') || '').trim().toLowerCase();
  if (tag === 'h1') {
    return role === 'title' ? 'title' : 'h1';
  }
  if (tag === 'h2') return 'h2';
  if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') return 'h3';
  if (tag === 'p' && role === 'subtitle') return 'subtitle';
  return 'normal';
}

function getElementBlockFormatting(el: Element): {
  align: TextAlignKey;
  lineHeight?: LineHeightKey;
  paragraphSpace?: ParagraphSpaceKey;
  indent: IndentLevel;
} {
  const styles = parseInlineStyleMap(el.getAttribute('style'));
  return {
    align: normalizeTextAlign(styles.get('text-align') || 'left'),
    lineHeight: normalizeLineHeight(
      el.getAttribute('data-line-height') || styles.get('line-height')
    ),
    paragraphSpace: normalizeParagraphSpace(
      el.getAttribute('data-space') || styles.get('margin-bottom')
    ),
    indent: normalizeIndentLevel(el.getAttribute('data-indent') || styles.get('margin-left')),
  };
}

function collectListBlocks(
  listEl: Element,
  listType: 'bullet' | 'ordered' | 'task',
  depth: number,
  defaultMarks: ActiveRunMarks,
  blocks: RichContentBlock[]
): void {
  let orderCounter = 1;

  listEl.childNodes.forEach((child) => {
    if (child.nodeType !== Node.ELEMENT_NODE) return;
    const li = child as Element;
    if (li.tagName.toLowerCase() !== 'li') return;

    const checked =
      listType === 'task'
        ? li.getAttribute('data-checked') === 'true' || li.getAttribute('data-checked') === ''
        : undefined;
    const currentOrder = listType === 'ordered' ? orderCounter : undefined;
    orderCounter += 1;

    const runs: RichTextRun[] = [];
    let align: TextAlignKey = 'left';
    let lineHeight: LineHeightKey | undefined;
    let extraIndent = 0;
    const nestedLists: Array<{ el: Element; listType: 'bullet' | 'ordered' | 'task' }> = [];

    const walkLi = (container: Element) => {
      container.childNodes.forEach((liChild) => {
        if (liChild.nodeType === Node.TEXT_NODE) {
          collectRunsFromNode(liChild, defaultMarks, runs);
          return;
        }
        if (liChild.nodeType !== Node.ELEMENT_NODE) return;
        const cEl = liChild as Element;
        const cTag = cEl.tagName.toLowerCase();
        if (BLOCKED_TAGS.has(cTag) || cTag === 'label') return;

        if (cTag === 'ul' || cTag === 'ol') {
          nestedLists.push({
            el: cEl,
            listType:
              cTag === 'ol'
                ? 'ordered'
                : cEl.getAttribute('data-type') === 'taskList'
                  ? 'task'
                  : 'bullet',
          });
          return;
        }

        if (cTag === 'div') {
          walkLi(cEl);
          return;
        }

        if (cTag === 'p' || cTag === 'h1' || cTag === 'h2' || cTag === 'h3') {
          const fmt = getElementBlockFormatting(cEl);
          align = fmt.align;
          if (fmt.lineHeight) lineHeight = fmt.lineHeight;
          extraIndent = Math.max(extraIndent, fmt.indent);
          if (runs.length > 0) {
            runs.push({ text: '\n', ...defaultMarks });
          }
          collectRunsFromNode(cEl, defaultMarks, runs);
          return;
        }

        collectRunsFromNode(cEl, defaultMarks, runs);
      });
    };

    walkLi(li);

    blocks.push({
      kind: 'listItem',
      listType,
      orderNumber: currentOrder,
      checked,
      align,
      lineHeight,
      indent: Math.min(5, depth + extraIndent) as IndentLevel,
      runs,
    });

    nestedLists.forEach((nested) =>
      collectListBlocks(nested.el, nested.listType, depth + 1, defaultMarks, blocks)
    );
  });
}

/**
 * Parses sanitized HTML (or legacy plain text) into structured paragraph, heading, list, and image blocks.
 * Used for safe React rendering and DOCX / PDF / Markdown exports.
 */
export function parseRichContentBlocks(raw: string): RichContentBlock[] {
  const safeHtml = sanitizeRichHtml(raw);
  if (!safeHtml) return [];

  if (typeof DOMParser === 'undefined') {
    const plain = richHtmlToPlainText(safeHtml);
    if (!plain) return [];
    return plain.split('\n').map((line) => ({
      kind: 'paragraph',
      blockStyle: 'normal',
      align: 'left',
      indent: 0,
      runs: line
        ? [{ text: line, bold: false, italic: false, underline: false, strike: false }]
        : [],
    }));
  }

  const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
  const blocks: RichContentBlock[] = [];
  const defaultMarks: ActiveRunMarks = {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
  };

  const collectContainerBlocks = (container: Node, outBlocks: RichContentBlock[], allowSection = true) => {
    container.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const txt = (node.textContent || '').trim();
        if (txt) {
          outBlocks.push({
            kind: 'paragraph',
            blockStyle: 'normal',
            align: 'left',
            indent: 0,
            runs: [{ text: txt, ...defaultMarks }],
          });
        }
        return;
      }

      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();

      if (allowSection && tag === 'div' && el.hasAttribute('data-template-section')) {
        const sectionNumber = sanitizeSectionTextAttr(
          el.getAttribute('data-section-number'),
          12
        );
        const sectionLabel =
          sanitizeSectionTextAttr(el.getAttribute('data-section-label'), 120) || 'Bagian';
        const sectionHint = sanitizeSectionTextAttr(el.getAttribute('data-section-hint'), 300);
        const innerBlocks: RichContentBlock[] = [];
        collectContainerBlocks(el, innerBlocks, false);
        outBlocks.push({
          kind: 'templateSection',
          ...(sectionNumber ? { sectionNumber } : {}),
          sectionLabel,
          ...(sectionHint ? { sectionHint } : {}),
          blocks: innerBlocks,
        });
        return;
      }

      if (tag === 'img') {
        const safeSrc = sanitizeImageSrc(el.getAttribute('src'));
        if (!safeSrc) return;
        outBlocks.push({
          kind: 'image',
          src: safeSrc,
          alt: (el.getAttribute('alt') || '').trim(),
          align: normalizeImageAlign(el.getAttribute('data-align'), 'center'),
          widthPercent: normalizeImageWidth(el.getAttribute('data-width'), 100),
        });
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        const listType =
          tag === 'ol'
            ? 'ordered'
            : el.getAttribute('data-type') === 'taskList'
              ? 'task'
              : 'bullet';
        collectListBlocks(el, listType, 0, defaultMarks, outBlocks);
        return;
      }

      const { align, lineHeight, paragraphSpace, indent } = getElementBlockFormatting(el);
      const blockStyle = getElementBlockStyle(el);
      const runs: RichTextRun[] = [];
      collectRunsFromNode(el, defaultMarks, runs);
      outBlocks.push({
        kind: 'paragraph',
        blockStyle,
        align,
        lineHeight,
        paragraphSpace,
        indent,
        runs,
      });
    });
  };

  collectContainerBlocks(doc.body, blocks, true);
  return blocks;
}

function formatMarkdownRuns(runs: RichTextRun[]): string {
  return runs
    .map((run) => {
      let segment = run.text;
      if (!segment.trim()) return segment;
      if (run.bold) segment = `**${segment}**`;
      if (run.italic) segment = `*${segment}*`;
      if (run.strike) segment = `~~${segment}~~`;
      if (run.linkHref) segment = `[${segment}](${run.linkHref})`;
      return segment;
    })
    .join('');
}

function blocksToMarkdownLines(blocks: RichContentBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === 'templateSection') {
        const prefix = block.sectionNumber ? `${block.sectionNumber}. ` : '';
        const heading = `## ${prefix}${block.sectionLabel}`;
        const innerMd = blocksToMarkdownLines(block.blocks);
        return innerMd ? `${heading}\n\n${innerMd}` : `${heading}\n\n*(Belum diisi)*`;
      }
      if (block.kind === 'image') {
        const altLabel = block.alt || 'Gambar naskah';
        const linkTarget = block.src.startsWith('data:') ? 'gambar-tersemat' : block.src;
        return `![${altLabel}](${linkTarget})`;
      }
      if (block.kind === 'listItem') {
        const pad = block.indent > 0 ? '  '.repeat(block.indent) : '';
        const text = formatMarkdownRuns(block.runs);
        if (block.listType === 'task') {
          return `${pad}- [${block.checked ? 'x' : ' '}] ${text}`;
        }
        if (block.listType === 'ordered') {
          return `${pad}${block.orderNumber || 1}. ${text}`;
        }
        return `${pad}- ${text}`;
      }
      if (block.runs.length === 0) return '';
      const text = formatMarkdownRuns(block.runs);
      if (block.blockStyle === 'title' || block.blockStyle === 'h1') return `# ${text}`;
      if (block.blockStyle === 'subtitle' || block.blockStyle === 'h2') return `## ${text}`;
      if (block.blockStyle === 'h3') return `### ${text}`;
      return text;
    })
    .filter(Boolean)
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Converts sanitized HTML paragraphs, headings, lists, links, images, and template sections to readable Markdown.
 */
export function richHtmlToMarkdown(raw: string): string {
  const blocks = parseRichContentBlocks(raw);
  if (blocks.length === 0) return '';
  return blocksToMarkdownLines(blocks);
}
