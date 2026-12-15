import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Compass,
  Edit3,
  FileText,
  PenLine,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILT_IN_TEMPLATES,
  buildQuickTemplateDraft,
  compileTemplateToDraft,
  resolveTemplateWritingGenre,
} from '../data/builtInTemplates';
import type {
  AiConsent,
  BuiltInTemplate,
  CustomTemplate,
  Genre,
  TemplateField,
  TemplateGenre,
} from '../types';
import {
  createWriting,
  deleteCustomTemplate,
  saveCustomTemplate,
} from '../services/firestoreService';
import { fetchWritingPrompts } from '../services/geminiClient';
import { TEMPLATE_GENRE_LABELS, getTemplateGenreLabel } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';

interface TemplatesViewProps {
  uid: string;
  customTemplates: CustomTemplate[];
  aiConsent: AiConsent;
  onUpdateAiConsent: (consent: AiConsent) => Promise<void>;
  onOpenWriting: (writingId: string) => void;
}

type SelectedTemplate =
  | { kind: 'builtin'; template: BuiltInTemplate }
  | { kind: 'custom'; template: CustomTemplate };

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  uid,
  customTemplates,
  aiConsent,
  onUpdateAiConsent,
  onOpenWriting,
}) => {
  const [selected, setSelected] = useState<SelectedTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [senseValues, setSenseValues] = useState({
    penglihatan: '',
    pendengaran: '',
    penciuman: '',
    perabaan: '',
    pengecapan: '',
  });
  const [expandedExamples, setExpandedExamples] = useState<Record<string, boolean>>({});
  const [compiling, setCompiling] = useState(false);

  // Optional AI prompts inside template filler
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showAiConsentPrompt, setShowAiConsentPrompt] = useState(false);

  // Custom template builder modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingCustom, setEditingCustom] = useState<CustomTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplGenre, setTplGenre] = useState<TemplateGenre>('cerpen');
  const [tplDescription, setTplDescription] = useState('');
  const [tplFields, setTplFields] = useState<
    Array<{ id: string; label: string; hint: string; example: string }>
  >([
    { id: 'kolom_1', label: 'Gagasan Utama', hint: 'Inti yang ingin kamu bahas.', example: '' },
  ]);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CustomTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!selected) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [selected]);

  function openTemplateWorkspace(item: SelectedTemplate) {
    setSelected(item);
    setValues(
      item.template.id === 'builtin_puisi' ? { pilihan_bentuk: 'bebas' } : {}
    );
    setSenseValues({
      penglihatan: '',
      pendengaran: '',
      penciuman: '',
      perabaan: '',
      pengecapan: '',
    });
    setExpandedExamples({});
    setAiSuggestions([]);
    setAiError(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openNewBuilder() {
    setEditingCustom(null);
    setTplName('');
    setTplGenre('cerpen');
    setTplDescription('');
    setTplFields([
      {
        id: 'kolom_1',
        label: 'Pembuka',
        hint: 'Bagaimana kamu ingin mengawali tulisan ini?',
        example: 'Mulai dengan satu kejadian kecil yang memicu rasa ingin tahu.',
      },
      {
        id: 'kolom_2',
        label: 'Inti Cerita / Gagasan',
        hint: 'Bagian utama yang ingin kamu sampaikan.',
        example: '',
      },
    ]);
    setBuilderError(null);
    setBuilderOpen(true);
  }

  function openEditBuilder(tpl: CustomTemplate) {
    setEditingCustom(tpl);
    setTplName(tpl.name);
    setTplGenre(tpl.genre);
    setTplDescription(tpl.description);
    setTplFields(
      tpl.fields.length > 0
        ? tpl.fields.map((f) => ({ ...f }))
        : [{ id: 'kolom_1', label: '', hint: '', example: '' }]
    );
    setBuilderError(null);
    setBuilderOpen(true);
  }

  async function handleSaveCustomTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplName.trim()) {
      setBuilderError('Nama template wajib diisi.');
      return;
    }
    const validFields = tplFields.filter((f) => f.label.trim().length > 0);
    if (validFields.length === 0) {
      setBuilderError('Isi minimal satu nama kolom panduan.');
      return;
    }

    setSavingTemplate(true);
    setBuilderError(null);
    try {
      await saveCustomTemplate(
        uid,
        {
          name: tplName,
          genre: tplGenre,
          description: tplDescription,
          fields: validFields,
        },
        editingCustom?.id
      );
      setBuilderOpen(false);
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : 'Gagal menyimpan template.');
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCustomTemplate(uid, deleteTarget.id);
      if (selected?.kind === 'custom' && selected.template.id === deleteTarget.id) {
        setSelected(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const [quickCreatingId, setQuickCreatingId] = useState<string | null>(null);

  async function handleQuickOpenTemplate(tpl: BuiltInTemplate | CustomTemplate) {
    setQuickCreatingId(tpl.id);
    try {
      const payload = buildQuickTemplateDraft(tpl);
      const newId = await createWriting(uid, {
        title: payload.title,
        content: payload.content,
        notes: payload.notes,
        genre: payload.genre,
        status: 'draf',
        templateName: payload.templateName,
      });
      onOpenWriting(newId);
    } finally {
      setQuickCreatingId(null);
    }
  }

  async function handleCombineToDraft() {
    if (!selected) return;
    setCompiling(true);
    try {
      const targetGenre: Genre = resolveTemplateWritingGenre(selected.template);
      const quickFallback = buildQuickTemplateDraft(selected.template);

      const compiled = compileTemplateToDraft(
        selected.template.name,
        targetGenre,
        selected.template.fields,
        values,
        senseValues,
        quickFallback.content
      );

      const newId = await createWriting(uid, {
        title: compiled.title,
        content: compiled.content,
        notes: compiled.notes,
        genre: targetGenre,
        status: 'draf',
        templateName: selected.template.name,
      });
      onOpenWriting(newId);
    } finally {
      setCompiling(false);
    }
  }

  async function handleAskAiQuestions(forceConsent = false) {
    if (!selected) return;
    if (!forceConsent && aiConsent !== 'granted') {
      setShowAiConsentPrompt(true);
      return;
    }

    const summary = selected.template.fields
      .map((f) => `${f.label}: ${values[f.id] || '(belum diisi)'}`)
      .join('\n');

    setAiLoading(true);
    setAiError(null);
    try {
      const suggestions = await fetchWritingPrompts({
        title: values.judul || selected.template.name,
        genre: TEMPLATE_GENRE_LABELS[selected.template.genre],
        excerpt: summary,
        notes: selected.template.description,
      });
      setAiSuggestions(suggestions);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal meminta pertanyaan pemantik.');
    } finally {
      setAiLoading(false);
    }
  }

  // ---------- TEMPLATE WORKSPACE ----------
  if (selected) {
    const fields: TemplateField[] = selected.template.fields.map((f) => ({
      ...f,
      kind: 'kind' in f ? f.kind : 'textarea',
    }));

    return (
      <div className="space-y-6 max-w-4xl mx-auto min-w-0 w-full">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#EAD2D6] dark:border-[#614F66]">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Semua Template</span>
          </button>

          <button
            type="button"
            disabled={compiling}
            onClick={() => void handleCombineToDraft()}
            className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {compiling ? 'Menggabungkan...' : 'Gabung jadi draf di editor'}
          </button>
        </div>

        <div className="space-y-2 max-w-prose">
          <p className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
            {TEMPLATE_GENRE_LABELS[selected.template.genre]}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            {selected.template.name}
          </h1>
          {selected.template.description && (
            <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
              {selected.template.description}
            </p>
          )}
        </div>

        {/* Guided Fields */}
        <div className="space-y-5 pt-2 border-t border-[#EAD2D6] dark:border-[#614F66]">
          {fields.map((field, index) => {
            const exampleVisible = Boolean(expandedExamples[field.id]);
            return (
              <section
                key={field.id}
                className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-6 space-y-3 shadow-xs min-w-0"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <label
                      htmlFor={`tpl-field-${field.id}`}
                      className="block font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                    >
                      {index + 1}. {field.label}
                    </label>
                    {field.hint && (
                      <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                        {field.hint}
                      </p>
                    )}
                  </div>

                  {field.example && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedExamples((prev) => ({
                          ...prev,
                          [field.id]: !prev[field.id],
                        }))
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <span>Contoh</span>
                      {exampleVisible ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {exampleVisible && field.example && (
                  <div className="rounded-xl bg-[#FBE8EB]/75 dark:bg-[#4D3947]/90 border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 p-3.5 text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] whitespace-pre-line leading-relaxed">
                    <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] block mb-1">
                      Contoh buatan sendiri:
                    </span>
                    {field.example}
                  </div>
                )}

                {field.kind === 'senses' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {(
                      [
                        ['penglihatan', 'Penglihatan (apa yang terlihat)'],
                        ['pendengaran', 'Pendengaran (suara atau hening)'],
                        ['penciuman', 'Penciuman (aroma di sekitar)'],
                        ['perabaan', 'Perabaan (tekstur atau suhu)'],
                        ['pengecapan', 'Pengecapan (rasa di lidah)'],
                      ] as const
                    ).map(([senseKey, senseLabel]) => (
                      <div key={senseKey} className="space-y-1">
                        <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                          {senseLabel}
                        </label>
                        <input
                          type="text"
                          value={senseValues[senseKey]}
                          onChange={(e) =>
                            setSenseValues((prev) => ({
                              ...prev,
                              [senseKey]: e.target.value,
                            }))
                          }
                          placeholder="Boleh dikosongkan jika tidak dipakai..."
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                        />
                      </div>
                    ))}
                  </div>
                ) : field.kind === 'select' && field.options ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {field.options.map((opt) => {
                      const active = values[field.id] === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setValues((prev) => ({ ...prev, [field.id]: opt.value }))
                          }
                          className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium transition-colors ${
                            active
                              ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent font-semibold'
                              : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                ) : field.kind === 'text' ? (
                  <input
                    id={`tpl-field-${field.id}`}
                    type="text"
                    value={values[field.id] || ''}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                    placeholder="Tulis di sini..."
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                  />
                ) : (
                  <textarea
                    id={`tpl-field-${field.id}`}
                    rows={3}
                    value={values[field.id] || ''}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                    placeholder="Tulis di sini..."
                    className="w-full p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                  />
                )}
              </section>
            );
          })}
        </div>

        {/* Optional Prompt Guidance */}
        <section className="rounded-2xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-prose">
              <h2 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                Sedang mencari arah tulisan?
              </h2>
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                Dapatkan pertanyaan pemantik dari catatanmu—kamu tetap memegang penuh kendali
                tulisanmu.
              </p>
            </div>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleAskAiQuestions(false)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 hover:bg-[#FDADB3]/40 dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center gap-2 shrink-0 whitespace-normal sm:whitespace-nowrap text-center transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Menyiapkan...' : 'Cari pertanyaan pemantik'}</span>
            </button>
          </div>

          {showAiConsentPrompt && (
            <div className="rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3">
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Isi kolom kerangkamu akan dikirim ke layanan pembuat pertanyaan melalui server
                untuk menyusun pertanyaan pemantik yang sesuai.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateAiConsent('granted');
                    setShowAiConsentPrompt(false);
                    void handleAskAiQuestions(true);
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] dark:text-[#3F3242] text-[#FAF1F2] text-xs font-semibold"
                >
                  Setuju &amp; Lanjutkan
                </button>
                <button
                  type="button"
                  onClick={() => setShowAiConsentPrompt(false)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {aiError && <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{aiError}</p>}

          {aiSuggestions.length > 0 && (
            <ul className="space-y-2 pt-1">
              {aiSuggestions.map((s, idx) => (
                <li
                  key={idx}
                  className="p-3 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs leading-relaxed text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  {s}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] flex justify-end">
          <button
            type="button"
            disabled={compiling}
            onClick={() => void handleCombineToDraft()}
            className="w-full sm:w-auto min-h-[52px] px-7 py-3.5 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {compiling ? 'Menggabungkan ke Editor...' : 'Gabung jadi draf di editor'}
          </button>
        </div>
      </div>
    );
  }

  // ---------- TEMPLATE GALLERY ----------
  return (
    <div className="space-y-8 min-w-0 w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Template Tulisan
          </h1>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-prose">
            Panduan langkah demi langkah lengkap dengan contoh, lalu gabung jadi draf di editor.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewBuilder}
          className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Template Sendiri</span>
        </button>
      </div>

      {/* Built-in Templates */}
      <section className="pt-7 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Panduan Bawaan
          </h2>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            Struktur menulis dasar yang tenang untuk langsung memulai cerita atau esai.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {BUILT_IN_TEMPLATES.map((tpl) => {
            const isQuickBusy = quickCreatingId === tpl.id;
            return (
              <article
                key={tpl.id}
                className="paper-surface warm-interactive-card rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-xs min-w-0"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                    <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                      {getTemplateGenreLabel(tpl.genre)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums">{tpl.fields.length} bagian</span>
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    {tpl.name}
                  </h3>
                  <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                    {tpl.description}
                  </p>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={Boolean(quickCreatingId)}
                    onClick={() => void handleQuickOpenTemplate(tpl)}
                    className="tactile-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-sm font-semibold text-[#FAF1F2] dark:text-[#3F3242] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <PenLine className="w-4 h-4 shrink-0" />
                    <span>{isQuickBusy ? 'Menyiapkan...' : 'Langsung Buka di Editor'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openTemplateWorkspace({ kind: 'builtin', template: tpl })}
                    className="tactile-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileText className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
                    <span>Isi Panduan Bertahap</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Custom Templates */}
      <section className="pt-7 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Template Buatan Sendiri
          </h2>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            Kerangka buatanmu sendiri untuk kebiasaan dan gaya menulismu.
          </p>
        </div>
        {customTemplates.length === 0 ? (
          <div className="rounded-2xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] p-7 text-center space-y-2">
            <p className="text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4]">
              Kamu belum membuat template pribadi.
            </p>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
              Buat struktur tulisanmu sendiri—misalnya catatan ulasan buku, skrip monolog, atau
              esai mingguan.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customTemplates.map((tpl) => (
              <article
                key={tpl.id}
                className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 flex flex-col justify-between gap-4 shadow-xs min-w-0"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                    <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                      {getTemplateGenreLabel(tpl.genre)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums">{tpl.fields.length} kolom</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    {tpl.name}
                  </h3>
                  {tpl.description && (
                    <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                      {tpl.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#EAD2D6]/85 dark:border-[#614F66] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(quickCreatingId)}
                      onClick={() => void handleQuickOpenTemplate(tpl)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {quickCreatingId === tpl.id ? 'Menyiapkan...' : 'Buka di Editor'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openTemplateWorkspace({ kind: 'custom', template: tpl })}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4] text-xs font-semibold transition-colors"
                    >
                      Isi Panduan
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditBuilder(tpl)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Edit template ${tpl.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tpl)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Hapus template ${tpl.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal Builder Template Sendiri */}
      {builderOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
          >
          <form
            onSubmit={(e) => void handleSaveCustomTemplate(e)}
            className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
              <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {editingCustom ? 'Edit Template' : 'Buat Template Sendiri'}
              </h2>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Nama Template
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Misal: Cerpen 5 Adegan"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Jenis
                </label>
                <select
                  value={tplGenre}
                  onChange={(e) => setTplGenre(e.target.value as TemplateGenre)}
                  className="w-full min-h-[46px] px-3 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  {(['cerpen', 'artikel', 'puisi', 'lainnya'] as TemplateGenre[]).map((g) => (
                    <option key={g} value={g}>
                      {TEMPLATE_GENRE_LABELS[g]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                Deskripsi Singkat
              </label>
              <input
                type="text"
                maxLength={500}
                value={tplDescription}
                onChange={(e) => setTplDescription(e.target.value)}
                placeholder="Untuk apa template ini digunakan?"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
              />
            </div>

            <div className="space-y-3 pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                  Kolom Panduan ({tplFields.length}/15)
                </span>
                {tplFields.length < 15 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTplFields((prev) => [
                        ...prev,
                        {
                          id: `kolom_${Date.now().toString(36)}`,
                          label: '',
                          hint: '',
                          example: '',
                        },
                      ])
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Kolom</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {tplFields.map((field, idx) => (
                  <div
                    key={field.id}
                    className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                        Kolom {idx + 1}
                      </span>
                      {tplFields.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTplFields((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-xs text-[#B0413E] dark:text-[#E89B8D] hover:underline"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={80}
                      value={field.label}
                      onChange={(e) =>
                        setTplFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Nama kolom (misal: Konflik Awal)"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                    />
                    <input
                      type="text"
                      maxLength={240}
                      value={field.hint}
                      onChange={(e) =>
                        setTplFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, hint: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Petunjuk singkat untuk penulis"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                    />
                    <input
                      type="text"
                      maxLength={400}
                      value={field.example}
                      onChange={(e) =>
                        setTplFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, example: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Contoh isian (opsional)"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {builderError && (
              <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{builderError}</p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingTemplate}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60"
              >
                {savingTemplate ? 'Menyimpan...' : 'Simpan Template'}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus template ini?"
        description={`Template "${deleteTarget?.name || ''}" akan dihapus dari daftar template pribadimu.`}
        confirmLabel="Hapus Template"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
