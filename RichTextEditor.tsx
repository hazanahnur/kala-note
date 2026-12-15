import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { closeHistory, isHistoryTransaction, redoDepth, undoDepth } from '@tiptap/pm/history';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  TextStyle,
} from '@tiptap/extension-text-style';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  Baseline,
  Bold,
  ChevronDown,
  ChevronUp,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  MessageSquarePlus,
  Minus,
  Plus,
  Redo2,
  RemoveFormatting,
  Replace,
  Search,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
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
import {
  ALLOWED_EDITOR_SIZES,
  ALLOWED_INLINE_FONT_SIZES,
  EDITOR_FONT_OPTIONS,
  HEADING_STYLE_OPTIONS,
  HIGHLIGHT_COLOR_PRESETS,
  LINE_HEIGHT_OPTIONS,
  MAX_WRITING_HTML_CHARS,
  PARAGRAPH_SPACE_OPTIONS,
  TEXT_COLOR_PRESETS,
  ensureEditorHtml,
  getCssFontFamily,
  normalizeEditorFont,
  normalizeEditorFontSize,
  normalizeIndentLevel,
  normalizeInlineFontSize,
  normalizeLineHeight,
  normalizeParagraphSpace,
  sanitizeCssColor,
  sanitizeLinkHref,
  sanitizeRichHtml,
  hasTemplateSections,
} from '../utils/richText';
import { InsertImageModal } from './InsertImageModal';
import { InsertLinkModal } from './InsertLinkModal';
import { RichImageExtension } from './RichImageNodeView';
import { TemplateSectionExtension } from './TemplateSectionNodeView';

interface RichTextEditorProps {
  writingId: string;
  content: string;
  defaultFont: EditorFontKey;
  defaultFontSize: EditorFontSize;
  restoreNonce?: number;
  placeholder?: string;
  paperTopContent?: React.ReactNode;
  paperBottomContent?: React.ReactNode;
  onChangeHtml: (html: string) => void;
  onChangeDefaultFont: (font: EditorFontKey) => void;
  onChangeDefaultFontSize: (size: EditorFontSize) => void;
  onFocusNotesPanel?: () => void;
}

interface FindMatchRange {
  from: number;
  to: number;
}

interface FindHighlightState {
  query: string;
  matchCase: boolean;
  activeIndex: number;
}

const FIND_HIGHLIGHT_PLUGIN_KEY = new PluginKey<FindHighlightState>('rcFindHighlight');

function findMatchesInDoc(
  doc: ProseMirrorNode,
  rawQuery: string,
  matchCase: boolean
): FindMatchRange[] {
  const query = rawQuery;
  if (!query) return [];
  const needle = matchCase ? query : query.toLowerCase();
  const matches: FindMatchRange[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;

    const segments: Array<{ text: string; positions: number[] }> = [
      { text: '', positions: [] },
    ];

    node.descendants((child, relPos) => {
      if (child.isText && child.text) {
        const current = segments[segments.length - 1];
        const absStart = pos + 1 + relPos;
        for (let i = 0; i < child.text.length; i += 1) {
          current.text += child.text[i];
          current.positions.push(absStart + i);
        }
        return false;
      }
      if (!child.isText && child.isLeaf) {
        if (segments[segments.length - 1].text.length > 0) {
          segments.push({ text: '', positions: [] });
        }
      }
      return true;
    });

    for (const seg of segments) {
      if (!seg.text) continue;
      const haystack = matchCase ? seg.text : seg.text.toLowerCase();
      let startIdx = 0;
      while (startIdx <= haystack.length - needle.length) {
        const hitIdx = haystack.indexOf(needle, startIdx);
        if (hitIdx === -1) break;
        const endIdx = hitIdx + needle.length - 1;
        if (hitIdx < seg.positions.length && endIdx < seg.positions.length) {
          matches.push({
            from: seg.positions[hitIdx],
            to: seg.positions[endIdx] + 1,
          });
        }
        startIdx = hitIdx + Math.max(1, needle.length);
      }
    }

    return false;
  });

  return matches;
}

const FindHighlightExtension = Extension.create({
  name: 'rcFindHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin<FindHighlightState>({
        key: FIND_HIGHLIGHT_PLUGIN_KEY,
        state: {
          init: () => ({ query: '', matchCase: false, activeIndex: 0 }),
          apply: (tr, prev) => {
            const meta = tr.getMeta(FIND_HIGHLIGHT_PLUGIN_KEY) as
              | Partial<FindHighlightState>
              | undefined;
            if (!meta) return prev;
            return {
              query: meta.query !== undefined ? meta.query : prev.query,
              matchCase: meta.matchCase !== undefined ? meta.matchCase : prev.matchCase,
              activeIndex: meta.activeIndex !== undefined ? meta.activeIndex : prev.activeIndex,
            };
          },
        },
        props: {
          decorations(state) {
            const pluginState = FIND_HIGHLIGHT_PLUGIN_KEY.getState(state);
            if (!pluginState || !pluginState.query) return DecorationSet.empty;
            const matches = findMatchesInDoc(
              state.doc,
              pluginState.query,
              pluginState.matchCase
            );
            if (matches.length === 0) return DecorationSet.empty;
            const clampedActive =
              ((pluginState.activeIndex % matches.length) + matches.length) % matches.length;
            const decorations = matches.map((m, idx) =>
              Decoration.inline(m.from, m.to, {
                class: idx === clampedActive ? 'rc-find-match-active' : 'rc-find-match',
              })
            );
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

const HistoryStepBoundaryExtension = Extension.create({
  name: 'rcHistoryStepBoundary',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(transactions, _oldState, newState) {
          const docChanged = transactions.some((tr) => tr.docChanged);
          if (!docChanged) return null;

          const skipHistory = transactions.some(
            (tr) => isHistoryTransaction(tr) || tr.getMeta('addToHistory') === false
          );
          if (skipHistory) return null;

          let shouldCloseGroup = false;
          for (const tr of transactions) {
            if (!tr.docChanged) continue;
            for (const step of tr.steps) {
              const json = step.toJSON() as {
                stepType?: string;
                from?: number;
                to?: number;
                slice?: {
                  content?: Array<{
                    type?: string;
                    text?: string;
                    content?: unknown[];
                  }>;
                };
              };
              if (json.stepType !== 'replace') {
                shouldCloseGroup = true;
                break;
              }
              const fromPos = typeof json.from === 'number' ? json.from : 0;
              const toPos = typeof json.to === 'number' ? json.to : 0;
              if (toPos - fromPos > 1) {
                shouldCloseGroup = true;
                break;
              }
              const sliceNodes = json.slice?.content;
              if (Array.isArray(sliceNodes)) {
                if (sliceNodes.length > 1) {
                  shouldCloseGroup = true;
                  break;
                }
                for (const node of sliceNodes) {
                  if (node.type !== 'text') {
                    shouldCloseGroup = true;
                    break;
                  }
                  const text = node.text || '';
                  if (text.length > 1 || /\s/.test(text)) {
                    shouldCloseGroup = true;
                    break;
                  }
                }
              }
              if (shouldCloseGroup) break;
            }
            if (shouldCloseGroup) break;
          }

          return shouldCloseGroup ? closeHistory(newState.tr) : null;
        },
      }),
    ];
  },
});

type ToolbarPopover = 'align' | 'lineHeight' | 'textColor' | 'highlight' | 'fontSize' | null;

const FONT_CLASS_MAP: Record<EditorFontKey, string> = {
  sans: 'rc-font-sans',
  serif: 'rc-font-serif',
  mono: 'rc-font-mono',
};

const SIZE_CLASS_MAP: Record<EditorFontSize, string> = {
  14: 'rc-size-14',
  16: 'rc-size-16',
  18: 'rc-size-18',
  22: 'rc-size-22',
  26: 'rc-size-26',
};

const SWATCH_BG_CLASS_MAP: Record<string, string> = {
  '#2C2A25': 'bg-[#2C2A25]',
  '#665E52': 'bg-[#665E52]',
  '#C86D3B': 'bg-[#C86D3B]',
  '#5C7356': 'bg-[#5C7356]',
  '#7FA17E': 'bg-[#7FA17E]',
  '#9A6520': 'bg-[#9A6520]',
  '#B0413E': 'bg-[#B0413E]',
  '#4338CA': 'bg-[#4338CA]',
  '#EFE9DC': 'bg-[#EFE9DC]',
  '#FDE68A': 'bg-[#FDE68A]',
  '#FED7AA': 'bg-[#FED7AA]',
  '#BAE6FD': 'bg-[#BAE6FD]',
  '#BBF7D0': 'bg-[#BBF7D0]',
  '#FBCFE8': 'bg-[#FBCFE8]',
  '#DDD6FE': 'bg-[#DDD6FE]',
  '#E2E8F0': 'bg-[#E2E8F0]',
};

const BlockFormatExtension = Extension.create({
  name: 'rcBlockFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          docRole: {
            default: null,
            parseHTML: (el) => {
              const role = el.getAttribute('data-role');
              return role === 'title' || role === 'subtitle' ? role : null;
            },
            renderHTML: (attrs) => (attrs.docRole ? { 'data-role': attrs.docRole } : {}),
          },
          lineHeight: {
            default: null,
            parseHTML: (el) =>
              normalizeLineHeight(el.getAttribute('data-line-height') || el.style?.lineHeight) || null,
            renderHTML: (attrs) =>
              attrs.lineHeight
                ? {
                    'data-line-height': attrs.lineHeight,
                    style: `line-height: ${attrs.lineHeight}`,
                  }
                : {},
          },
          paragraphSpace: {
            default: null,
            parseHTML: (el) =>
              normalizeParagraphSpace(
                el.getAttribute('data-space') || el.style?.marginBottom
              ) || null,
            renderHTML: (attrs) => {
              const space = normalizeParagraphSpace(attrs.paragraphSpace);
              if (!space || space === 'normal') return {};
              return {
                'data-space': space,
                style: `margin-bottom: ${space === 'compact' ? '0.35em' : '1.55em'}`,
              };
            },
          },
          indent: {
            default: 0,
            parseHTML: (el) =>
              normalizeIndentLevel(el.getAttribute('data-indent') || el.style?.marginLeft),
            renderHTML: (attrs) => {
              const level = normalizeIndentLevel(attrs.indent);
              if (level <= 0) return {};
              return {
                'data-indent': String(level),
                style: `margin-left: ${level * 28}px`,
              };
            },
          },
        },
      },
    ];
  },
});

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  writingId,
  content,
  defaultFont,
  defaultFontSize,
  restoreNonce = 0,
  placeholder = 'Mulai tulis kalimat pertamamu di sini. Tidak perlu sempurna pada percobaan pertama...',
  paperTopContent,
  paperBottomContent,
  onChangeHtml,
  onChangeDefaultFont,
  onChangeDefaultFontSize,
  onFocusNotesPanel,
}) => {
  const [toolbarTick, setToolbarTick] = useState(0);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<ToolbarPopover>(null);

  // Find & Replace state
  const [findOpen, setFindOpen] = useState(false);
  const [showReplaceRow, setShowReplaceRow] = useState(true);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findMatchCase, setFindMatchCase] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const lastLoadedRef = useRef<{ writingId: string; restoreNonce: number }>({
    writingId,
    restoreNonce,
  });
  const onChangeHtmlRef = useRef(onChangeHtml);
  onChangeHtmlRef.current = onChangeHtml;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: {},
        orderedList: {},
        listItem: {},
        listKeymap: {},
        link: {
          openOnClick: false,
          autolink: false,
          linkOnPaste: true,
          defaultProtocol: 'https',
          HTMLAttributes: {
            rel: 'noopener noreferrer',
            target: '_blank',
          },
          isAllowedUri: (url) => Boolean(sanitizeLinkHref(url)),
        },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        undoRedo: {
          depth: 250,
          newGroupDelay: 250,
        },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      BackgroundColor,
      TextAlign.configure({
        types: ['paragraph', 'heading'],
        alignments: ['left', 'center', 'right', 'justify'],
        defaultAlignment: 'left',
      }),
      BlockFormatExtension,
      RichImageExtension,
      TemplateSectionExtension,
      FindHighlightExtension,
      HistoryStepBoundaryExtension,
    ],
    content: ensureEditorHtml(content),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Lembar isi tulisan',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const sanitized = sanitizeRichHtml(ed.getHTML());
      onChangeHtmlRef.current(sanitized);
      setToolbarTick((t) => t + 1);
    },
    onSelectionUpdate: () => {
      setToolbarTick((t) => t + 1);
    },
    onTransaction: () => {
      setToolbarTick((t) => t + 1);
    },
  });

  // Synchronize editor document only when switching writings or restoring a version while mounted
  useEffect(() => {
    if (!editor) return;
    if (
      lastLoadedRef.current.writingId !== writingId ||
      lastLoadedRef.current.restoreNonce !== restoreNonce
    ) {
      lastLoadedRef.current = { writingId, restoreNonce };
      const targetHtml = ensureEditorHtml(content);
      editor.commands.setContent(targetHtml, { emitUpdate: false });
      setOpenPopover(null);
      setToolbarTick((t) => t + 1);
    }
  }, [editor, writingId, restoreNonce, content]);

  const openFindBar = useCallback(
    (withReplace = true) => {
      setOpenPopover(null);
      setFindOpen(true);
      setShowReplaceRow(withReplace);
      if (editor) {
        const sel = editor.state.selection;
        if (!sel.empty) {
          const selected = editor.state.doc.textBetween(sel.from, sel.to, ' ').trim();
          if (selected && selected.length <= 120 && !selected.includes('\n')) {
            setFindQuery(selected);
            setActiveMatchIdx(0);
          }
        }
      }
      window.setTimeout(() => {
        findInputRef.current?.focus();
        findInputRef.current?.select();
      }, 20);
    },
    [editor]
  );

  // Close popovers on outside click or Escape; cancel Paint Format on Escape; Ctrl/Cmd+F/H shortcuts
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'f' || lower === 'h') {
          const target = e.target as Node | null;
          const insideEditor =
            editorRootRef.current && target && editorRootRef.current.contains(target);
          if (insideEditor || document.activeElement?.closest('.rc-tiptap-content')) {
            e.preventDefault();
            openFindBar(true);
            return;
          }
        }
      }
      if (e.key === 'Escape') {
        setOpenPopover(null);
        if (findOpen) {
          setFindOpen(false);
          editor?.commands.focus();
        }
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [editor, findOpen, openFindBar]);

  const findMatches = useMemo(() => {
    if (!editor || !findOpen || !findQuery) return [] as FindMatchRange[];
    return findMatchesInDoc(editor.state.doc, findQuery, findMatchCase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, findOpen, findQuery, findMatchCase, toolbarTick]);

  const normalizedMatchIdx =
    findMatches.length > 0
      ? ((activeMatchIdx % findMatches.length) + findMatches.length) % findMatches.length
      : 0;

  // Sync FindHighlightExtension decorations without altering document HTML
  useEffect(() => {
    if (!editor) return;
    const tr = editor.state.tr
      .setMeta(FIND_HIGHLIGHT_PLUGIN_KEY, {
        query: findOpen ? findQuery : '',
        matchCase: findMatchCase,
        activeIndex: normalizedMatchIdx,
      })
      .setMeta('addToHistory', false);
    editor.view.dispatch(tr);
  }, [editor, findOpen, findQuery, findMatchCase, normalizedMatchIdx]);

  const textStyleAttrs = editor ? editor.getAttributes('textStyle') : {};
  const headingAttrs = editor ? editor.getAttributes('heading') : {};
  const paragraphAttrs = editor ? editor.getAttributes('paragraph') : {};

  const activeFont: EditorFontKey = textStyleAttrs.fontFamily
    ? normalizeEditorFont(textStyleAttrs.fontFamily, defaultFont)
    : defaultFont;

  const activeInlineFontSize: number = textStyleAttrs.fontSize
    ? normalizeInlineFontSize(textStyleAttrs.fontSize, defaultFontSize) || defaultFontSize
    : defaultFontSize;

  const activeTextColor = sanitizeCssColor(textStyleAttrs.color);
  const activeHighlightColor = sanitizeCssColor(textStyleAttrs.backgroundColor);
  const activeLinkHref = editor ? (editor.getAttributes('link').href as string | undefined) : undefined;

  const activeHeadingStyle: HeadingStyleKey = editor
    ? editor.isActive('heading', { level: 1 })
      ? headingAttrs.docRole === 'title'
        ? 'title'
        : 'h1'
      : editor.isActive('heading', { level: 2 })
        ? 'h2'
        : editor.isActive('heading', { level: 3 })
          ? 'h3'
          : paragraphAttrs.docRole === 'subtitle'
            ? 'subtitle'
            : 'normal'
    : 'normal';

  const activeBlockAttrs = editor?.isActive('heading') ? headingAttrs : paragraphAttrs;
  const activeLineHeight: LineHeightKey | null = normalizeLineHeight(activeBlockAttrs.lineHeight) || null;
  const activeParagraphSpace: ParagraphSpaceKey =
    normalizeParagraphSpace(activeBlockAttrs.paragraphSpace) || 'normal';
  const activeIndent: IndentLevel = normalizeIndentLevel(activeBlockAttrs.indent);

  const isBold = editor ? editor.isActive('bold') : false;
  const isItalic = editor ? editor.isActive('italic') : false;
  const isUnderline = editor ? editor.isActive('underline') : false;
  const isStrike = editor ? editor.isActive('strike') : false;
  const isBulletList = editor ? editor.isActive('bulletList') : false;
  const isOrderedList = editor ? editor.isActive('orderedList') : false;
  const isTaskList = editor ? editor.isActive('taskList') : false;
  const isInLink = editor ? editor.isActive('link') : false;

  const activeAlign: TextAlignKey = editor
    ? editor.isActive({ textAlign: 'center' })
      ? 'center'
      : editor.isActive({ textAlign: 'right' })
        ? 'right'
        : editor.isActive({ textAlign: 'justify' })
          ? 'justify'
          : 'left'
    : 'left';

  let hasSectionNodes = false;
  if (editor) {
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'templateSection') {
        hasSectionNodes = true;
        return false;
      }
      return true;
    });
  }
  const isEditorEmpty =
    (editor ? editor.isEmpty : !content.trim()) &&
    !hasSectionNodes &&
    !hasTemplateSections(content);

  function applyHeadingStyle(styleKey: HeadingStyleKey) {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (styleKey === 'normal') {
      chain.setParagraph().updateAttributes('paragraph', { docRole: null }).run();
    } else if (styleKey === 'subtitle') {
      chain.setParagraph().updateAttributes('paragraph', { docRole: 'subtitle' }).run();
    } else if (styleKey === 'title') {
      chain.setHeading({ level: 1 }).updateAttributes('heading', { docRole: 'title' }).run();
    } else if (styleKey === 'h1') {
      chain.setHeading({ level: 1 }).updateAttributes('heading', { docRole: null }).run();
    } else if (styleKey === 'h2') {
      chain.setHeading({ level: 2 }).updateAttributes('heading', { docRole: null }).run();
    } else {
      chain.setHeading({ level: 3 }).updateAttributes('heading', { docRole: null }).run();
    }
  }

  function handleFontSelect(nextFont: EditorFontKey) {
    if (!editor) {
      onChangeDefaultFont(nextFont);
      return;
    }

    const { from, to, empty } = editor.state.selection;
    const docSize = editor.state.doc.content.size;
    const selectsAll = !empty && from <= 1 && to >= Math.max(1, docSize - 1);

    if (empty) {
      if (textStyleAttrs.fontFamily) {
        editor.chain().focus().setFontFamily(getCssFontFamily(nextFont)).run();
      } else {
        onChangeDefaultFont(nextFont);
        editor.commands.focus();
      }
      return;
    }

    if (selectsAll) {
      onChangeDefaultFont(nextFont);
      editor.chain().focus().unsetFontFamily().run();
      return;
    }

    editor.chain().focus().setFontFamily(getCssFontFamily(nextFont)).run();
  }

  function handleFontSizeSelect(nextSize: InlineFontSizePx) {
    setOpenPopover(null);
    const isDocumentAllowedSize = (ALLOWED_EDITOR_SIZES as readonly number[]).includes(nextSize);
    if (!editor) {
      if (isDocumentAllowedSize) {
        onChangeDefaultFontSize(nextSize as EditorFontSize);
      }
      return;
    }

    const { from, to, empty } = editor.state.selection;
    const docSize = editor.state.doc.content.size;
    const selectsAll = !empty && from <= 1 && to >= Math.max(1, docSize - 1);

    if (empty) {
      if (textStyleAttrs.fontSize || !isDocumentAllowedSize) {
        editor.chain().focus().setFontSize(`${nextSize}px`).run();
      } else {
        onChangeDefaultFontSize(nextSize as EditorFontSize);
        editor.commands.focus();
      }
      return;
    }

    if (selectsAll && isDocumentAllowedSize) {
      onChangeDefaultFontSize(nextSize as EditorFontSize);
      editor.chain().focus().unsetFontSize().run();
      return;
    }

    editor.chain().focus().setFontSize(`${nextSize}px`).run();
  }

  function stepFontSize(direction: -1 | 1) {
    const sizes = ALLOWED_INLINE_FONT_SIZES;
    let idx = sizes.findIndex((s) => s >= activeInlineFontSize);
    if (idx === -1) idx = sizes.length - 1;
    if (direction === -1) {
      const nextIdx = sizes[idx] > activeInlineFontSize ? Math.max(0, idx - 1) : Math.max(0, idx - 1);
      handleFontSizeSelect(sizes[nextIdx]);
    } else {
      const nextIdx = sizes[idx] > activeInlineFontSize ? idx : Math.min(sizes.length - 1, idx + 1);
      handleFontSizeSelect(sizes[nextIdx]);
    }
  }

  function handleLineHeightSelect(lh: LineHeightKey | null) {
    setOpenPopover(null);
    if (!editor) return;
    const targetType = editor.isActive('heading') ? 'heading' : 'paragraph';
    editor.chain().focus().updateAttributes(targetType, { lineHeight: lh }).run();
  }

  function handleParagraphSpaceSelect(space: ParagraphSpaceKey) {
    setOpenPopover(null);
    if (!editor) return;
    const targetType = editor.isActive('heading') ? 'heading' : 'paragraph';
    editor
      .chain()
      .focus()
      .updateAttributes(targetType, {
        paragraphSpace: space === 'normal' ? null : space,
      })
      .run();
  }

  function scrollMatchIntoView(index: number, list: FindMatchRange[]) {
    if (!editor || list.length === 0) return;
    const clamped = ((index % list.length) + list.length) % list.length;
    const target = list[clamped];
    setActiveMatchIdx(clamped);
    try {
      const domAt = editor.view.domAtPos(target.from);
      const node = domAt.node;
      const el =
        node.nodeType === Node.ELEMENT_NODE
          ? (node as HTMLElement)
          : node.parentElement;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      // ignore if DOM mapping unavailable
    }
  }

  function handleStepMatch(delta: -1 | 1) {
    if (findMatches.length === 0) return;
    scrollMatchIntoView(normalizedMatchIdx + delta, findMatches);
  }

  function handleReplaceCurrent() {
    if (!editor || findMatches.length === 0) return;
    const target = findMatches[normalizedMatchIdx];
    const tr = editor.state.tr.insertText(replaceQuery, target.from, target.to);
    editor.view.dispatch(tr);
    editor.commands.focus();
  }

  function handleReplaceAll() {
    if (!editor || findMatches.length === 0) return;
    let tr = editor.state.tr;
    for (let i = findMatches.length - 1; i >= 0; i -= 1) {
      const m = findMatches[i];
      tr = tr.insertText(replaceQuery, m.from, m.to);
    }
    editor.view.dispatch(tr);
    setActiveMatchIdx(0);
    editor.commands.focus();
  }

  function handleIndentChange(delta: -1 | 1) {
    if (!editor) return;
    if (editor.isActive('taskItem')) {
      if (delta > 0) editor.chain().focus().sinkListItem('taskItem').run();
      else editor.chain().focus().liftListItem('taskItem').run();
      return;
    }
    if (editor.isActive('listItem')) {
      if (delta > 0) editor.chain().focus().sinkListItem('listItem').run();
      else editor.chain().focus().liftListItem('listItem').run();
      return;
    }
    const targetType = editor.isActive('heading') ? 'heading' : 'paragraph';
    const nextLevel = Math.max(0, Math.min(5, activeIndent + delta)) as IndentLevel;
    editor.chain().focus().updateAttributes(targetType, { indent: nextLevel }).run();
  }

  function handleClearFormatting() {
    setOpenPopover(null);
    if (!editor) return;
    editor
      .chain()
      .focus()
      .unsetAllMarks()
      .clearNodes()
      .updateAttributes('paragraph', {
        docRole: null,
        lineHeight: null,
        paragraphSpace: null,
        indent: 0,
      })
      .run();
  }

  function openInsertLinkDialog() {
    setOpenPopover(null);
    setLinkModalOpen(true);
  }

  const selectionState = editor?.state.selection;
  const canUndo = Boolean(editor && undoDepth(editor.state) > 0);
  const canRedo = Boolean(editor && redoDepth(editor.state) > 0);
  const hasTextSelection = Boolean(selectionState && !selectionState.empty);
  const selectedTextPreview =
    editor && selectionState && !selectionState.empty
      ? editor.state.doc.textBetween(selectionState.from, selectionState.to, ' ').slice(0, 120)
      : '';

  const baseToolBtn =
    'tactile-btn h-9 w-9 rounded-lg border flex items-center justify-center transition-colors shrink-0';
  const activeToolBtn =
    'bg-[#3F3242] dark:bg-[#FDADB3] border-[#3F3242] dark:border-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] shadow-xs font-semibold';
  const inactiveToolBtn =
    'bg-[#FFF9FA] dark:bg-[#4B3C4F] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#FAF1F2] dark:hover:bg-[#56455A]';
  const dividerCls = 'h-5 w-px bg-[#D68A96]/70 dark:bg-[#614F66] mx-1 shrink-0';

  const AlignIcon =
    activeAlign === 'center'
      ? AlignCenter
      : activeAlign === 'right'
        ? AlignRight
        : activeAlign === 'justify'
          ? AlignJustify
          : AlignLeft;

  const renderFontSizePopover = () => (
    <div className="rc-modal-panel paper-surface absolute left-2 right-2 mx-auto max-w-[240px] sm:left-44 sm:right-auto sm:mx-0 sm:w-44 top-full mt-1.5 z-50 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-2 grid grid-cols-5 sm:grid-cols-3 gap-1">
      {ALLOWED_INLINE_FONT_SIZES.map((sz) => (
        <button
          key={sz}
          type="button"
          onClick={() => handleFontSizeSelect(sz)}
          className={`h-8 rounded-lg text-xs font-mono-nums font-medium transition-colors ${
            activeInlineFontSize === sz
              ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] font-semibold'
              : 'text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
          }`}
        >
          {sz}
        </button>
      ))}
    </div>
  );

  const renderTextColorPopover = () => (
    <div className="rc-modal-panel paper-surface absolute left-2 right-2 mx-auto max-w-xs sm:left-3 sm:right-auto sm:mx-0 sm:w-56 top-full mt-1.5 z-50 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-3 space-y-2.5">
      <p className="text-[11px] font-semibold text-[#615165] dark:text-[#DDD0D9]">
        Warna Teks
      </p>
      <div className="grid grid-cols-5 gap-1.5">
        {TEXT_COLOR_PRESETS.filter((p) => p.value).map((preset) => (
          <button
            key={preset.value}
            type="button"
            title={preset.label}
            aria-label={preset.label}
            onClick={() => {
              editor?.chain().focus().setColor(preset.value).run();
              setOpenPopover(null);
            }}
            className={`w-9 h-9 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center transition-transform hover:scale-105 ${
              activeTextColor === preset.value
                ? 'ring-2 ring-[#FDADB3] dark:ring-[#FDADB3] border-transparent'
                : 'border-[#EAD2D6] dark:border-[#614F66]'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-md border border-black/15 ${
                SWATCH_BG_CLASS_MAP[preset.value] || ''
              }`}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          editor?.chain().focus().unsetColor().run();
          setOpenPopover(null);
        }}
        className="w-full h-9 rounded-lg border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
      >
        Kembalikan Warna Bawaan
      </button>
    </div>
  );

  const renderHighlightPopover = () => (
    <div className="rc-modal-panel paper-surface absolute left-2 right-2 mx-auto max-w-xs sm:left-16 sm:right-auto sm:mx-0 sm:w-52 top-full mt-1.5 z-50 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-3 space-y-2.5">
      <p className="text-[11px] font-semibold text-[#615165] dark:text-[#DDD0D9]">
        Warna Sorotan (Stabilo)
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {HIGHLIGHT_COLOR_PRESETS.filter((p) => p.value).map((preset) => (
          <button
            key={preset.value}
            type="button"
            title={preset.label}
            aria-label={preset.label}
            onClick={() => {
              editor?.chain().focus().setBackgroundColor(preset.value).run();
              setOpenPopover(null);
            }}
            className={`w-10 h-9 sm:w-9 sm:h-8 rounded-lg border flex items-center justify-center transition-transform hover:scale-105 ${
              activeHighlightColor === preset.value
                ? 'ring-2 ring-[#FDADB3] dark:ring-[#FDADB3] border-transparent'
                : 'border-[#EAD2D6] dark:border-[#614F66]'
            }`}
          >
            <span
              className={`w-6 h-5 rounded-md border border-black/10 ${
                SWATCH_BG_CLASS_MAP[preset.value] || ''
              }`}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          editor?.chain().focus().unsetBackgroundColor().run();
          setOpenPopover(null);
        }}
        className="w-full h-9 rounded-lg border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
      >
        Hapus Sorotan
      </button>
    </div>
  );

  const renderAlignPopover = () => (
    <div className="rc-modal-panel paper-surface absolute left-2 right-2 mx-auto max-w-[200px] sm:left-1/2 sm:-translate-x-1/2 sm:right-auto sm:mx-0 sm:w-auto top-full mt-1.5 z-50 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-1.5 flex items-center justify-center gap-1.5">
      {(
        [
          { key: 'left', label: 'Rata kiri', Icon: AlignLeft },
          { key: 'center', label: 'Rata tengah', Icon: AlignCenter },
          { key: 'right', label: 'Rata kanan', Icon: AlignRight },
          { key: 'justify', label: 'Rata kiri-kanan', Icon: AlignJustify },
        ] as const
      ).map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          title={label}
          aria-label={label}
          onClick={() => {
            editor?.chain().focus().setTextAlign(key).run();
            setOpenPopover(null);
          }}
          className={`${baseToolBtn} ${activeAlign === key ? activeToolBtn : inactiveToolBtn}`}
        >
          <Icon className="w-4 h-4" />
        </button>
      ))}
    </div>
  );

  const renderLineHeightPopover = () => (
    <div className="rc-modal-panel paper-surface absolute left-2 right-2 mx-auto max-w-xs sm:left-1/2 sm:-translate-x-1/2 sm:right-auto sm:mx-0 sm:w-56 top-full mt-1.5 z-50 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-2.5 space-y-2">
      <div className="space-y-0.5">
        <p className="px-2 py-0.5 text-[11px] font-semibold text-[#615165] dark:text-[#DDD0D9]">
          Spasi Baris
        </p>
        {LINE_HEIGHT_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => handleLineHeightSelect(opt.key)}
            className={`w-full h-9 px-2.5 rounded-lg text-left text-xs font-medium transition-colors ${
              activeLineHeight === opt.key
                ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] font-semibold'
                : 'text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
            }`}
          >
            Spasi {opt.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleLineHeightSelect(null)}
          className="w-full h-8 px-2.5 rounded-lg text-left text-xs text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
        >
          Bawaan kertas
        </button>
      </div>

      <div className="pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66] space-y-1.5">
        <p className="px-1 text-[11px] font-semibold text-[#615165] dark:text-[#DDD0D9]">
          Jarak Antar Paragraf
        </p>
        <div className="grid grid-cols-3 gap-1">
          {PARAGRAPH_SPACE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleParagraphSpaceSelect(opt.key)}
              className={`h-8 rounded-lg text-[11px] font-medium border transition-colors ${
                activeParagraphSpace === opt.key ? activeToolBtn : inactiveToolBtn
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div ref={editorRootRef} className="space-y-3 min-w-0 w-full max-w-full">
      {/* Sticky Compact Two-Row Formatting Ribbon (Zero Irregular Wrapping Across All Screens) */}
      <div className="rc-sticky-ribbon z-20 space-y-2 min-w-0 max-w-full">
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Alat pemformatan teks"
          className="relative rounded-2xl bg-[#F5E5E8]/95 dark:bg-[#342937]/95 backdrop-blur-md border border-[#EAD2D6] dark:border-[#614F66] shadow-sm px-2 sm:px-3 py-2 flex flex-col gap-1.5 min-w-0 w-full max-w-full box-border"
        >
          {/* Row 1: History + Typography (Style, Font, Size) + Search */}
          <div className="relative w-full min-w-0">
            <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 overflow-x-auto rc-scrollbar-hide pr-5 sm:pr-0 w-full min-w-0">
              {/* Undo / Redo */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Riwayat edit">
                <button
                  type="button"
                  disabled={!canUndo}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!editor) return;
                    editor.commands.undo();
                    if (!editor.isFocused) {
                      editor.view.focus();
                    }
                  }}
                  title="Urungkan (Ctrl+Z)"
                  aria-label="Urungkan"
                  className={`${baseToolBtn} ${inactiveToolBtn} disabled:opacity-40`}
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!editor) return;
                    editor.commands.redo();
                    if (!editor.isFocused) {
                      editor.view.focus();
                    }
                  }}
                  title="Ulangi (Ctrl+Y)"
                  aria-label="Ulangi"
                  className={`${baseToolBtn} ${inactiveToolBtn} disabled:opacity-40`}
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>

              <span className={dividerCls} aria-hidden="true" />

              {/* Style, Font Family & Size Stepper */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" role="group" aria-label="Gaya dan huruf">
                <select
                  aria-label="Gaya teks"
                  title="Gaya teks"
                  value={activeHeadingStyle}
                  onChange={(e) => applyHeadingStyle(e.target.value as HeadingStyleKey)}
                  className="h-9 px-2 sm:px-2.5 rounded-lg bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] w-[104px] sm:w-[122px] truncate shrink-0"
                >
                  {HEADING_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Jenis font"
                  title="Jenis font"
                  value={activeFont}
                  onChange={(e) => handleFontSelect(e.target.value as EditorFontKey)}
                  className="h-9 px-2 sm:px-2.5 rounded-lg bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] w-[90px] sm:w-[108px] truncate shrink-0"
                >
                  {EDITOR_FONT_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>

                {/* Font Size Stepper (- 16 +) */}
                <div className="h-9 flex items-center rounded-lg bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => stepFontSize(-1)}
                    disabled={activeInlineFontSize <= ALLOWED_INLINE_FONT_SIZES[0]}
                    title="Perkecil ukuran font"
                    aria-label="Perkecil ukuran font"
                    className="h-full w-7 flex items-center justify-center hover:bg-[#FAF1F2] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4] disabled:opacity-35"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(openPopover === 'fontSize' ? null : 'fontSize')}
                    title="Pilih ukuran font"
                    aria-label="Pilih ukuran font"
                    aria-expanded={openPopover === 'fontSize'}
                    className="h-full min-w-[30px] px-1.5 border-x border-[#EAD2D6] dark:border-[#614F66] text-xs font-mono-nums font-semibold text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#FAF1F2] dark:hover:bg-[#56455A]"
                  >
                    {activeInlineFontSize}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepFontSize(1)}
                    disabled={
                      activeInlineFontSize >=
                      ALLOWED_INLINE_FONT_SIZES[ALLOWED_INLINE_FONT_SIZES.length - 1]
                    }
                    title="Perbesar ukuran font"
                    aria-label="Perbesar ukuran font"
                    className="h-full w-7 flex items-center justify-center hover:bg-[#FAF1F2] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4] disabled:opacity-35"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <span className={`${dividerCls} sm:ml-auto`} aria-hidden="true" />

              {/* Find & Replace */}
              <button
                type="button"
                aria-pressed={findOpen}
                onClick={() => {
                  if (findOpen) {
                    setFindOpen(false);
                    editor?.commands.focus();
                  } else {
                    openFindBar(true);
                  }
                }}
                title="Cari & Ganti Teks (Ctrl+F)"
                aria-label="Cari dan ganti teks"
                className={`${baseToolBtn} ${findOpen ? activeToolBtn : inactiveToolBtn}`}
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            <span
              aria-hidden="true"
              className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-5 bg-gradient-to-l from-[#F5E5E8] dark:from-[#342937] to-transparent rounded-r-lg"
            />
          </div>

          {/* Row 2: Formatting, Alignment/Lists & Insert Tools (Single Clean Swipeable/Balanced Strip) */}
          <div className="relative w-full min-w-0 pt-1.5 border-t border-[#EAD2D6]/70 dark:border-[#614F66]/75">
            <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 overflow-x-auto rc-scrollbar-hide pr-6 lg:pr-0 w-full min-w-0">
              {/* Basic Formatting & Colors */}
              <div
                className="flex flex-nowrap items-center gap-1 shrink-0"
                role="group"
                aria-label="Format dasar dan warna"
              >
                <button
                  type="button"
                  aria-pressed={isBold}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  title="Tebal (Ctrl+B)"
                  aria-label="Tebal"
                  className={`${baseToolBtn} ${isBold ? activeToolBtn : inactiveToolBtn}`}
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-pressed={isItalic}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  title="Miring (Ctrl+I)"
                  aria-label="Miring"
                  className={`${baseToolBtn} ${isItalic ? activeToolBtn : inactiveToolBtn}`}
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-pressed={isUnderline}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleUnderline().run()}
                  title="Garis bawah (Ctrl+U)"
                  aria-label="Garis bawah"
                  className={`${baseToolBtn} ${isUnderline ? activeToolBtn : inactiveToolBtn}`}
                >
                  <UnderlineIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-pressed={isStrike}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleStrike().run()}
                  title="Coret"
                  aria-label="Coret"
                  className={`${baseToolBtn} ${isStrike ? activeToolBtn : inactiveToolBtn}`}
                >
                  <Strikethrough className="w-4 h-4" />
                </button>

                {/* Text Color Picker */}
                <button
                  type="button"
                  onClick={() => setOpenPopover(openPopover === 'textColor' ? null : 'textColor')}
                  title="Warna teks"
                  aria-label="Warna teks"
                  aria-expanded={openPopover === 'textColor'}
                  className={`${baseToolBtn} flex-col gap-[2px] ${
                    activeTextColor ? activeToolBtn : inactiveToolBtn
                  }`}
                >
                  <Baseline className="w-3.5 h-3.5" />
                  <span
                    className={`w-4 h-[3px] rounded-full ${
                      activeTextColor && SWATCH_BG_CLASS_MAP[activeTextColor]
                        ? SWATCH_BG_CLASS_MAP[activeTextColor]
                        : 'bg-[#FDADB3] dark:bg-[#FDADB3]'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {/* Highlight Color Picker */}
                <button
                  type="button"
                  onClick={() => setOpenPopover(openPopover === 'highlight' ? null : 'highlight')}
                  title="Warna sorotan / stabilo"
                  aria-label="Warna sorotan"
                  aria-expanded={openPopover === 'highlight'}
                  className={`${baseToolBtn} flex-col gap-[2px] ${
                    activeHighlightColor ? activeToolBtn : inactiveToolBtn
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span
                    className={`w-4 h-[3px] rounded-full ${
                      activeHighlightColor && SWATCH_BG_CLASS_MAP[activeHighlightColor]
                        ? SWATCH_BG_CLASS_MAP[activeHighlightColor]
                        : 'bg-[#FDE68A]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <span className={dividerCls} aria-hidden="true" />

              {/* Alignment, Spacing, Lists, Indent */}
              <div
                className="flex flex-nowrap items-center gap-1 shrink-0"
                role="group"
                aria-label="Paragraf dan daftar"
              >
                <button
                  type="button"
                  onClick={() => setOpenPopover(openPopover === 'align' ? null : 'align')}
                  title="Perataan paragraf"
                  aria-label="Perataan paragraf"
                  aria-expanded={openPopover === 'align'}
                  className={`tactile-btn h-9 px-2 rounded-lg border flex items-center justify-center gap-1 transition-colors shrink-0 ${
                    activeAlign !== 'left' ? activeToolBtn : inactiveToolBtn
                  }`}
                >
                  <AlignIcon className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setOpenPopover(openPopover === 'lineHeight' ? null : 'lineHeight')
                  }
                  title="Spasi baris & paragraf"
                  aria-label="Spasi baris dan paragraf"
                  aria-expanded={openPopover === 'lineHeight'}
                  className={`${baseToolBtn} ${
                    activeLineHeight || activeParagraphSpace !== 'normal'
                      ? activeToolBtn
                      : inactiveToolBtn
                  }`}
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-pressed={isBulletList}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleBulletList().run()}
                  title="Daftar poin"
                  aria-label="Daftar poin"
                  className={`${baseToolBtn} ${isBulletList ? activeToolBtn : inactiveToolBtn}`}
                >
                  <List className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-pressed={isOrderedList}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                  title="Daftar bernomor"
                  aria-label="Daftar bernomor"
                  className={`${baseToolBtn} ${isOrderedList ? activeToolBtn : inactiveToolBtn}`}
                >
                  <ListOrdered className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-pressed={isTaskList}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor?.chain().focus().toggleTaskList().run()}
                  title="Daftar periksa (Checklist)"
                  aria-label="Daftar periksa"
                  className={`${baseToolBtn} ${isTaskList ? activeToolBtn : inactiveToolBtn}`}
                >
                  <ListChecks className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleIndentChange(-1)}
                  title="Kurangi indentasi"
                  aria-label="Kurangi indentasi"
                  className={`${baseToolBtn} ${inactiveToolBtn}`}
                >
                  <IndentDecrease className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleIndentChange(1)}
                  title="Tambah indentasi"
                  aria-label="Tambah indentasi"
                  className={`${baseToolBtn} ${inactiveToolBtn}`}
                >
                  <IndentIncrease className="w-4 h-4" />
                </button>
              </div>

              <span className={dividerCls} aria-hidden="true" />

              {/* Insert Link, Notes, Image & Clear Formatting */}
              <div
                className="flex flex-nowrap items-center gap-1 shrink-0"
                role="group"
                aria-label="Sisipan dan utilitas"
              >
                <button
                  type="button"
                  aria-pressed={isInLink}
                  onClick={openInsertLinkDialog}
                  title="Sisipkan tautan"
                  aria-label="Sisipkan tautan"
                  className={`${baseToolBtn} ${isInLink ? activeToolBtn : inactiveToolBtn}`}
                >
                  <Link2 className="w-4 h-4" />
                </button>

                {onFocusNotesPanel && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      onFocusNotesPanel();
                    }}
                    title="Tambah catatan samping / komentar"
                    aria-label="Tambah catatan samping"
                    className={`${baseToolBtn} ${inactiveToolBtn}`}
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    setImageModalOpen(true);
                  }}
                  title="Sisipkan gambar"
                  aria-label="Sisipkan gambar"
                  className={`${baseToolBtn} ${
                    editor?.isActive('richImage') ? activeToolBtn : inactiveToolBtn
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleClearFormatting}
                  title="Hapus pemformatan"
                  aria-label="Hapus pemformatan"
                  className={`${baseToolBtn} ${inactiveToolBtn}`}
                >
                  <RemoveFormatting className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subtle Right Fade Affordance When Scrollable */}
            <span
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute right-0 top-1.5 bottom-0 w-6 bg-gradient-to-l from-[#F5E5E8] dark:from-[#342937] to-transparent rounded-r-lg"
            />
          </div>

          {/* Popovers Rendered at Toolbar Root Level so Horizontal Scroll Never Clips Them */}
          {openPopover === 'fontSize' && renderFontSizePopover()}
          {openPopover === 'textColor' && renderTextColorPopover()}
          {openPopover === 'highlight' && renderHighlightPopover()}
          {openPopover === 'align' && renderAlignPopover()}
          {openPopover === 'lineHeight' && renderLineHeightPopover()}
        </div>

        {/* Find & Replace Collapsible Bar */}
        {findOpen && (
          <div
            role="region"
            aria-label="Cari dan ganti teks"
            className="rc-modal-panel rounded-2xl bg-[#FFF9FA] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] shadow-md px-3 py-2.5 space-y-2"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px] min-w-0">
                <Search className="w-3.5 h-3.5 text-[#615165] dark:text-[#DDD0D9] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={findInputRef}
                  type="text"
                  value={findQuery}
                  onChange={(e) => {
                    setFindQuery(e.target.value);
                    setActiveMatchIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleStepMatch(e.shiftKey ? -1 : 1);
                    }
                  }}
                  placeholder="Cari kata atau frasa di dokumen..."
                  aria-label="Cari teks di dokumen"
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <span className="text-[11px] font-mono-nums text-[#615165] dark:text-[#DDD0D9] min-w-[66px] text-center">
                {!findQuery
                  ? '0 hasil'
                  : findMatches.length === 0
                    ? '0 hasil'
                    : `${normalizedMatchIdx + 1} / ${findMatches.length}`}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFindMatchCase((v) => !v)}
                  aria-pressed={findMatchCase}
                  title="Cocokkan huruf besar/kecil"
                  aria-label="Cocokkan huruf besar dan kecil"
                  className={`min-h-[36px] min-w-[36px] px-2 rounded-lg border text-xs font-semibold ${
                    findMatchCase ? activeToolBtn : inactiveToolBtn
                  }`}
                >
                  Aa
                </button>
                <button
                  type="button"
                  disabled={findMatches.length === 0}
                  onClick={() => handleStepMatch(-1)}
                  title="Kecocokan sebelumnya (Shift+Enter)"
                  aria-label="Kecocokan sebelumnya"
                  className={`${baseToolBtn} ${inactiveToolBtn} disabled:opacity-40`}
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={findMatches.length === 0}
                  onClick={() => handleStepMatch(1)}
                  title="Kecocokan berikutnya (Enter)"
                  aria-label="Kecocokan berikutnya"
                  className={`${baseToolBtn} ${inactiveToolBtn} disabled:opacity-40`}
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowReplaceRow((r) => !r)}
                  aria-pressed={showReplaceRow}
                  title="Tampilkan atau sembunyikan Ganti Teks"
                  aria-label="Mode ganti teks"
                  className={`${baseToolBtn} ${showReplaceRow ? activeToolBtn : inactiveToolBtn}`}
                >
                  <Replace className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFindOpen(false);
                    editor?.commands.focus();
                  }}
                  title="Tutup Cari & Ganti (Esc)"
                  aria-label="Tutup Cari dan Ganti"
                  className={`${baseToolBtn} ${inactiveToolBtn}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showReplaceRow && (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px] min-w-0">
                  <Replace className="w-3.5 h-3.5 text-[#615165] dark:text-[#DDD0D9] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleReplaceCurrent();
                      }
                    }}
                    placeholder="Ganti dengan..."
                    aria-label="Teks pengganti"
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={findMatches.length === 0}
                    onClick={handleReplaceCurrent}
                    className="tactile-btn min-h-[36px] px-3 rounded-lg border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] disabled:opacity-40 whitespace-nowrap"
                  >
                    Ganti
                  </button>
                  <button
                    type="button"
                    disabled={findMatches.length === 0}
                    onClick={handleReplaceAll}
                    className="tactile-btn min-h-[36px] px-3 rounded-lg bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-xs font-semibold text-[#FAF1F2] dark:text-[#3F3242] disabled:opacity-40 whitespace-nowrap"
                  >
                    Ganti Semua
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Word / Google Docs Desk Backdrop & Printable-Margin Paper Sheet */}
      <div className="rounded-3xl border bg-[#F5E5E8]/75 dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] p-2 sm:p-5 md:p-7 transition-colors min-w-0 max-w-full">
        <div className="rc-paper-page rc-editor-sheet rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] space-y-6 min-w-0 max-w-[820px] mx-auto w-full px-3.5 py-5 sm:px-11 sm:py-10">
          {paperTopContent}

          {/* Rich Editor Writing Canvas */}
          <div
            className={`relative min-w-0 max-w-full rc-tiptap-content ${FONT_CLASS_MAP[defaultFont]} ${SIZE_CLASS_MAP[defaultFontSize]} text-[#3F3242] dark:text-[#F9F2F4]`}
          >
            {isEditorEmpty && (
              <p
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-x-0 top-0 leading-[1.85] text-[#857389] dark:text-[#B7A4B3]"
              >
                {placeholder}
              </p>
            )}
            <EditorContent editor={editor} />
          </div>

          {paperBottomContent}
        </div>
      </div>

      <InsertLinkModal
        open={linkModalOpen}
        initialUrl={activeLinkHref || ''}
        initialText={selectedTextPreview}
        hasExistingLink={isInLink}
        hasSelection={hasTextSelection}
        onClose={() => setLinkModalOpen(false)}
        onApply={(url, text) => {
          if (!editor) return;
          if (!hasTextSelection && !isInLink) {
            const label = text || url;
            editor
              .chain()
              .focus()
              .insertContent({
                type: 'text',
                text: label,
                marks: [{ type: 'link', attrs: { href: url } }],
              })
              .run();
            return;
          }
          editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
        }}
        onRemove={() => {
          editor?.chain().focus().extendMarkRange('link').unsetLink().run();
        }}
      />

      <InsertImageModal
        open={imageModalOpen}
        remainingHtmlBudget={Math.max(0, MAX_WRITING_HTML_CHARS - content.length)}
        onClose={() => setImageModalOpen(false)}
        onInsert={(payload: {
          src: string;
          alt: string;
          align: ImageAlignKey;
          widthPercent: ImageWidthPercent;
        }) => {
          if (!editor) return;
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'richImage',
                attrs: {
                  src: payload.src,
                  alt: payload.alt,
                  align: payload.align,
                  widthPercent: payload.widthPercent,
                },
              },
              { type: 'paragraph' },
            ])
            .run();
        }}
      />
    </div>
  );
};
