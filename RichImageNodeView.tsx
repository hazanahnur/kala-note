import React, { useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ImageOff,
  Trash2,
} from 'lucide-react';
import type { ImageAlignKey, ImageWidthPercent } from '../types';
import {
  ALLOWED_IMAGE_WIDTHS,
  normalizeImageAlign,
  normalizeImageWidth,
  sanitizeImageSrc,
} from '../utils/richText';

const ALIGN_CONTAINER_CLASS: Record<ImageAlignKey, string> = {
  left: 'items-start',
  center: 'items-center',
  right: 'items-end',
};

const WIDTH_CLASS_MAP: Record<ImageWidthPercent, string> = {
  25: 'w-1/4 min-w-[min(140px,100%)]',
  50: 'w-1/2 min-w-[min(180px,100%)]',
  75: 'w-3/4 min-w-[min(220px,100%)]',
  100: 'w-full',
};

const RichImageNodeComponent: React.FC<ReactNodeViewProps> = ({
  node,
  selected,
  updateAttributes,
  deleteNode,
}) => {
  const safeSrc = sanitizeImageSrc(node.attrs.src);
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const align = normalizeImageAlign(node.attrs.align, 'center');
  const widthPercent = normalizeImageWidth(node.attrs.widthPercent, 100);

  const [editingAlt, setEditingAlt] = useState(false);
  const [altDraft, setAltDraft] = useState(alt);
  const [imgBroken, setImgBroken] = useState(false);

  if (!safeSrc) {
    return null;
  }

  const smallBtn =
    'tactile-btn min-h-[32px] min-w-[32px] px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors';
  const activeBtn =
    'bg-[#3F3242] dark:bg-[#FDADB3] border-[#3F3242] dark:border-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] font-semibold';
  const inactiveBtn =
    'bg-[#FFF9FA] dark:bg-[#4B3C4F] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]';

  return (
    <NodeViewWrapper
      as="figure"
      className={`my-4 w-full max-w-full flex flex-col ${ALIGN_CONTAINER_CLASS[align]} select-none`}
      data-drag-handle=""
    >
      <div
        className={`relative max-w-full min-w-0 ${WIDTH_CLASS_MAP[widthPercent]} rounded-2xl transition-shadow ${
          selected
            ? 'ring-2 ring-[#FDADB3] dark:ring-[#FDADB3] ring-offset-2 ring-offset-[#FFF9FA] dark:ring-offset-[#4B3C4F]'
            : ''
        }`}
      >
        {imgBroken ? (
          <div className="rounded-2xl border border-dashed border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] px-4 py-8 text-center space-y-1.5">
            <ImageOff className="w-5 h-5 mx-auto text-[#8E3E4B] dark:text-[#FDADB3]" />
            <p className="text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4]">
              Gambar tidak dapat dimuat di pratinjau
            </p>
            <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9] break-all max-w-sm mx-auto">
              {alt || safeSrc}
            </p>
          </div>
        ) : (
          <img
            src={safeSrc}
            alt={alt}
            onError={() => setImgBroken(true)}
            onLoad={() => setImgBroken(false)}
            className="block w-full max-w-full h-auto rounded-2xl border border-[#EAD2D6]/85 dark:border-[#614F66] shadow-xs"
            draggable={false}
          />
        )}

        {selected && (
          <div
            contentEditable={false}
            className="mt-2.5 p-2 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] shadow-md flex flex-wrap items-center gap-1.5"
          >
            {/* Image Alignment */}
            <div className="flex items-center gap-1" role="group" aria-label="Perataan gambar">
              <button
                type="button"
                aria-pressed={align === 'left'}
                onClick={() => updateAttributes({ align: 'left' })}
                title="Rata kiri"
                aria-label="Gambar rata kiri"
                className={`${smallBtn} ${align === 'left' ? activeBtn : inactiveBtn}`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={align === 'center'}
                onClick={() => updateAttributes({ align: 'center' })}
                title="Rata tengah"
                aria-label="Gambar rata tengah"
                className={`${smallBtn} ${align === 'center' ? activeBtn : inactiveBtn}`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={align === 'right'}
                onClick={() => updateAttributes({ align: 'right' })}
                title="Rata kanan"
                aria-label="Gambar rata kanan"
                className={`${smallBtn} ${align === 'right' ? activeBtn : inactiveBtn}`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="h-5 w-px bg-[#D68A96] dark:bg-[#614F66]" aria-hidden="true" />

            {/* Responsive Width Steps */}
            <div className="flex items-center gap-1" role="group" aria-label="Lebar gambar">
              {ALLOWED_IMAGE_WIDTHS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  aria-pressed={widthPercent === pct}
                  onClick={() => updateAttributes({ widthPercent: pct })}
                  className={`${smallBtn} font-mono-nums ${
                    widthPercent === pct ? activeBtn : inactiveBtn
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            <span className="h-5 w-px bg-[#D68A96] dark:bg-[#614F66]" aria-hidden="true" />

            {/* Alt text editor / toggle */}
            {editingAlt ? (
              <div className="flex items-center gap-1 w-full sm:w-auto sm:flex-1 sm:min-w-[160px] min-w-0">
                <input
                  type="text"
                  maxLength={200}
                  value={altDraft}
                  onChange={(e) => setAltDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      updateAttributes({ alt: altDraft.trim() });
                      setEditingAlt(false);
                    } else if (e.key === 'Escape') {
                      setAltDraft(alt);
                      setEditingAlt(false);
                    }
                  }}
                  placeholder="Keterangan gambar..."
                  className="flex-1 min-w-0 min-h-[32px] px-2 py-1 rounded-lg bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4]"
                />
                <button
                  type="button"
                  onClick={() => {
                    updateAttributes({ alt: altDraft.trim() });
                    setEditingAlt(false);
                  }}
                  aria-label="Simpan keterangan gambar"
                  className={`${smallBtn} ${activeBtn}`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAltDraft(alt);
                  setEditingAlt(true);
                }}
                className={`${smallBtn} ${inactiveBtn}`}
              >
                <span>{alt ? 'Ubah Keterangan' : 'Keterangan'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => deleteNode()}
              title="Hapus gambar"
              aria-label="Hapus gambar"
              className="tactile-btn ml-auto min-h-[32px] px-2.5 rounded-lg border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F8E5E3] dark:hover:bg-[#3A2422] text-[#B0413E] dark:text-[#E89B8D] text-[11px] font-semibold flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus</span>
            </button>
          </div>
        )}
      </div>

      {alt && (
        <figcaption className="mt-1.5 text-[11px] italic text-[#615165] dark:text-[#DDD0D9] max-w-full break-words">
          {alt}
        </figcaption>
      )}
    </NodeViewWrapper>
  );
};

export const RichImageExtension = Node.create({
  name: 'richImage',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (element) => sanitizeImageSrc(element.getAttribute('src')) || '',
        renderHTML: (attrs) => {
          const safe = sanitizeImageSrc(attrs.src);
          return safe ? { src: safe } : {};
        },
      },
      alt: {
        default: '',
        parseHTML: (element) => (element.getAttribute('alt') || '').slice(0, 200),
        renderHTML: (attrs) => ({
          alt: typeof attrs.alt === 'string' ? attrs.alt.slice(0, 200) : '',
        }),
      },
      align: {
        default: 'center' as ImageAlignKey,
        parseHTML: (element) =>
          normalizeImageAlign(element.getAttribute('data-align'), 'center'),
        renderHTML: (attrs) => ({
          'data-align': normalizeImageAlign(attrs.align, 'center'),
        }),
      },
      widthPercent: {
        default: 100 as ImageWidthPercent,
        parseHTML: (element) =>
          normalizeImageWidth(
            element.getAttribute('data-width') || element.getAttribute('width'),
            100
          ),
        renderHTML: (attrs) => ({
          'data-width': String(normalizeImageWidth(attrs.widthPercent, 100)),
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'img[src]',
        getAttrs: (node) => {
          if (typeof node === 'string') return false;
          const safe = sanitizeImageSrc(node.getAttribute('src'));
          if (!safe) return false;
          return {
            src: safe,
            alt: (node.getAttribute('alt') || '').slice(0, 200),
            align: normalizeImageAlign(node.getAttribute('data-align'), 'center'),
            widthPercent: normalizeImageWidth(
              node.getAttribute('data-width') || node.getAttribute('width'),
              100
            ),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(RichImageNodeComponent);
  },
});
