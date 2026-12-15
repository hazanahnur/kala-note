import React, { useMemo } from 'react';
import type {
  EditorFontKey,
  EditorFontSize,
  HeadingStyleKey,
  ImageAlignKey,
  ImageWidthPercent,
  IndentLevel,
  LineHeightKey,
  ParagraphSpaceKey,
  TextAlignKey,
} from '../types';
import {
  parseRichContentBlocks,
  sanitizeCssColor,
  sanitizeLinkHref,
  type RichContentBlock,
  type RichTextRun,
} from '../utils/richText';

interface RichContentViewerProps {
  content: string;
  defaultFont?: EditorFontKey;
  defaultFontSize?: EditorFontSize;
  emptyText?: string;
  className?: string;
}

const ALIGN_CLASS_MAP: Record<TextAlignKey, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify',
};

const IMG_ALIGN_CLASS_MAP: Record<ImageAlignKey, string> = {
  left: 'items-start',
  center: 'items-center',
  right: 'items-end',
};

const IMG_WIDTH_CLASS_MAP: Record<ImageWidthPercent, string> = {
  25: 'w-1/4 min-w-[min(140px,100%)]',
  50: 'w-1/2 min-w-[min(180px,100%)]',
  75: 'w-3/4 min-w-[min(220px,100%)]',
  100: 'w-full',
};

const FONT_CLASS_MAP: Record<EditorFontKey, string> = {
  sans: 'rc-font-sans',
  serif: 'rc-font-serif',
  mono: 'rc-font-mono',
};

const SIZE_CLASS_MAP: Record<number, string> = {
  10: 'rc-size-10',
  11: 'rc-size-11',
  12: 'rc-size-12',
  14: 'rc-size-14',
  16: 'rc-size-16',
  18: 'rc-size-18',
  20: 'rc-size-20',
  22: 'rc-size-22',
  26: 'rc-size-26',
  30: 'rc-size-30',
};

const INDENT_CLASS_MAP: Record<IndentLevel, string> = {
  0: '',
  1: 'rc-indent-1',
  2: 'rc-indent-2',
  3: 'rc-indent-3',
  4: 'rc-indent-4',
  5: 'rc-indent-5',
};

const LINE_HEIGHT_CLASS_MAP: Record<LineHeightKey, string> = {
  '1': 'rc-lh-1',
  '1.15': 'rc-lh-1-15',
  '1.5': 'rc-lh-1-5',
  '2': 'rc-lh-2',
};

const PARAGRAPH_SPACE_CLASS_MAP: Record<ParagraphSpaceKey, string> = {
  compact: 'rc-space-compact',
  normal: '',
  relaxed: 'rc-space-relaxed',
};

const BLOCK_STYLE_CLASS_MAP: Record<HeadingStyleKey, string> = {
  normal: '',
  title: 'font-display text-3xl sm:text-4xl font-bold leading-tight mt-2 mb-2',
  subtitle: 'text-lg leading-relaxed text-[#615165] dark:text-[#DDD0D9] mb-2',
  h1: 'font-display text-2xl font-semibold leading-snug mt-3 mb-1.5',
  h2: 'font-display text-xl font-semibold leading-snug mt-2.5 mb-1',
  h3: 'font-display text-lg font-semibold leading-snug mt-2 mb-1',
};

const TEXT_COLOR_CLASS_MAP: Record<string, string> = {
  '#2C2A25': 'text-[#2C2A25] dark:text-[#EFE9DC]',
  '#665E52': 'text-[#665E52] dark:text-[#B6AD9E]',
  '#C86D3B': 'text-[#C86D3B] dark:text-[#E09F5A]',
  '#5C7356': 'text-[#5C7356] dark:text-[#7FA17E]',
  '#7FA17E': 'text-[#5C7356] dark:text-[#7FA17E]',
  '#9A6520': 'text-[#9A6520] dark:text-[#E0A458]',
  '#B0413E': 'text-[#B0413E] dark:text-[#E89B8D]',
  '#4338CA': 'text-[#4338CA] dark:text-[#A5B4FC]',
  '#EFE9DC': 'text-[#EFE9DC]',
};

const HIGHLIGHT_COLOR_CLASS_MAP: Record<string, string> = {
  '#FDE68A': 'bg-[#FDE68A] text-[#2C2A25] rounded-xs px-0.5',
  '#FED7AA': 'bg-[#FED7AA] text-[#2C2A25] rounded-xs px-0.5',
  '#BAE6FD': 'bg-[#BAE6FD] text-[#1C2723] rounded-xs px-0.5',
  '#BBF7D0': 'bg-[#BBF7D0] text-[#1C2723] rounded-xs px-0.5',
  '#FBCFE8': 'bg-[#FBCFE8] text-[#2C2A25] rounded-xs px-0.5',
  '#DDD6FE': 'bg-[#DDD6FE] text-[#1C2723] rounded-xs px-0.5',
  '#E2E8F0': 'bg-[#E2E8F0] text-[#1C2723] rounded-xs px-0.5',
};

function renderRuns(runs: RichTextRun[]): React.ReactNode {
  return runs.map((run, rIdx) => {
    let node: React.ReactNode = run.text;
    if (run.bold) node = <strong>{node}</strong>;
    if (run.italic) node = <em>{node}</em>;
    if (run.underline && !run.linkHref) node = <u>{node}</u>;
    if (run.strike) node = <s>{node}</s>;

    const safeColor = run.color ? sanitizeCssColor(run.color) : null;
    const safeBg = run.backgroundColor ? sanitizeCssColor(run.backgroundColor) : null;
    const colorCls = safeColor ? TEXT_COLOR_CLASS_MAP[safeColor] || '' : '';
    const bgCls = safeBg ? HIGHLIGHT_COLOR_CLASS_MAP[safeBg] || '' : '';

    const runClasses = [
      run.fontKey ? FONT_CLASS_MAP[run.fontKey] : '',
      run.fontSizePx ? SIZE_CLASS_MAP[run.fontSizePx] || '' : '',
      colorCls,
      bgCls,
    ]
      .filter(Boolean)
      .join(' ');

    const inlineFallbackStyle: React.CSSProperties | undefined =
      (safeColor && !colorCls) || (safeBg && !bgCls)
        ? {
            ...(safeColor && !colorCls ? { color: safeColor } : {}),
            ...(safeBg && !bgCls ? { backgroundColor: safeBg, borderRadius: '2px' } : {}),
          }
        : undefined;

    if (runClasses || inlineFallbackStyle) {
      node = (
        <span className={runClasses || undefined} style={inlineFallbackStyle}>
          {node}
        </span>
      );
    }

    const safeHref = run.linkHref ? sanitizeLinkHref(run.linkHref) : null;
    if (safeHref) {
      return (
        <a
          key={rIdx}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#8E3E4B] dark:text-[#FDADB3] underline underline-offset-3 hover:opacity-85 [overflow-wrap:anywhere]"
        >
          {node}
        </a>
      );
    }

    return <React.Fragment key={rIdx}>{node}</React.Fragment>;
  });
}

function hasVisibleBlocksContent(blocks: RichContentBlock[]): boolean {
  return blocks.some((b) => {
    if (b.kind === 'image') return true;
    if (b.kind === 'templateSection') return hasVisibleBlocksContent(b.blocks);
    return b.runs.some((r) => r.text.replace(/\s+/g, '').length > 0);
  });
}

function renderRichBlocks(blocks: RichContentBlock[], keyPrefix: string): React.ReactNode {
  return blocks.map((block, bIdx) => {
    const key = `${keyPrefix}-${bIdx}`;

    if (block.kind === 'templateSection') {
      const headingText = block.sectionNumber
        ? `${block.sectionNumber}. ${block.sectionLabel}`
        : block.sectionLabel;
      return (
        <section
          key={key}
          className="my-4 rounded-2xl bg-[#FAF1F2]/90 dark:bg-[#3F3242]/80 border border-[#EAD2D6] dark:border-[#614F66] p-3.5 sm:p-5 space-y-3 min-w-0 max-w-full"
        >
          <div className="space-y-1 min-w-0">
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4] leading-snug break-words">
              {headingText}
            </h3>
            {block.sectionHint && (
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed break-words">
                {block.sectionHint}
              </p>
            )}
          </div>
          <div className="rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6]/90 dark:border-[#614F66] px-3.5 py-3 space-y-2.5 min-w-0 max-w-full">
            {hasVisibleBlocksContent(block.blocks) ? (
              renderRichBlocks(block.blocks, key)
            ) : (
              <p className="text-xs italic text-[#615165] dark:text-[#DDD0D9]">(Belum diisi)</p>
            )}
          </div>
        </section>
      );
    }

    if (block.kind === 'image') {
      return (
        <figure key={key} className={`my-4 flex flex-col ${IMG_ALIGN_CLASS_MAP[block.align]}`}>
          <img
            src={block.src}
            alt={block.alt}
            loading="lazy"
            className={`max-w-full ${IMG_WIDTH_CLASS_MAP[block.widthPercent]} h-auto rounded-2xl border border-[#EAD2D6]/85 dark:border-[#614F66] shadow-xs`}
          />
          {block.alt && (
            <figcaption className="mt-1.5 text-[11px] italic text-[#615165] dark:text-[#DDD0D9] max-w-full break-words">
              {block.alt}
            </figcaption>
          )}
        </figure>
      );
    }

    if (block.kind === 'listItem') {
      const indentCls = INDENT_CLASS_MAP[block.indent] || '';
      const lhCls = block.lineHeight ? LINE_HEIGHT_CLASS_MAP[block.lineHeight] : '';
      const alignCls = ALIGN_CLASS_MAP[block.align];
      return (
        <div
          key={key}
          className={`flex items-start gap-2.5 pl-2 break-words ${indentCls} ${lhCls} ${alignCls}`}
        >
          {block.listType === 'task' ? (
            <span
              aria-label={block.checked ? 'Selesai' : 'Belum selesai'}
              className={`mt-1.5 w-4 h-4 rounded-sm border flex items-center justify-center text-[10px] font-bold shrink-0 ${
                block.checked
                  ? 'bg-[#3F3242] dark:bg-[#FDADB3] border-transparent text-[#FAF1F2] dark:text-[#3F3242]'
                  : 'border-[#857389] dark:border-[#B7A4B3]'
              }`}
            >
              {block.checked ? '✓' : ''}
            </span>
          ) : block.listType === 'ordered' ? (
            <span className="font-mono-nums font-medium text-[#615165] dark:text-[#DDD0D9] min-w-[1.4em] shrink-0">
              {block.orderNumber || 1}.
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="mt-[0.65em] w-1.5 h-1.5 rounded-full bg-[#3F3242] dark:bg-[#F9F2F4] shrink-0"
            />
          )}
          <div
            className={`flex-1 min-w-0 ${
              block.listType === 'task' && block.checked ? 'line-through opacity-75' : ''
            }`}
          >
            {block.runs.length > 0 ? renderRuns(block.runs) : '\u00A0'}
          </div>
        </div>
      );
    }

    if (block.runs.length === 0) {
      return <div key={key} className="h-3" aria-hidden="true" />;
    }

    const blockClasses = [
      ALIGN_CLASS_MAP[block.align],
      INDENT_CLASS_MAP[block.indent] || '',
      block.lineHeight ? LINE_HEIGHT_CLASS_MAP[block.lineHeight] : '',
      block.paragraphSpace ? PARAGRAPH_SPACE_CLASS_MAP[block.paragraphSpace] : '',
      BLOCK_STYLE_CLASS_MAP[block.blockStyle] || '',
      'break-words',
    ]
      .filter(Boolean)
      .join(' ');

    const contentNodes = renderRuns(block.runs);

    if (block.blockStyle === 'title' || block.blockStyle === 'h1') {
      return (
        <h1 key={key} className={blockClasses}>
          {contentNodes}
        </h1>
      );
    }
    if (block.blockStyle === 'h2') {
      return (
        <h2 key={key} className={blockClasses}>
          {contentNodes}
        </h2>
      );
    }
    if (block.blockStyle === 'h3') {
      return (
        <h3 key={key} className={blockClasses}>
          {contentNodes}
        </h3>
      );
    }

    return (
      <p key={key} className={blockClasses}>
        {contentNodes}
      </p>
    );
  });
}

/**
 * Renders sanitized rich HTML (headings, paragraphs, lists, checklists, links, colors, images, template sections)
 * as pure React JSX elements without dangerouslySetInnerHTML.
 */
export const RichContentViewer: React.FC<RichContentViewerProps> = ({
  content,
  defaultFont = 'sans',
  defaultFontSize = 16,
  emptyText = '(Kosong)',
  className = '',
}) => {
  const blocks = useMemo(() => parseRichContentBlocks(content), [content]);

  if (blocks.length === 0) {
    return (
      <p className="text-sm italic text-[#615165] dark:text-[#DDD0D9]">{emptyText}</p>
    );
  }

  return (
    <div
      className={`space-y-3 min-w-0 w-full max-w-full leading-[1.85] text-[#3F3242] dark:text-[#F9F2F4] ${FONT_CLASS_MAP[defaultFont]} ${SIZE_CLASS_MAP[defaultFontSize] || 'rc-size-16'} ${className}`}
    >
      {renderRichBlocks(blocks, 'b')}
    </div>
  );
};
