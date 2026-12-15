import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from '@tiptap/react';
import { Trash2 } from 'lucide-react';

function cleanSectionAttr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

const TemplateSectionNodeComponent: React.FC<ReactNodeViewProps> = ({
  node,
  deleteNode,
}) => {
  const sectionNumber = cleanSectionAttr(node.attrs.sectionNumber, 12);
  const sectionLabel = cleanSectionAttr(node.attrs.sectionLabel, 120) || 'Bagian';
  const sectionHint = cleanSectionAttr(node.attrs.sectionHint, 300);

  let hasImageChild = false;
  node.descendants((child) => {
    if (child.type.name === 'richImage') {
      hasImageChild = true;
      return false;
    }
    return true;
  });
  const isSectionBodyEmpty = node.textContent.trim().length === 0 && !hasImageChild;

  const headingText = sectionNumber ? `${sectionNumber}. ${sectionLabel}` : sectionLabel;

  return (
    <NodeViewWrapper
      as="section"
      className="rc-template-section-box my-4 rounded-2xl bg-[#FAF1F2]/80 dark:bg-[#3F3242]/80 border border-[#EAD2D6] dark:border-[#614F66] p-3.5 sm:p-5 space-y-3 shadow-xs min-w-0 max-w-full"
    >
      <div
        contentEditable={false}
        className="flex items-start justify-between gap-2.5 select-none min-w-0"
      >
        <div className="space-y-1 min-w-0 flex-1">
          <h3 className="font-display text-base sm:text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4] leading-snug break-words">
            {headingText}
          </h3>
          {sectionHint && (
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed break-words">
              {sectionHint}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => deleteNode()}
          title="Hapus kotak bagian ini"
          aria-label={`Hapus bagian ${sectionLabel}`}
          className="tactile-btn min-h-[32px] min-w-[32px] px-2 rounded-lg border border-[#EAD2D6]/90 dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F8E5E3] dark:hover:bg-[#3A2422] text-[#857389] hover:text-[#B0413E] dark:text-[#FDADB3] dark:hover:text-[#E89B8D] flex items-center justify-center shrink-0 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="relative rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6]/90 dark:border-[#614F66] px-3.5 py-3 min-h-[76px] focus-within:ring-2 focus-within:ring-[#FDADB3]/45 dark:focus-within:ring-[#FDADB3]/45 focus-within:border-[#FDADB3] dark:focus-within:border-[#FDADB3] transition-shadow min-w-0 max-w-full">
        {isSectionBodyEmpty && (
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute left-3.5 top-3 right-3.5 text-sm text-[#857389] dark:text-[#B7A4B3] leading-[1.85]"
          >
            Tulis bagian ini di sini...
          </span>
        )}
        <NodeViewContent className="rc-template-section-body min-w-0 max-w-full outline-none" />
      </div>
    </NodeViewWrapper>
  );
};

export const TemplateSectionExtension = Node.create({
  name: 'templateSection',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      sectionNumber: {
        default: '',
        parseHTML: (element) =>
          cleanSectionAttr(element.getAttribute('data-section-number'), 12),
        renderHTML: (attrs) => {
          const val = cleanSectionAttr(attrs.sectionNumber, 12);
          return val ? { 'data-section-number': val } : {};
        },
      },
      sectionLabel: {
        default: 'Bagian',
        parseHTML: (element) =>
          cleanSectionAttr(element.getAttribute('data-section-label'), 120) || 'Bagian',
        renderHTML: (attrs) => ({
          'data-section-label': cleanSectionAttr(attrs.sectionLabel, 120) || 'Bagian',
        }),
      },
      sectionHint: {
        default: '',
        parseHTML: (element) =>
          cleanSectionAttr(element.getAttribute('data-section-hint'), 300),
        renderHTML: (attrs) => {
          const val = cleanSectionAttr(attrs.sectionHint, 300);
          return val ? { 'data-section-hint': val } : {};
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-template-section]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ 'data-template-section': '1' }, HTMLAttributes), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TemplateSectionNodeComponent);
  },
});
