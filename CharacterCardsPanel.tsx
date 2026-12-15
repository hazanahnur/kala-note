import React, { useMemo, useRef, useState } from 'react';
import {
  Edit3,
  ImagePlus,
  Paintbrush,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { CharacterCard } from '../types';
import {
  createCharacterCard,
  deleteCharacterCard,
  updateCharacterCard,
} from '../services/firestoreService';
import { CHARACTER_ROLE_PRESETS } from '../utils/formatters';
import { processUploadedCharacterImage } from '../utils/imageUtils';
import { CharacterSketchCanvas } from './CharacterSketchCanvas';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';

interface CharacterCardsPanelProps {
  uid: string;
  projectId: string;
  characters: CharacterCard[];
  variant?: 'full' | 'compact';
}

type RoleFilter = 'semua' | 'Tokoh Utama' | 'Pendukung' | 'Antagonis' | 'lainnya';

export const CharacterCardsPanel: React.FC<CharacterCardsPanelProps> = ({
  uid,
  projectId,
  characters,
  variant = 'full',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingChar, setEditingChar] = useState<CharacterCard | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Tokoh Utama');
  const [personality, setPersonality] = useState('');
  const [consistencyNotes, setConsistencyNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [showSketchPad, setShowSketchPad] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewImageChar, setPreviewImageChar] = useState<CharacterCard | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CharacterCard | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function openNewModal() {
    setEditingChar(null);
    setName('');
    setRole('Tokoh Utama');
    setPersonality('');
    setConsistencyNotes('');
    setImageDataUrl('');
    setShowSketchPad(false);
    setImageError(null);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(char: CharacterCard) {
    setEditingChar(char);
    setName(char.name);
    setRole(char.role);
    setPersonality(char.personality);
    setConsistencyNotes(char.consistencyNotes);
    setImageDataUrl(char.imageDataUrl || '');
    setShowSketchPad(false);
    setImageError(null);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingImage(true);
    setImageError(null);
    try {
      const processed = await processUploadedCharacterImage(file);
      setImageDataUrl(processed);
      setShowSketchPad(false);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessingImage(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama karakter wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingChar) {
        await updateCharacterCard(uid, projectId, editingChar.id, {
          name,
          role,
          personality,
          consistencyNotes,
          imageDataUrl,
        });
      } else {
        await createCharacterCard(uid, projectId, {
          name,
          role,
          personality,
          consistencyNotes,
          imageDataUrl,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan kartu karakter.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCharacterCard(uid, projectId, deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return characters.filter((c) => {
      if (roleFilter !== 'semua') {
        const lowerRole = c.role.trim().toLowerCase();
        if (roleFilter === 'lainnya') {
          if (
            CHARACTER_ROLE_PRESETS.some(
              (preset) => preset.toLowerCase() === lowerRole
            )
          ) {
            return false;
          }
        } else if (lowerRole !== roleFilter.toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.personality.toLowerCase().includes(q) ||
        c.consistencyNotes.toLowerCase().includes(q)
      );
    });
  }, [characters, searchQuery, roleFilter]);

  const isCompact = variant === 'compact';

  return (
    <div className="space-y-4 min-w-0 w-full">
      <div className={`flex flex-wrap items-center justify-between gap-2 ${!isCompact ? 'pb-3 border-b border-[#EAD2D6]/85 dark:border-[#614F66]' : ''}`}>
        {!isCompact ? (
          <div className="space-y-0.5">
            <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              Kartu Karakter
            </h2>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
              Catatan tokoh, rupa visual, dan detail penting agar cerita tetap selaras di setiap bab.
            </p>
          </div>
        ) : (
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            Cek rupa, sifat, atau detail tokoh sembari menulis bab ini.
          </p>
        )}

        <button
          type="button"
          onClick={openNewModal}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Karakter</span>
        </button>
      </div>

      {/* Search & Role Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#615165] dark:text-[#DDD0D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, peran, atau detail..."
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs sm:text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] max-w-full">
          {(
            [
              ['semua', 'Semua'],
              ['Tokoh Utama', 'Tokoh Utama'],
              ['Pendukung', 'Pendukung'],
              ['Antagonis', 'Antagonis'],
              ['lainnya', 'Lainnya'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                roleFilter === key
                  ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                  : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Character List */}
      {filteredCharacters.length === 0 ? (
        <div className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 text-center space-y-2 shadow-xs">
          <Users className="w-5 h-5 mx-auto text-[#8E3E4B] dark:text-[#FDADB3]" />
          <p className="text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4]">
            {characters.length === 0
              ? 'Belum ada kartu karakter di proyek ini'
              : 'Tidak ada karakter yang cocok'}
          </p>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            {characters.length === 0
              ? 'Simpan nama tokoh, sketsa atau foto referensi, sifat khas, hingga kebiasaan kecilnya.'
              : 'Coba ubah kata pencarian atau filter peran.'}
          </p>
        </div>
      ) : (
        <div
          className={
            isCompact
              ? 'space-y-3 max-h-[420px] overflow-y-auto pr-0.5'
              : 'grid grid-cols-1 md:grid-cols-2 gap-4'
          }
        >
          {filteredCharacters.map((char) => {
            const hasImage = Boolean(char.imageDataUrl) && !failedImages[char.id];
            return (
              <article
                key={char.id}
                className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 space-y-3 shadow-xs min-w-0 break-words"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {hasImage && (
                      <button
                        type="button"
                        onClick={() => setPreviewImageChar(char)}
                        className={`${
                          isCompact ? 'w-12 h-12 rounded-xl' : 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl'
                        } overflow-hidden border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] shrink-0 focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45`}
                        aria-label={`Lihat gambar ${char.name}`}
                      >
                        <img
                          src={char.imageDataUrl}
                          alt={`Ilustrasi karakter ${char.name}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [char.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )}

                    <div className="space-y-0.5 min-w-0 pt-0.5">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4] truncate">
                        {char.name}
                      </h3>
                      {char.role && (
                        <p className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                          {char.role}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(char)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Edit karakter ${char.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(char)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Hapus karakter ${char.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {char.personality && (
                  <div className="pt-2 border-t border-[#EAD2D6]/65 dark:border-[#614F66]/80 space-y-0.5">
                    <p className="text-[11px] font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                      Kepribadian &amp; Gambaran
                    </p>
                    <p className="text-xs sm:text-sm text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-line leading-relaxed">
                      {char.personality}
                    </p>
                  </div>
                )}

                {char.consistencyNotes && (
                  <div className="pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66] space-y-0.5">
                    <p className="text-[11px] font-medium text-[#615165] dark:text-[#FDADB3]">
                      Catatan Konsistensi &amp; Alur
                    </p>
                    <p className="text-xs text-[#615165] dark:text-[#DDD0D9] whitespace-pre-line leading-relaxed">
                      {char.consistencyNotes}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Pratinjau Gambar Karakter */}
      {previewImageChar && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewImageChar(null)}
          >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold truncate text-[#3F3242] dark:text-[#F9F2F4]">
                  {previewImageChar.name}
                </h3>
                {previewImageChar.role && (
                  <p className="text-xs text-[#8E3E4B] dark:text-[#FDADB3]">
                    {previewImageChar.role}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewImageChar(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                aria-label="Tutup pratinjau gambar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewImageChar.imageDataUrl}
              alt={`Ilustrasi karakter ${previewImageChar.name}`}
              referrerPolicy="no-referrer"
              className="w-full aspect-square object-contain rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66]"
            />
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Modal Tambah / Edit Karakter */}
      {modalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
          >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
              <h3 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {editingChar ? 'Edit Kartu Karakter' : 'Kartu Karakter Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                aria-label="Tutup form karakter"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Visualisasi / Gambar Karakter */}
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Gambar atau Sketsa Karakter (opsional)
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileSelect(e)}
                  className="hidden"
                />

                {!showSketchPad && (
                  <div className="flex flex-wrap items-center gap-3">
                    {imageDataUrl ? (
                      <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] shrink-0">
                        <img
                          src={imageDataUrl}
                          alt="Pratinjau gambar karakter"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-20 h-20 rounded-2xl border border-dashed border-[#D68A96] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] flex items-center justify-center text-[#857389] dark:text-[#B7A4B3] shrink-0">
                        <Users className="w-6 h-6" />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:flex-1 sm:min-w-[180px] min-w-0">
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                        <span>{processingImage ? 'Memproses...' : 'Unggah Gambar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setImageError(null);
                          setShowSketchPad(true);
                        }}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Paintbrush className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                        <span>Gambar Sendiri</span>
                      </button>

                      {imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setImageDataUrl('')}
                          className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] whitespace-nowrap"
                        >
                          Hapus Gambar
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showSketchPad && (
                  <CharacterSketchCanvas
                    initialImage={imageDataUrl || undefined}
                    onApply={(dataUrl) => {
                      setImageDataUrl(dataUrl);
                      setShowSketchPad(false);
                    }}
                    onCancel={() => setShowSketchPad(false)}
                  />
                )}

                {imageError && (
                  <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{imageError}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Nama Tokoh
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Misal: Raka Pradipta"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Peran dalam Cerita
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CHARACTER_ROLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRole(preset)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        role === preset
                          ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent font-semibold'
                          : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Atau ketik peran khusus (misal: Mentor, Sahabat)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Deskripsi Singkat &amp; Kepribadian
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  placeholder="Sifat utama, cara berbicara, kebiasaan kecil, atau latar belakang singkat..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Catatan Penting &amp; Detail Konsistensi
                </label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={consistencyNotes}
                  onChange={(e) => setConsistencyNotes(e.target.value)}
                  placeholder="Misal: Alergi kacang, selalu memakai jam tangan kiri, belum tahu rahasia kakaknya sampai Bab 4..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              {formError && (
                <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{formError}</p>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || processingImage}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Karakter'}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus kartu karakter ini?"
        description={`Kartu karakter "${deleteTarget?.name || ''}" akan dihapus dari proyek ini.`}
        confirmLabel="Hapus Karakter"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
