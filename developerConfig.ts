import type { User } from 'firebase/auth';

/**
 * Konfigurasi Akun Pemilik / Pengembang Ruang Cerita.
 *
 * Ubah atau tambahkan email terverifikasi maupun UID Firebase milikmu di sini
 * untuk membuka akses menu khusus "Masukan & Pertanyaan Pengguna".
 *
 * PENTING: Pastikan email / UID yang sama juga terdaftar di fungsi `isDeveloper()`
 * pada file `firestore.rules` lalu deploy ulang rules agar izin baca/kelola
 * di sisi server Firestore tetap sinkron.
 */
export const DEVELOPER_EMAILS: readonly string[] = [
  'hazanahnur1111@gmail.com',
];

export const DEVELOPER_UIDS: readonly string[] = [
  // Opsional: tambahkan UID Firebase pengembang di sini, misalnya:
  // 'abc123UIDpengembang',
];

export function isDeveloperAccount(
  user: Pick<User, 'uid' | 'email' | 'emailVerified'> | null | undefined
): boolean {
  if (!user) return false;

  if (user.uid && DEVELOPER_UIDS.includes(user.uid)) {
    return true;
  }

  const normalizedEmail = (user.email || '').trim().toLowerCase();
  if (!normalizedEmail || !user.emailVerified) {
    return false;
  }

  return DEVELOPER_EMAILS.some(
    (allowed) => allowed.trim().toLowerCase() === normalizedEmail
  );
}
