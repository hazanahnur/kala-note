import type * as DocxModule from 'docx';
import type { jsPDF as JsPdfClass } from 'jspdf';
import type {
  EditorFontKey,
  EditorFontSize,
  HeadingStyleKey,
  ImageAlignKey,
  LineHeightKey,
  TextAlignKey,
} from '../types';
import { slugifyFilename } from './formatters';
import {
  escapeHtml,
  getCssFontFamily,
  getEditorFontOption,
  normalizeEditorFont,
  normalizeEditorFontSize,
  parseRichContentBlocks,
  richHtmlToMarkdown,
  richHtmlToPlainText,
  sanitizeCssColor,
  sanitizeImageSrc,
  sanitizeLinkHref,
  sanitizeRichHtml,
  type RichContentBlock,
  type RichTextRun,
} from './richText';

export type ExportFormat = 'docx' | 'pdf' | 'html' | 'md' | 'txt';

export interface SingleExportInput {
  title: string;
  content: string;
  subtitle?: string;
  metaLine?: string;
  defaultFont?: EditorFontKey;
  defaultFontSize?: EditorFontSize;
}

export interface ProjectChapterExport {
  orderLabel: string;
  title: string;
  content: string;
  statusLabel?: string;
  defaultFont?: EditorFontKey;
  defaultFontSize?: EditorFontSize;
}

export interface ProjectExportInput {
  title: string;
  description?: string;
  metaLine?: string;
  chapters: ProjectChapterExport[];
}

interface ExportImageAsset {
  width: number;
  height: number;
  docxType: 'png' | 'jpg';
  docxBytes: Uint8Array;
  pdfDataUrl: string;
  pdfFormat: 'PNG' | 'JPEG';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Normalize typography characters so built-in PDF Type1 fonts render Indonesian prose cleanly.
 */
function normalizePdfText(raw: string): string {
  return raw
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '-');
}

function normalizePlainText(text: string): string {
  return richHtmlToPlainText(text, { includeSectionLabels: true })
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatChapterHeading(
  orderLabel: string,
  rawTitle: string,
  separator = '—'
): string {
  const cleanTitle = rawTitle.trim();
  if (!cleanTitle) return orderLabel;
  const lowerOrder = orderLabel.toLowerCase();
  const lowerTitle = cleanTitle.toLowerCase();
  if (
    lowerTitle === lowerOrder ||
    lowerTitle.startsWith(`${lowerOrder} `) ||
    lowerTitle.startsWith(`${lowerOrder}:`) ||
    lowerTitle.startsWith(`${lowerOrder}—`) ||
    lowerTitle.startsWith(`${lowerOrder}-`)
  ) {
    return cleanTitle;
  }
  return `${orderLabel} ${separator} ${cleanTitle}`;
}

function pxToHalfPoints(px: number): number {
  return Math.round(px * 0.75 * 2);
}

function pxToPdfPt(px: number): number {
  return Math.round(px * 0.75 * 10) / 10;
}

const APP_THEME_BG_COLORS = new Set([
  '#FBF4DF',
  '#FFFDF7',
  '#F4E8C4',
  '#FCF7E8',
  '#F9ECC3',
  '#E8D59F',
  '#E6D19A',
  '#1B333D',
  '#203C47',
  '#264653',
  '#284A58',
  '#223F4B',
  '#2E5261',
  '#375E6E',
  '#F6F1E7',
  '#FFFDF9',
  '#E4D9C8',
  '#EFE7D8',
  '#FAF4E9',
  '#1C2723',
  '#263530',
  '#394D46',
  '#212F2A',
  '#2E403A',
  '#FAF6F5',
  '#FFFFFF',
  '#EBD5D9',
  '#F5ECEE',
  '#FCEFF2',
  '#17110F',
  '#261D1A',
  '#3C2E2A',
  '#322622',
  '#1E1715',
  '#FAF7F8',
  '#E9D6DA',
  '#F6ECEF',
  '#FFF0F2',
  '#3F3242',
  '#4B3C4F',
  '#614F66',
  '#56455A',
  '#342937',
  '#4D3947',
  '#FAF1F2',
  '#FFF9FA',
  '#F5E5E8',
  '#EAD2D6',
  '#D68A96',
]);

function stripAppThemeInlineColorsForExport(rawHtml: string): string {
  const safe = sanitizeRichHtml(rawHtml);
  if (!safe || typeof DOMParser === 'undefined') return safe;
  const doc = new DOMParser().parseFromString(`<div id="rc-export-root">${safe}</div>`, 'text/html');
  const root = doc.getElementById('rc-export-root');
  if (!root) return safe;

  root.querySelectorAll('span[style]').forEach((span) => {
    const styleText = span.getAttribute('style') || '';
    const bgMatch = styleText.match(/background-color\s*:\s*([^;]+)/i);
    if (bgMatch) {
      const normalized = sanitizeCssColor(bgMatch[1]);
      if (normalized && APP_THEME_BG_COLORS.has(normalized)) {
        const cleaned = styleText
          .replace(/background-color\s*:\s*[^;]+;?/gi, '')
          .trim();
        if (cleaned) {
          span.setAttribute('style', cleaned);
        } else {
          span.removeAttribute('style');
        }
      }
    }
  });

  return root.innerHTML;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [17, 24, 39];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mapLineHeightToDocx(lh?: LineHeightKey): number {
  switch (lh) {
    case '1':
      return 240;
    case '1.15':
      return 276;
    case '1.5':
      return 360;
    case '2':
      return 480;
    default:
      return 360;
  }
}

function mapLineHeightToPdfMultiplier(lh?: LineHeightKey): number {
  switch (lh) {
    case '1':
      return 1.25;
    case '1.15':
      return 1.4;
    case '1.5':
      return 1.7;
    case '2':
      return 2.15;
    default:
      return 1.55;
  }
}

function mapBlockStyleDefaults(
  blockStyle: HeadingStyleKey,
  baseSizePx: number,
  docx: typeof DocxModule
): {
  sizePx: number;
  forceBold: boolean;
  forceItalic: boolean;
  defaultColorHex: string;
  docxHeading?: (typeof DocxModule.HeadingLevel)[keyof typeof DocxModule.HeadingLevel];
  spaceBeforeDocx: number;
  spaceAfterDocx: number;
} {
  switch (blockStyle) {
    case 'title':
      return {
        sizePx: Math.max(26, baseSizePx + 10),
        forceBold: true,
        forceItalic: false,
        defaultColorHex: '111827',
        docxHeading: docx.HeadingLevel.TITLE,
        spaceBeforeDocx: 160,
        spaceAfterDocx: 200,
      };
    case 'subtitle':
      return {
        sizePx: Math.max(18, baseSizePx + 2),
        forceBold: false,
        forceItalic: false,
        defaultColorHex: '4B5563',
        spaceBeforeDocx: 40,
        spaceAfterDocx: 200,
      };
    case 'h1':
      return {
        sizePx: Math.max(22, baseSizePx + 6),
        forceBold: true,
        forceItalic: false,
        defaultColorHex: '111827',
        docxHeading: docx.HeadingLevel.HEADING_1,
        spaceBeforeDocx: 220,
        spaceAfterDocx: 140,
      };
    case 'h2':
      return {
        sizePx: Math.max(19, baseSizePx + 3),
        forceBold: true,
        forceItalic: false,
        defaultColorHex: '111827',
        docxHeading: docx.HeadingLevel.HEADING_2,
        spaceBeforeDocx: 180,
        spaceAfterDocx: 120,
      };
    case 'h3':
      return {
        sizePx: Math.max(17, baseSizePx + 1),
        forceBold: true,
        forceItalic: false,
        defaultColorHex: '111827',
        docxHeading: docx.HeadingLevel.HEADING_3,
        spaceBeforeDocx: 140,
        spaceAfterDocx: 100,
      };
    default:
      return {
        sizePx: baseSizePx,
        forceBold: false,
        forceItalic: false,
        defaultColorHex: '111827',
        spaceBeforeDocx: 0,
        spaceAfterDocx: 180,
      };
  }
}

function mapAlignToDocx(align: TextAlignKey | ImageAlignKey, docx: typeof DocxModule) {
  switch (align) {
    case 'center':
      return docx.AlignmentType.CENTER;
    case 'right':
      return docx.AlignmentType.RIGHT;
    case 'justify':
      return docx.AlignmentType.JUSTIFIED;
    default:
      return docx.AlignmentType.LEFT;
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function loadHtmlImageWithOptions(
  src: string,
  crossOrigin?: string
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function renderImageToPngDataUrl(img: HTMLImageElement): string {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

async function loadExportImageAsset(rawSrc: string): Promise<ExportImageAsset | null> {
  const safeSrc = sanitizeImageSrc(rawSrc);
  if (!safeSrc || typeof document === 'undefined') return null;

  try {
    if (safeSrc.startsWith('data:image/')) {
      const img = await loadHtmlImageWithOptions(safeSrc);
      const width = Math.max(1, img.naturalWidth || img.width);
      const height = Math.max(1, img.naturalHeight || img.height);

      if (safeSrc.startsWith('data:image/png;base64,')) {
        return {
          width,
          height,
          docxType: 'png',
          docxBytes: dataUrlToUint8Array(safeSrc),
          pdfDataUrl: safeSrc,
          pdfFormat: 'PNG',
        };
      }
      if (safeSrc.startsWith('data:image/jpeg;base64,')) {
        return {
          width,
          height,
          docxType: 'jpg',
          docxBytes: dataUrlToUint8Array(safeSrc),
          pdfDataUrl: safeSrc,
          pdfFormat: 'JPEG',
        };
      }

      const pngUrl = renderImageToPngDataUrl(img);
      return {
        width,
        height,
        docxType: 'png',
        docxBytes: dataUrlToUint8Array(pngUrl),
        pdfDataUrl: pngUrl,
        pdfFormat: 'PNG',
      };
    }

    let loadedImg: HTMLImageElement | null = null;
    try {
      loadedImg = await loadHtmlImageWithOptions(safeSrc, 'anonymous');
    } catch {
      const res = await fetch(safeSrc);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(blob.type)) {
        return null;
      }
      const objectUrl = URL.createObjectURL(blob);
      try {
        loadedImg = await loadHtmlImageWithOptions(objectUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    if (!loadedImg) return null;
    const width = Math.max(1, loadedImg.naturalWidth || loadedImg.width);
    const height = Math.max(1, loadedImg.naturalHeight || loadedImg.height);
    const pngUrl = renderImageToPngDataUrl(loadedImg);
    return {
      width,
      height,
      docxType: 'png',
      docxBytes: dataUrlToUint8Array(pngUrl),
      pdfDataUrl: pngUrl,
      pdfFormat: 'PNG',
    };
  } catch {
    return null;
  }
}

function collectImageSourcesFromBlocks(blocks: RichContentBlock[], out: Set<string>): void {
  blocks.forEach((b) => {
    if (b.kind === 'image') {
      out.add(b.src);
    } else if (b.kind === 'templateSection') {
      collectImageSourcesFromBlocks(b.blocks, out);
    }
  });
}

async function preloadExportImages(
  blocksList: RichContentBlock[][]
): Promise<Map<string, ExportImageAsset | null>> {
  const uniqueSources = new Set<string>();
  blocksList.forEach((blocks) => {
    collectImageSourcesFromBlocks(blocks, uniqueSources);
  });

  const map = new Map<string, ExportImageAsset | null>();
  await Promise.all(
    Array.from(uniqueSources).map(async (src) => {
      const asset = await loadExportImageAsset(src);
      map.set(src, asset);
    })
  );
  return map;
}

function hasAnyVisibleBlockContent(blocks: RichContentBlock[]): boolean {
  return blocks.some((b) => {
    if (b.kind === 'image' || b.kind === 'templateSection') return true;
    return b.runs.some((r) => r.text.replace(/\s+/g, '').length > 0);
  });
}

function buildDocxChildrenFromRuns(
  docx: typeof DocxModule,
  runs: RichTextRun[],
  options: {
    defaultFont: EditorFontKey;
    defaultSizePx: number;
    forceBold?: boolean;
    forceItalic?: boolean;
    defaultColorHex?: string;
    strikeAll?: boolean;
  }
): Array<DocxModule.TextRun | DocxModule.ExternalHyperlink> {
  const children: Array<DocxModule.TextRun | DocxModule.ExternalHyperlink> = [];

  runs.forEach((run) => {
    const fontKey = run.fontKey || options.defaultFont;
    const fontSize = run.fontSizePx || options.defaultSizePx;
    const fontName = getEditorFontOption(fontKey).docxFont;
    const sizeHalfPt = pxToHalfPoints(fontSize);

    const safeTextHex = run.color ? sanitizeCssColor(run.color)?.replace('#', '') : undefined;
    const rawBgHex = run.backgroundColor ? sanitizeCssColor(run.backgroundColor) : null;
    const safeBgHex =
      rawBgHex && !APP_THEME_BG_COLORS.has(rawBgHex) ? rawBgHex.replace('#', '') : undefined;
    const safeHref = run.linkHref ? sanitizeLinkHref(run.linkHref) : null;

    const effectiveColor = safeTextHex || (safeHref ? '1D4ED8' : options.defaultColorHex || '111827');
    const segments = run.text.split('\n');

    segments.forEach((seg, segIdx) => {
      if (segIdx > 0) {
        children.push(new docx.TextRun({ break: 1 }));
      }
      if (seg.length > 0 || segments.length === 1) {
        const textRun = new docx.TextRun({
          text: seg,
          bold: run.bold || options.forceBold || undefined,
          italics: run.italic || options.forceItalic || undefined,
          underline: run.underline || safeHref ? {} : undefined,
          strike: run.strike || options.strikeAll || undefined,
          font: fontName,
          size: sizeHalfPt,
          color: effectiveColor,
          shading: safeBgHex
            ? {
                type: docx.ShadingType.CLEAR,
                fill: safeBgHex,
                color: 'auto',
              }
            : undefined,
        });

        if (safeHref && seg.length > 0) {
          children.push(
            new docx.ExternalHyperlink({
              link: safeHref,
              children: [textRun],
            })
          );
        } else {
          children.push(textRun);
        }
      }
    });
  });

  return children;
}

function createDocxParagraphsFromBlocks(
  docx: typeof DocxModule,
  blocks: RichContentBlock[],
  imageMap: Map<string, ExportImageAsset | null>,
  defaultFont: EditorFontKey = 'sans',
  defaultFontSize: EditorFontSize = 16,
  emptyLabel = '(Belum ada isi)'
): DocxModule.Paragraph[] {
  if (blocks.length === 0 || !hasAnyVisibleBlockContent(blocks)) {
    const baseOpt = getEditorFontOption(defaultFont);
    return [
      new docx.Paragraph({
        children: [
          new docx.TextRun({
            text: emptyLabel,
            italics: true,
            size: pxToHalfPoints(defaultFontSize),
            font: baseOpt.docxFont,
            color: '6B7280',
          }),
        ],
        spacing: { after: 180, line: 340 },
      }),
    ];
  }

  const out: DocxModule.Paragraph[] = [];
  const baseOpt = getEditorFontOption(defaultFont);

  blocks.forEach((block) => {
    if (block.kind === 'templateSection') {
      const headerText = block.sectionNumber
        ? `${block.sectionNumber}. ${block.sectionLabel}`
        : block.sectionLabel;
      out.push(
        new docx.Paragraph({
          heading: docx.HeadingLevel.HEADING_3,
          children: [
            new docx.TextRun({
              text: headerText,
              bold: true,
              size: pxToHalfPoints(Math.max(17, defaultFontSize + 1)),
              font: baseOpt.docxFont,
              color: '111827',
            }),
          ],
          spacing: {
            before: 220,
            after: block.sectionHint ? 60 : 120,
          },
        })
      );

      if (block.sectionHint) {
        out.push(
          new docx.Paragraph({
            children: [
              new docx.TextRun({
                text: block.sectionHint,
                italics: true,
                size: 18,
                font: baseOpt.docxFont,
                color: '4B5563',
              }),
            ],
            spacing: { after: 120 },
          })
        );
      }

      const innerParagraphs = createDocxParagraphsFromBlocks(
        docx,
        block.blocks,
        imageMap,
        defaultFont,
        defaultFontSize,
        '(Belum diisi)'
      );
      out.push(...innerParagraphs);
      out.push(
        new docx.Paragraph({
          children: [new docx.TextRun({ text: '' })],
          spacing: { after: 100 },
        })
      );
      return;
    }

    if (block.kind === 'image') {
      const asset = imageMap.get(block.src) || null;
      if (asset) {
        let targetW = Math.max(48, Math.round(602 * (block.widthPercent / 100)));
        let targetH = Math.max(
          28,
          Math.round(targetW * (asset.height / Math.max(1, asset.width)))
        );
        if (targetH > 760) {
          const scale = 760 / targetH;
          targetW = Math.max(40, Math.round(targetW * scale));
          targetH = 760;
        }

        out.push(
          new docx.Paragraph({
            alignment: mapAlignToDocx(block.align, docx),
            children: [
              new docx.ImageRun({
                type: asset.docxType,
                data: asset.docxBytes,
                transformation: { width: targetW, height: targetH },
                altText: block.alt
                  ? {
                      name: block.alt.slice(0, 64),
                      description: block.alt,
                      title: block.alt,
                    }
                  : undefined,
              }),
            ],
            spacing: { before: 120, after: block.alt ? 80 : 200 },
          })
        );

        if (block.alt) {
          out.push(
            new docx.Paragraph({
              alignment: mapAlignToDocx(block.align, docx),
              children: [
                new docx.TextRun({
                  text: block.alt,
                  italics: true,
                  size: 18,
                  font: baseOpt.docxFont,
                  color: '4B5563',
                }),
              ],
              spacing: { after: 200 },
            })
          );
        }
      } else {
        out.push(
          new docx.Paragraph({
            alignment: mapAlignToDocx(block.align, docx),
            children: [
              new docx.TextRun({
                text: `[Gambar: ${block.alt || block.src}]`,
                italics: true,
                size: 20,
                font: baseOpt.docxFont,
                color: '4B5563',
              }),
            ],
            spacing: { before: 100, after: 180 },
          })
        );
      }
      return;
    }

    if (block.kind === 'listItem') {
      const prefixText =
        block.listType === 'task'
          ? block.checked
            ? '[✓] '
            : '[ ] '
          : block.listType === 'ordered'
            ? `${block.orderNumber || 1}. `
            : '• ';

      const prefixRun = new docx.TextRun({
        text: prefixText,
        bold: block.listType === 'ordered',
        font: baseOpt.docxFont,
        size: pxToHalfPoints(defaultFontSize),
        color: block.listType === 'task' && block.checked ? '4B5563' : '374151',
      });

      const runChildren = buildDocxChildrenFromRuns(docx, block.runs, {
        defaultFont,
        defaultSizePx: defaultFontSize,
        strikeAll: block.listType === 'task' && Boolean(block.checked),
        defaultColorHex: block.listType === 'task' && block.checked ? '6B7280' : '111827',
      });

      const indentTwips = 360 + block.indent * 360;
      out.push(
        new docx.Paragraph({
          alignment: mapAlignToDocx(block.align, docx),
          indent: { left: indentTwips, hanging: 260 },
          children: [prefixRun, ...runChildren],
          spacing: { after: 110, line: mapLineHeightToDocx(block.lineHeight) },
        })
      );
      return;
    }

    if (block.runs.length === 0) {
      out.push(
        new docx.Paragraph({
          alignment: mapAlignToDocx(block.align, docx),
          children: [new docx.TextRun({ text: '' })],
          spacing: { after: 140 },
        })
      );
      return;
    }

    const styleDefaults = mapBlockStyleDefaults(block.blockStyle, defaultFontSize, docx);
    const children = buildDocxChildrenFromRuns(docx, block.runs, {
      defaultFont,
      defaultSizePx: styleDefaults.sizePx,
      forceBold: styleDefaults.forceBold,
      forceItalic: styleDefaults.forceItalic,
      defaultColorHex: styleDefaults.defaultColorHex,
    });

    const docxSpaceAfter =
      block.paragraphSpace === 'compact'
        ? 70
        : block.paragraphSpace === 'relaxed'
          ? 320
          : styleDefaults.spaceAfterDocx;

    out.push(
      new docx.Paragraph({
        heading: styleDefaults.docxHeading,
        alignment: mapAlignToDocx(block.align, docx),
        indent: block.indent > 0 ? { left: block.indent * 420 } : undefined,
        children,
        spacing: {
          before: styleDefaults.spaceBeforeDocx || undefined,
          after: docxSpaceAfter,
          line: mapLineHeightToDocx(block.lineHeight),
        },
      })
    );
  });

  return out;
}

function getPdfFontStyle(run: { bold: boolean; italic: boolean }): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  if (run.bold && run.italic) return 'bolditalic';
  if (run.bold) return 'bold';
  if (run.italic) return 'italic';
  return 'normal';
}

interface PdfLayoutToken {
  text: string;
  isSpace: boolean;
  width: number;
  pdfFont: 'helvetica' | 'times' | 'courier';
  pdfStyle: 'normal' | 'bold' | 'italic' | 'bolditalic';
  ptSize: number;
  underline: boolean;
  strike: boolean;
  colorRgb: [number, number, number];
  highlightRgb: [number, number, number] | null;
  linkHref?: string;
}

interface PdfLineSegment {
  tokens: PdfLayoutToken[];
  isLastInParagraph: boolean;
}

function tokenizeLineRunsForPdf(
  pdf: JsPdfClass,
  runs: RichTextRun[],
  options: {
    defaultFont: EditorFontKey;
    defaultFontSizePx: number;
    defaultTextRgb: [number, number, number];
    forceBold?: boolean;
    strikeAll?: boolean;
  }
): PdfLayoutToken[][] {
  const logicalLines: PdfLayoutToken[][] = [[]];

  runs.forEach((run) => {
    const fontKey = run.fontKey || options.defaultFont;
    const fontSizePx = run.fontSizePx || options.defaultFontSizePx;
    const pdfFont = getEditorFontOption(fontKey).pdfFont;
    const pdfStyle = getPdfFontStyle({
      bold: run.bold || Boolean(options.forceBold),
      italic: run.italic,
    });
    const ptSize = pxToPdfPt(fontSizePx);

    const safeHref = run.linkHref ? sanitizeLinkHref(run.linkHref) || undefined : undefined;
    const safeColorHex = run.color ? sanitizeCssColor(run.color) : null;
    const rawBgHex = run.backgroundColor ? sanitizeCssColor(run.backgroundColor) : null;
    const safeBgHex = rawBgHex && !APP_THEME_BG_COLORS.has(rawBgHex) ? rawBgHex : null;
    const colorRgb: [number, number, number] = safeColorHex
      ? hexToRgbTuple(safeColorHex)
      : safeHref
        ? [29, 78, 216]
        : options.defaultTextRgb;
    const highlightRgb: [number, number, number] | null = safeBgHex
      ? hexToRgbTuple(safeBgHex)
      : null;

    const splitNewlines = run.text.split('\n');
    splitNewlines.forEach((linePart, lineIdx) => {
      if (lineIdx > 0) {
        logicalLines.push([]);
      }
      const normalized = normalizePdfText(linePart);
      if (!normalized) return;

      pdf.setFont(pdfFont, pdfStyle);
      pdf.setFontSize(ptSize);

      const parts = normalized.split(/(\s+)/);
      parts.forEach((part) => {
        if (!part) return;
        const isSpace = /^\s+$/.test(part);
        const text = isSpace ? ' ' : part;
        const width = pdf.getTextWidth(text);
        logicalLines[logicalLines.length - 1].push({
          text,
          isSpace,
          width,
          pdfFont,
          pdfStyle,
          ptSize,
          underline: run.underline || Boolean(safeHref),
          strike: run.strike || Boolean(options.strikeAll),
          colorRgb,
          highlightRgb,
          linkHref: safeHref,
        });
      });
    });
  });

  return logicalLines;
}

function wrapPdfTokens(tokens: PdfLayoutToken[], maxWidth: number): PdfLineSegment[] {
  if (tokens.length === 0) {
    return [{ tokens: [], isLastInParagraph: true }];
  }

  const lines: PdfLayoutToken[][] = [];
  let current: PdfLayoutToken[] = [];
  let currentWidth = 0;

  const pushCurrentLine = () => {
    while (current.length > 0 && current[current.length - 1].isSpace) {
      current.pop();
    }
    lines.push(current);
    current = [];
    currentWidth = 0;
  };

  for (const tok of tokens) {
    if (tok.isSpace) {
      if (current.length === 0) continue;
      if (currentWidth + tok.width <= maxWidth) {
        current.push(tok);
        currentWidth += tok.width;
      } else {
        pushCurrentLine();
      }
      continue;
    }

    if (current.length > 0 && currentWidth + tok.width > maxWidth) {
      pushCurrentLine();
    }

    current.push(tok);
    currentWidth += tok.width;
  }

  if (current.length > 0) {
    pushCurrentLine();
  }

  if (lines.length === 0) {
    return [{ tokens: [], isLastInParagraph: true }];
  }

  return lines.map((lineTokens, idx) => ({
    tokens: lineTokens,
    isLastInParagraph: idx === lines.length - 1,
  }));
}

function drawPdfTokenDecorations(
  pdf: JsPdfClass,
  tok: PdfLayoutToken,
  x: number,
  y: number
): void {
  const [r, g, b] = tok.colorRgb;
  pdf.setDrawColor(r, g, b);
  pdf.setLineWidth(Math.max(0.22, tok.ptSize * 0.025));

  if (tok.underline) {
    const lineY = y + Math.max(0.7, tok.ptSize * 0.08);
    pdf.line(x, lineY, x + tok.width, lineY);
  }
  if (tok.strike) {
    const strikeY = y - Math.max(0.9, tok.ptSize * 0.11);
    pdf.line(x, strikeY, x + tok.width, strikeY);
  }
}

function drawPdfToken(
  pdf: JsPdfClass,
  tok: PdfLayoutToken,
  x: number,
  y: number
): void {
  if (tok.highlightRgb) {
    const [hr, hg, hb] = tok.highlightRgb;
    const textHeightMm = tok.ptSize * 0.3527 * 1.15;
    pdf.setFillColor(hr, hg, hb);
    pdf.rect(x - 0.3, y - textHeightMm * 0.78, tok.width + 0.6, textHeightMm, 'F');
  }

  const [r, g, b] = tok.colorRgb;
  pdf.setFont(tok.pdfFont, tok.pdfStyle);
  pdf.setFontSize(tok.ptSize);
  pdf.setTextColor(r, g, b);
  pdf.text(tok.text, x, y);

  if (tok.linkHref && !tok.isSpace) {
    const boxH = tok.ptSize * 0.3527 * 1.1;
    pdf.link(x, y - boxH * 0.85, tok.width, boxH, { url: tok.linkHref });
  }

  if (tok.underline || tok.strike) {
    drawPdfTokenDecorations(pdf, tok, x, y);
  }
}

function writeRichBlocksToPdf(
  pdf: JsPdfClass,
  blocks: RichContentBlock[],
  imageMap: Map<string, ExportImageAsset | null>,
  startY: number,
  options: {
    marginLeft: number;
    maxWidth: number;
    pageHeight: number;
    marginBottom: number;
    marginTop: number;
    defaultFont: EditorFontKey;
    defaultFontSize: EditorFontSize;
    textColor?: [number, number, number];
    emptyLabel?: string;
  }
): number {
  let y = startY;
  const hasVisibleText = hasAnyVisibleBlockContent(blocks);

  const renderBlocks: RichContentBlock[] = hasVisibleText
    ? blocks
    : [
        {
          kind: 'paragraph',
          blockStyle: 'normal',
          align: 'left',
          indent: 0,
          runs: [
            {
              text: options.emptyLabel || '(Belum ada isi)',
              bold: false,
              italic: true,
              underline: false,
              strike: false,
            },
          ],
        },
      ];

  const defaultRgb: [number, number, number] = hasVisibleText
    ? options.textColor || [17, 24, 39]
    : [107, 114, 128];

  const basePt = pxToPdfPt(options.defaultFontSize);
  const baseLineHeight = Math.max(5.4, basePt * 0.54);
  const maxImageHeightMm = Math.max(
    40,
    options.pageHeight - options.marginTop - options.marginBottom - 12
  );

  for (const block of renderBlocks) {
    if (block.kind === 'templateSection') {
      const headerText = normalizePdfText(
        block.sectionNumber ? `${block.sectionNumber}. ${block.sectionLabel}` : block.sectionLabel
      );
      const hintText = block.sectionHint ? normalizePdfText(block.sectionHint) : '';
      const basePdfFont = getEditorFontOption(options.defaultFont).pdfFont;

      pdf.setFont(basePdfFont, 'bold');
      pdf.setFontSize(12);
      const titleLines = pdf.splitTextToSize(headerText, options.maxWidth) as string[];

      pdf.setFont(basePdfFont, 'italic');
      pdf.setFontSize(9);
      const hintLines = hintText ? (pdf.splitTextToSize(hintText, options.maxWidth) as string[]) : [];

      const headerHeight =
        titleLines.length * 5.2 + (hintLines.length > 0 ? 1.2 + hintLines.length * 4.1 : 0) + 4;

      if (y + headerHeight + 8 > options.pageHeight - options.marginBottom) {
        pdf.addPage();
        y = options.marginTop;
      }

      y += 2;
      pdf.setFont(basePdfFont, 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(17, 24, 39);
      for (const line of titleLines) {
        pdf.text(line, options.marginLeft, y);
        y += 5.2;
      }

      if (hintLines.length > 0) {
        pdf.setFont(basePdfFont, 'italic');
        pdf.setFontSize(9);
        pdf.setTextColor(75, 85, 99);
        for (const hLine of hintLines) {
          pdf.text(hLine, options.marginLeft, y);
          y += 4.1;
        }
      }

      y += 2.5;

      y = writeRichBlocksToPdf(pdf, block.blocks, imageMap, y, {
        marginLeft: options.marginLeft,
        maxWidth: options.maxWidth,
        pageHeight: options.pageHeight,
        marginBottom: options.marginBottom,
        marginTop: options.marginTop,
        defaultFont: options.defaultFont,
        defaultFontSize: options.defaultFontSize,
        textColor: options.textColor,
        emptyLabel: '(Belum diisi)',
      });

      y += 3.5;
      continue;
    }

    if (block.kind === 'image') {
      const asset = imageMap.get(block.src) || null;
      if (asset) {
        let targetW = options.maxWidth * (block.widthPercent / 100);
        let targetH = targetW * (asset.height / Math.max(1, asset.width));
        if (targetH > maxImageHeightMm) {
          const scale = maxImageHeightMm / targetH;
          targetW *= scale;
          targetH = maxImageHeightMm;
        }

        if (y + targetH > options.pageHeight - options.marginBottom) {
          pdf.addPage();
          y = options.marginTop;
        }

        let imgX = options.marginLeft;
        if (block.align === 'center') {
          imgX = options.marginLeft + Math.max(0, (options.maxWidth - targetW) / 2);
        } else if (block.align === 'right') {
          imgX = options.marginLeft + Math.max(0, options.maxWidth - targetW);
        }

        pdf.addImage(
          asset.pdfDataUrl,
          asset.pdfFormat,
          imgX,
          y,
          targetW,
          targetH,
          undefined,
          'FAST'
        );
        y += targetH + 4;

        if (block.alt) {
          const cleanAlt = normalizePdfText(block.alt);
          pdf.setFont(getEditorFontOption(options.defaultFont).pdfFont, 'italic');
          pdf.setFontSize(9);
          pdf.setTextColor(75, 85, 99);
          const wrappedAlt = pdf.splitTextToSize(cleanAlt, options.maxWidth) as string[];
          for (const altLine of wrappedAlt) {
            if (y > options.pageHeight - options.marginBottom) {
              pdf.addPage();
              y = options.marginTop;
            }
            const altW = pdf.getTextWidth(altLine);
            let altX = options.marginLeft;
            if (block.align === 'center') {
              altX = options.marginLeft + Math.max(0, (options.maxWidth - altW) / 2);
            } else if (block.align === 'right') {
              altX = options.marginLeft + Math.max(0, options.maxWidth - altW);
            }
            pdf.text(altLine, altX, y);
            y += 4.3;
          }
          y += 1.5;
        }
      } else {
        y = writeWrappedPdfLines(
          pdf,
          [`[Gambar: ${block.alt || block.src}]`],
          y,
          {
            marginLeft: options.marginLeft,
            maxWidth: options.maxWidth,
            pageHeight: options.pageHeight,
            marginBottom: options.marginBottom,
            marginTop: options.marginTop,
            lineHeight: 5.2,
            fontSize: 10,
            fontFamily: getEditorFontOption(options.defaultFont).pdfFont,
            fontStyle: 'italic',
            textColor: [75, 85, 99],
          }
        );
      }
      continue;
    }

    const isList = block.kind === 'listItem';
    const blockStyle = block.kind === 'paragraph' ? block.blockStyle : 'normal';
    const indentMm = (isList ? 5 : 0) + block.indent * 7;
    const prefixOffsetMm = isList ? 6.5 : 0;
    const blockMarginLeft = options.marginLeft + indentMm + prefixOffsetMm;
    const blockMaxWidth = Math.max(40, options.maxWidth - indentMm - prefixOffsetMm);
    const lhMultiplier = mapLineHeightToPdfMultiplier(block.lineHeight);

    const styleDefaults = {
      sizePx:
        blockStyle === 'title'
          ? Math.max(26, options.defaultFontSize + 10)
          : blockStyle === 'subtitle'
            ? Math.max(18, options.defaultFontSize + 2)
            : blockStyle === 'h1'
              ? Math.max(22, options.defaultFontSize + 6)
              : blockStyle === 'h2'
                ? Math.max(19, options.defaultFontSize + 3)
                : blockStyle === 'h3'
                  ? Math.max(17, options.defaultFontSize + 1)
                  : options.defaultFontSize,
      forceBold:
        !isList &&
        (blockStyle === 'title' ||
          blockStyle === 'h1' ||
          blockStyle === 'h2' ||
          blockStyle === 'h3'),
    };

    const blockDefaultRgb: [number, number, number] = isList
      ? block.listType === 'task' && block.checked
        ? [107, 114, 128]
        : defaultRgb
      : blockStyle === 'subtitle'
        ? [75, 85, 99]
        : defaultRgb;

    if (!isList && block.runs.length === 0) {
      y += baseLineHeight * 0.65;
      if (y > options.pageHeight - options.marginBottom) {
        pdf.addPage();
        y = options.marginTop;
      }
      continue;
    }

    if (!isList && (block.blockStyle === 'title' || block.blockStyle === 'h1' || block.blockStyle === 'h2')) {
      y += 2;
    }

    const logicalLines = tokenizeLineRunsForPdf(pdf, block.runs, {
      defaultFont: options.defaultFont,
      defaultFontSizePx: styleDefaults.sizePx,
      defaultTextRgb: blockDefaultRgb,
      forceBold: styleDefaults.forceBold,
      strikeAll: isList && block.listType === 'task' && Boolean(block.checked),
    });

    let drawnListPrefix = false;

    logicalLines.forEach((logicalTokens) => {
      const wrappedSegments = wrapPdfTokens(logicalTokens, blockMaxWidth);

      wrappedSegments.forEach((seg) => {
        if (seg.tokens.length === 0 && !isList) {
          y += baseLineHeight * 0.65;
          if (y > options.pageHeight - options.marginBottom) {
            pdf.addPage();
            y = options.marginTop;
          }
          return;
        }

        const linePt =
          seg.tokens.length > 0
            ? Math.max(...seg.tokens.map((t) => t.ptSize), pxToPdfPt(styleDefaults.sizePx))
            : pxToPdfPt(styleDefaults.sizePx);
        const lineHeight = Math.max(4.6, linePt * 0.3527 * lhMultiplier);

        if (y > options.pageHeight - options.marginBottom) {
          pdf.addPage();
          y = options.marginTop;
        }

        if (isList && !drawnListPrefix) {
          drawnListPrefix = true;
          const prefixX = options.marginLeft + indentMm;
          pdf.setFont(getEditorFontOption(options.defaultFont).pdfFont, block.listType === 'ordered' ? 'bold' : 'normal');
          pdf.setFontSize(basePt);
          pdf.setTextColor(75, 85, 99);
          const prefixTxt =
            block.listType === 'task'
              ? block.checked
                ? '[x]'
                : '[ ]'
              : block.listType === 'ordered'
                ? `${block.orderNumber || 1}.`
                : '-';
          pdf.text(prefixTxt, prefixX, y);
        }

        const totalLineWidth = seg.tokens.reduce((acc, t) => acc + t.width, 0);
        const nonSpaceTokens = seg.tokens.filter((t) => !t.isSpace);
        const shouldJustify =
          block.align === 'justify' && !seg.isLastInParagraph && nonSpaceTokens.length > 1;

        let cursorX = blockMarginLeft;
        if (block.align === 'center') {
          cursorX = blockMarginLeft + Math.max(0, (blockMaxWidth - totalLineWidth) / 2);
        } else if (block.align === 'right') {
          cursorX = blockMarginLeft + Math.max(0, blockMaxWidth - totalLineWidth);
        }

        if (shouldJustify) {
          const wordGroups: PdfLayoutToken[][] = [];
          let activeGroup: PdfLayoutToken[] = [];
          seg.tokens.forEach((tok) => {
            if (tok.isSpace) {
              if (activeGroup.length > 0) {
                wordGroups.push(activeGroup);
                activeGroup = [];
              }
            } else {
              activeGroup.push(tok);
            }
          });
          if (activeGroup.length > 0) {
            wordGroups.push(activeGroup);
          }

          const wordsWidth = wordGroups.reduce(
            (sum, grp) => sum + grp.reduce((s, t) => s + t.width, 0),
            0
          );
          const gapCount = Math.max(1, wordGroups.length - 1);
          const gapWidth =
            wordGroups.length > 1
              ? Math.max(1.2, (blockMaxWidth - wordsWidth) / gapCount)
              : 0;

          wordGroups.forEach((grp, gIdx) => {
            grp.forEach((tok) => {
              drawPdfToken(pdf, tok, cursorX, y);
              cursorX += tok.width;
            });
            if (gIdx < wordGroups.length - 1) {
              cursorX += gapWidth;
            }
          });
        } else {
          seg.tokens.forEach((tok) => {
            if (tok.isSpace) {
              if (tok.highlightRgb) {
                const [hr, hg, hb] = tok.highlightRgb;
                const hMm = tok.ptSize * 0.3527 * 1.15;
                pdf.setFillColor(hr, hg, hb);
                pdf.rect(cursorX - 0.2, y - hMm * 0.78, tok.width + 0.4, hMm, 'F');
              }
              if (tok.underline || tok.strike) {
                drawPdfTokenDecorations(pdf, tok, cursorX, y);
              }
              cursorX += tok.width;
              return;
            }
            drawPdfToken(pdf, tok, cursorX, y);
            cursorX += tok.width;
          });
        }

        y += lineHeight;
      });
    });

    const extraParaSpaceMm = isList
      ? 1.2
      : block.paragraphSpace === 'compact'
        ? 0.9
        : block.paragraphSpace === 'relaxed'
          ? 4.6
          : 2.2;
    y += extraParaSpaceMm;
  }

  return y;
}

function writeWrappedPdfLines(
  pdf: JsPdfClass,
  lines: string[],
  startY: number,
  options: {
    marginLeft: number;
    maxWidth: number;
    pageHeight: number;
    marginBottom: number;
    marginTop: number;
    lineHeight: number;
    fontSize: number;
    fontFamily?: 'helvetica' | 'times' | 'courier';
    fontStyle?: 'normal' | 'bold' | 'italic';
    textColor?: [number, number, number];
  }
): number {
  let y = startY;
  pdf.setFont(options.fontFamily || 'times', options.fontStyle || 'normal');
  pdf.setFontSize(options.fontSize);
  const [r, g, b] = options.textColor || [17, 24, 39];
  pdf.setTextColor(r, g, b);

  for (const rawLine of lines) {
    const clean = normalizePdfText(rawLine);
    if (!clean.trim()) {
      y += options.lineHeight * 0.7;
      if (y > options.pageHeight - options.marginBottom) {
        pdf.addPage();
        y = options.marginTop;
      }
      continue;
    }

    const wrapped = pdf.splitTextToSize(clean, options.maxWidth) as string[];
    for (const seg of wrapped) {
      if (y > options.pageHeight - options.marginBottom) {
        pdf.addPage();
        y = options.marginTop;
      }
      pdf.text(seg, options.marginLeft, y);
      y += options.lineHeight;
    }
    y += 1.8;
  }

  return y;
}

function addPdfPageNumbers(pdf: JsPdfClass): void {
  const totalPages = pdf.getNumberOfPages();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`${page} / ${totalPages}`, pageWidth / 2, pageHeight - 12, {
      align: 'center',
    });
  }
}

function enhanceTemplateSectionsForHtml(safeHtml: string): string {
  if (!safeHtml || typeof DOMParser === 'undefined') return safeHtml;
  const doc = new DOMParser().parseFromString(`<div id="root">${safeHtml}</div>`, 'text/html');
  const root = doc.getElementById('root');
  if (!root) return safeHtml;

  const sections = root.querySelectorAll('div[data-template-section]');
  sections.forEach((sec) => {
    const num = (sec.getAttribute('data-section-number') || '').trim();
    const label = (sec.getAttribute('data-section-label') || 'Bagian').trim();
    const hint = (sec.getAttribute('data-section-hint') || '').trim();

    const bodyWrap = doc.createElement('div');
    bodyWrap.className = 'tpl-section-body';
    const existingChildren = Array.from(sec.childNodes);
    existingChildren.forEach((child) => bodyWrap.appendChild(child));

    const hasBodyText = (bodyWrap.textContent || '').replace(/\s+/g, '').length > 0;
    const hasImage = Boolean(bodyWrap.querySelector('img'));
    if (!hasBodyText && !hasImage) {
      bodyWrap.innerHTML = '<p class="empty-note">(Belum diisi)</p>';
    }

    const head = doc.createElement('div');
    head.className = 'tpl-section-head';

    const titleEl = doc.createElement('div');
    titleEl.className = 'tpl-section-title';
    titleEl.textContent = num ? `${num}. ${label}` : label;
    head.appendChild(titleEl);

    if (hint) {
      const hintEl = doc.createElement('p');
      hintEl.className = 'tpl-section-hint';
      hintEl.textContent = hint;
      head.appendChild(hintEl);
    }

    sec.appendChild(head);
    sec.appendChild(bodyWrap);
  });

  return root.innerHTML;
}

function buildStandaloneHtmlDocument(options: {
  title: string;
  bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    @page {
      size: A4;
      margin: 25.4mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 32px 20px;
      background: #FFFFFF;
      color: #111827;
      font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      max-width: 720px;
      margin: 0 auto;
      background: #FFFFFF;
      padding: 24px 16px;
    }
    .doc-subtitle {
      font-size: 13px;
      color: #4B5563;
      margin: 0 0 8px 0;
    }
    h1.doc-title {
      font-size: 28px;
      line-height: 1.25;
      margin: 0 0 10px 0;
      color: #111827;
    }
    .doc-meta {
      font-size: 13px;
      font-style: italic;
      color: #4B5563;
      margin: 0;
    }
    .doc-divider {
      border: none;
      border-top: 1px solid #E5E7EB;
      margin: 20px 0 26px 0;
    }
    .doc-description {
      font-size: 15px;
      font-style: italic;
      line-height: 1.75;
      color: #4B5563;
      margin: 0 0 24px 0;
      white-space: pre-line;
    }
    .doc-body p {
      margin: 0 0 0.9em 0;
      line-height: 1.8;
      overflow-wrap: break-word;
    }
    .doc-body p:last-child {
      margin-bottom: 0;
    }
    .doc-body h1[data-role="title"] {
      font-size: 1.85em;
      line-height: 1.25;
      margin: 0.45em 0 0.55em;
    }
    .doc-body p[data-role="subtitle"] {
      font-size: 1.125em;
      color: #4B5563;
      line-height: 1.5;
    }
    .doc-body h1:not([data-role="title"]) {
      font-size: 1.48em;
      line-height: 1.3;
      margin: 0.65em 0 0.4em;
    }
    .doc-body h2 {
      font-size: 1.28em;
      line-height: 1.35;
      margin: 0.6em 0 0.35em;
    }
    .doc-body h3 {
      font-size: 1.12em;
      line-height: 1.4;
      margin: 0.5em 0 0.3em;
    }
    .doc-body a {
      color: #1D4ED8;
      text-decoration: underline;
    }
    .doc-body ul:not([data-type="taskList"]) {
      padding-left: 1.6em;
      margin: 0.4em 0 0.9em;
    }
    .doc-body ol {
      padding-left: 1.7em;
      margin: 0.4em 0 0.9em;
    }
    .doc-body ul[data-type="taskList"] {
      list-style: none;
      padding-left: 0.3em;
      margin: 0.4em 0 0.9em;
    }
    .doc-body ul[data-type="taskList"] li {
      position: relative;
      padding-left: 1.5em;
      margin-bottom: 0.35em;
    }
    .doc-body ul[data-type="taskList"] li::before {
      content: "☐";
      position: absolute;
      left: 0;
      top: 0;
      color: #4B5563;
    }
    .doc-body ul[data-type="taskList"] li[data-checked="true"]::before {
      content: "☑";
      color: #111827;
    }
    .doc-body ul[data-type="taskList"] li[data-checked="true"] {
      opacity: 0.72;
      text-decoration: line-through;
    }
    .doc-body img {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 16px 0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .doc-body img[data-align="left"] {
      margin-left: 0;
      margin-right: auto;
    }
    .doc-body img[data-align="center"] {
      margin-left: auto;
      margin-right: auto;
    }
    .doc-body img[data-align="right"] {
      margin-left: auto;
      margin-right: 0;
    }
    .doc-body img[data-width="25"] {
      width: 25%;
    }
    .doc-body img[data-width="50"] {
      width: 50%;
    }
    .doc-body img[data-width="75"] {
      width: 75%;
    }
    .doc-body img[data-width="100"] {
      width: 100%;
    }
    .doc-body div[data-template-section] {
      background: transparent;
      border: none;
      padding: 6px 0;
      margin: 18px 0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .tpl-section-head {
      margin-bottom: 8px;
    }
    .tpl-section-title {
      font-size: 16px;
      font-weight: 600;
      color: #111827;
      margin: 0 0 4px 0;
    }
    .tpl-section-hint {
      font-size: 12px;
      color: #4B5563;
      margin: 0;
      line-height: 1.5;
    }
    .tpl-section-body {
      background: transparent;
      border: none;
      padding: 0;
    }
    .chapter {
      margin-top: 38px;
      padding-top: 30px;
      border-top: 1px solid #E5E7EB;
    }
    .chapter-first {
      margin-top: 0;
      padding-top: 0;
      border-top: none;
    }
    h2.chapter-title {
      font-size: 22px;
      line-height: 1.3;
      margin: 0 0 18px 0;
      color: #111827;
    }
    .empty-note {
      font-style: italic;
      color: #6B7280;
    }
    @media print {
      body {
        background: #FFFFFF;
        padding: 0;
      }
      .sheet {
        max-width: none;
        padding: 0;
      }
      .doc-body img {
        max-height: 230mm;
        object-fit: contain;
      }
      .chapter:not(.chapter-first) {
        page-break-before: always;
        margin-top: 0;
        padding-top: 0;
        border-top: none;
      }
    }
  </style>
</head>
<body>
  <main class="sheet">
    ${options.bodyHtml}
  </main>
</body>
</html>`;
}

export async function exportSingleWriting(
  format: ExportFormat,
  input: SingleExportInput
): Promise<void> {
  const cleanTitle = input.title.trim() || 'Draf Tanpa Judul';
  const baseName = slugifyFilename(cleanTitle);
  const defaultFont = normalizeEditorFont(input.defaultFont, 'sans');
  const defaultFontSize = normalizeEditorFontSize(input.defaultFontSize, 16);
  const cleanedHtmlContent = stripAppThemeInlineColorsForExport(input.content);

  if (format === 'txt') {
    const cleanBody = normalizePlainText(cleanedHtmlContent);
    const headerLines = [
      cleanTitle,
      ...(input.subtitle ? [input.subtitle] : []),
      ...(input.metaLine ? [input.metaLine] : []),
      '='.repeat(Math.min(Math.max(cleanTitle.length, 12), 48)),
    ];
    const output = `${headerLines.join('\n')}\n\n${cleanBody || '(Belum ada isi)'}`;
    triggerDownload(
      new Blob([output], { type: 'text/plain;charset=utf-8' }),
      `${baseName}.txt`
    );
    return;
  }

  if (format === 'md') {
    const mdBody = richHtmlToMarkdown(cleanedHtmlContent);
    const sections: string[] = [`# ${cleanTitle}`];
    if (input.subtitle || input.metaLine) {
      const meta = [input.subtitle, input.metaLine].filter(Boolean).join(' · ');
      sections.push(`*${meta}*`);
    }
    sections.push(mdBody || '*(Belum ada isi)*');
    const output = sections.filter(Boolean).join('\n\n');
    triggerDownload(
      new Blob([output], { type: 'text/markdown;charset=utf-8' }),
      `${baseName}.md`
    );
    return;
  }

  if (format === 'html') {
    const safeHtml = enhanceTemplateSectionsForHtml(cleanedHtmlContent);
    const fontFamily = getCssFontFamily(defaultFont);
    const bodySection = safeHtml
      ? `<div class="doc-body" style="font-family: ${escapeHtml(fontFamily)}; font-size: ${defaultFontSize}px;">${safeHtml}</div>`
      : `<p class="empty-note">(Belum ada isi)</p>`;

    const headerParts: string[] = [];
    if (input.subtitle) {
      headerParts.push(`<p class="doc-subtitle">${escapeHtml(input.subtitle)}</p>`);
    }
    headerParts.push(`<h1 class="doc-title">${escapeHtml(cleanTitle)}</h1>`);
    if (input.metaLine) {
      headerParts.push(`<p class="doc-meta">${escapeHtml(input.metaLine)}</p>`);
    }
    headerParts.push('<hr class="doc-divider" />');

    const htmlDoc = buildStandaloneHtmlDocument({
      title: cleanTitle,
      bodyHtml: `${headerParts.join('\n    ')}\n    ${bodySection}`,
    });
    triggerDownload(
      new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }),
      `${baseName}.html`
    );
    return;
  }

  const blocks = parseRichContentBlocks(cleanedHtmlContent);
  const imageMap = await preloadExportImages([blocks]);

  if (format === 'docx') {
    const docx = await import('docx');
    const baseOpt = getEditorFontOption(defaultFont);
    const children: DocxModule.Paragraph[] = [];
    if (input.subtitle) {
      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({
              text: input.subtitle,
              size: 20,
              color: '4B5563',
              font: baseOpt.docxFont,
            }),
          ],
          spacing: { after: 80 },
        })
      );
    }

    children.push(
      new docx.Paragraph({
        heading: docx.HeadingLevel.HEADING_1,
        children: [
          new docx.TextRun({
            text: cleanTitle,
            bold: true,
            size: 36,
            font: baseOpt.docxFont,
            color: '111827',
          }),
        ],
        spacing: { after: input.metaLine ? 100 : 280 },
      })
    );

    if (input.metaLine) {
      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({
              text: input.metaLine,
              italics: true,
              size: 20,
              color: '4B5563',
              font: baseOpt.docxFont,
            }),
          ],
          spacing: { after: 280 },
        })
      );
    }

    children.push(
      ...createDocxParagraphsFromBlocks(
        docx,
        blocks,
        imageMap,
        defaultFont,
        defaultFontSize
      )
    );

    const doc = new docx.Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
            },
          },
          children,
        },
      ],
    });

    const blob = await docx.Packer.toBlob(doc);
    triggerDownload(blob, `${baseName}.docx`);
    return;
  }

  // PDF format (A4 25.4mm / 1 inch margins)
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 25.4;
  const maxWidth = pageWidth - margin * 2;
  const basePdfFont = getEditorFontOption(defaultFont).pdfFont;
  let y = 26;

  if (input.subtitle) {
    y = writeWrappedPdfLines(pdf, [input.subtitle], y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      lineHeight: 5.5,
      fontSize: 10,
      fontFamily: basePdfFont,
      fontStyle: 'italic',
      textColor: [75, 85, 99],
    });
  }

  y = writeWrappedPdfLines(pdf, [cleanTitle], y, {
    marginLeft: margin,
    maxWidth,
    pageHeight,
    marginBottom: margin,
    marginTop: margin,
    lineHeight: 8.5,
    fontSize: 20,
    fontFamily: basePdfFont,
    fontStyle: 'bold',
    textColor: [17, 24, 39],
  });

  if (input.metaLine) {
    y = writeWrappedPdfLines(pdf, [input.metaLine], y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      lineHeight: 5,
      fontSize: 9.5,
      fontFamily: basePdfFont,
      fontStyle: 'italic',
      textColor: [75, 85, 99],
    });
    y += 2;
  }

  pdf.setDrawColor(209, 213, 219);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  writeRichBlocksToPdf(pdf, blocks, imageMap, y, {
    marginLeft: margin,
    maxWidth,
    pageHeight,
    marginBottom: margin,
    marginTop: margin,
    defaultFont,
    defaultFontSize,
    textColor: [17, 24, 39],
    emptyLabel: '(Belum ada isi)',
  });

  addPdfPageNumbers(pdf);
  pdf.save(`${baseName}.pdf`);
}

export async function exportProjectManuscript(
  format: ExportFormat,
  input: ProjectExportInput
): Promise<void> {
  const cleanTitle = input.title.trim() || 'Proyek Tanpa Judul';
  const baseName = slugifyFilename(cleanTitle);
  const chapters = input.chapters.map((ch) => ({
    ...ch,
    content: stripAppThemeInlineColorsForExport(ch.content),
  }));

  if (format === 'txt') {
    const parts: string[] = [
      cleanTitle,
      '='.repeat(Math.min(Math.max(cleanTitle.length, 14), 52)),
    ];
    if (input.metaLine) parts.push(input.metaLine);
    if (input.description?.trim()) parts.push(`\n${normalizePlainText(input.description)}`);

    chapters.forEach((ch) => {
      const headingText = formatChapterHeading(ch.orderLabel, ch.title, '-');
      const bodyText = normalizePlainText(ch.content) || '(Bab masih kosong)';
      parts.push(
        `\n\n----------------------------------------\n${headingText}\n----------------------------------------\n\n${bodyText}`
      );
    });

    triggerDownload(
      new Blob([parts.join('\n')], { type: 'text/plain;charset=utf-8' }),
      `${baseName}.txt`
    );
    return;
  }

  if (format === 'md') {
    const parts: string[] = [`# ${cleanTitle}`];
    if (input.metaLine) parts.push(`*${input.metaLine}*`);
    if (input.description?.trim()) parts.push(richHtmlToMarkdown(input.description));

    chapters.forEach((ch) => {
      const headingText = formatChapterHeading(ch.orderLabel, ch.title, '—');
      const bodyText = richHtmlToMarkdown(ch.content) || '*(Bab masih kosong)*';
      parts.push(`---\n\n## ${headingText}\n\n${bodyText}`);
    });

    triggerDownload(
      new Blob([parts.join('\n\n')], { type: 'text/markdown;charset=utf-8' }),
      `${baseName}.md`
    );
    return;
  }

  if (format === 'html') {
    const headerParts: string[] = [
      `<h1 class="doc-title">${escapeHtml(cleanTitle)}</h1>`,
    ];
    if (input.metaLine) {
      headerParts.push(`<p class="doc-meta">${escapeHtml(input.metaLine)}</p>`);
    }
    headerParts.push('<hr class="doc-divider" />');
    if (input.description?.trim()) {
      headerParts.push(
        `<p class="doc-description">${escapeHtml(normalizePlainText(input.description))}</p>`
      );
    }

    const chapterSections = chapters.map((ch, idx) => {
      const chFont = normalizeEditorFont(ch.defaultFont, 'sans');
      const chSize = normalizeEditorFontSize(ch.defaultFontSize, 16);
      const headingText = formatChapterHeading(ch.orderLabel, ch.title, '—');
      const safeChapterHtml = enhanceTemplateSectionsForHtml(ch.content);
      const bodyMarkup = safeChapterHtml
        ? `<div class="doc-body" style="font-family: ${escapeHtml(getCssFontFamily(chFont))}; font-size: ${chSize}px;">${safeChapterHtml}</div>`
        : `<p class="empty-note">(Bab masih kosong)</p>`;
      const firstClass = idx === 0 && !input.description?.trim() ? ' chapter-first' : '';

      return `<section class="chapter${firstClass}">
      <h2 class="chapter-title">${escapeHtml(headingText)}</h2>
      ${bodyMarkup}
    </section>`;
    });

    const htmlDoc = buildStandaloneHtmlDocument({
      title: cleanTitle,
      bodyHtml: `${headerParts.join('\n    ')}\n    ${chapterSections.join('\n    ')}`,
    });

    triggerDownload(
      new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }),
      `${baseName}.html`
    );
    return;
  }

  const descBlocks = input.description?.trim()
    ? parseRichContentBlocks(input.description.trim())
    : [];
  const chapterBlocksList = chapters.map((ch) => parseRichContentBlocks(ch.content));
  const imageMap = await preloadExportImages([descBlocks, ...chapterBlocksList]);

  if (format === 'docx') {
    const docx = await import('docx');
    const children: DocxModule.Paragraph[] = [
      new docx.Paragraph({
        alignment: docx.AlignmentType.LEFT,
        heading: docx.HeadingLevel.TITLE,
        children: [
          new docx.TextRun({
            text: cleanTitle,
            bold: true,
            size: 44,
            font: 'Calibri',
            color: '111827',
          }),
        ],
        spacing: { after: 160 },
      }),
    ];

    if (input.metaLine) {
      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({
              text: input.metaLine,
              italics: true,
              size: 20,
              color: '4B5563',
              font: 'Calibri',
            }),
          ],
          spacing: { after: 200 },
        })
      );
    }

    if (descBlocks.length > 0) {
      children.push(
        ...createDocxParagraphsFromBlocks(docx, descBlocks, imageMap, 'sans', 16)
      );
    }

    chapters.forEach((ch, idx) => {
      const headingText = formatChapterHeading(ch.orderLabel, ch.title, '—');
      const chFont = normalizeEditorFont(ch.defaultFont, 'sans');
      const chSize = normalizeEditorFontSize(ch.defaultFontSize, 16);
      const chOpt = getEditorFontOption(chFont);

      if (idx > 0 || descBlocks.length > 0) {
        children.push(
          new docx.Paragraph({
            children: [new docx.PageBreak()],
          })
        );
      }

      children.push(
        new docx.Paragraph({
          heading: docx.HeadingLevel.HEADING_2,
          children: [
            new docx.TextRun({
              text: headingText,
              bold: true,
              size: 30,
              font: chOpt.docxFont,
              color: '111827',
            }),
          ],
          spacing: { before: 120, after: 240 },
        })
      );

      children.push(
        ...createDocxParagraphsFromBlocks(
          docx,
          chapterBlocksList[idx],
          imageMap,
          chFont,
          chSize,
          '(Bab masih kosong)'
        )
      );
    });

    const doc = new docx.Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
            },
          },
          children,
        },
      ],
    });

    const blob = await docx.Packer.toBlob(doc);
    triggerDownload(blob, `${baseName}.docx`);
    return;
  }

  // PDF format
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 25.4;
  const maxWidth = pageWidth - margin * 2;
  let y = 32;

  y = writeWrappedPdfLines(pdf, [cleanTitle], y, {
    marginLeft: margin,
    maxWidth,
    pageHeight,
    marginBottom: margin,
    marginTop: margin,
    lineHeight: 9.5,
    fontSize: 22,
    fontFamily: 'helvetica',
    fontStyle: 'bold',
    textColor: [17, 24, 39],
  });

  if (input.metaLine) {
    y = writeWrappedPdfLines(pdf, [input.metaLine], y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      lineHeight: 5.5,
      fontSize: 10,
      fontFamily: 'helvetica',
      fontStyle: 'italic',
      textColor: [75, 85, 99],
    });
    y += 3;
  }

  pdf.setDrawColor(209, 213, 219);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  if (descBlocks.length > 0) {
    y = writeRichBlocksToPdf(pdf, descBlocks, imageMap, y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      defaultFont: 'sans',
      defaultFontSize: 16,
      textColor: [55, 65, 81],
    });
  }

  chapters.forEach((ch, idx) => {
    if (idx > 0 || descBlocks.length > 0) {
      pdf.addPage();
      y = 26;
    } else {
      y += 4;
    }

    const headingText = formatChapterHeading(ch.orderLabel, ch.title, '-');
    const chFont = normalizeEditorFont(ch.defaultFont, 'sans');
    const chSize = normalizeEditorFontSize(ch.defaultFontSize, 16);
    const chPdfFont = getEditorFontOption(chFont).pdfFont;

    y = writeWrappedPdfLines(pdf, [headingText], y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      lineHeight: 7.8,
      fontSize: 16,
      fontFamily: chPdfFont,
      fontStyle: 'bold',
      textColor: [17, 24, 39],
    });
    y += 3;

    writeRichBlocksToPdf(pdf, chapterBlocksList[idx], imageMap, y, {
      marginLeft: margin,
      maxWidth,
      pageHeight,
      marginBottom: margin,
      marginTop: margin,
      defaultFont: chFont,
      defaultFontSize: chSize,
      textColor: [17, 24, 39],
      emptyLabel: '(Bab masih kosong)',
    });
  });

  addPdfPageNumbers(pdf);
  pdf.save(`${baseName}.pdf`);
}
