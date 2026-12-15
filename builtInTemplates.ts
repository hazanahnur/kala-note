import type { BuiltInTemplate, CustomTemplate, Genre } from '../types';
import { sanitizeRichHtml } from '../utils/richText';

export const MOOD_OPTIONS = [
  { id: 'tenang', label: 'Tenang', iconName: 'Leaf' },
  { id: 'hangat', label: 'Hangat', iconName: 'Sun' },
  { id: 'lelah', label: 'Lelah', iconName: 'Cloud' },
  { id: 'resah', label: 'Resah', iconName: 'Wind' },
  { id: 'penuh_harap', label: 'Penuh Harap', iconName: 'Sunrise' },
  { id: 'sendu', label: 'Sendu', iconName: 'CloudRain' },
  { id: 'bersemangat', label: 'Bersemangat', iconName: 'Flame' },
  { id: 'bingung', label: 'Bingung', iconName: 'Compass' },
] as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function paragraphsToHtml(rawText: string): string {
  return rawText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block
        .split('\n')
        .map((line) => escapeHtml(line.trim()))
        .join('<br>');
      return `<p>${lines}</p>`;
    })
    .join('');
}

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'builtin_cerpen',
    name: 'Cerita Pendek / Fiksi',
    genre: 'cerpen',
    defaultGenre: 'cerpen',
    description:
      'Panduan terstruktur untuk merancang cerpen atau fiksi pendek dari tokoh, konflik, hingga penyelesaian.',
    starterHtml:
      '<h2>Adegan Pembuka</h2><p>Mulai dari momen kecil atau aksi nyata yang langsung memperkenalkan tokoh dan suasananya.</p><h2>Konflik Utama</h2><p>Gambarkan hambatan atau dilema yang membuat keinginan tokoh sulit terwujud.</p><h2>Titik Balik &amp; Klimaks</h2><p>Saat tokoh harus memilih atau menghadapi konsekuensi paling menentukan.</p><h2>Penyelesaian</h2><p>Bagaimana keadaan setelah badai reda, dan perubahan halus apa yang tertinggal?</p>',
    fields: [
      {
        id: 'judul',
        label: 'Judul Cerpen',
        hint: 'Boleh judul sementara yang mewakili suasana atau benda penting dalam cerita.',
        example: 'Payung Biru di Terminal Sore',
        kind: 'text',
      },
      {
        id: 'tokoh_utama',
        label: 'Tokoh Utama',
        hint: 'Siapa dia? Tulis nama, usia atau kesehariannya, dan satu sifat khas.',
        example: 'Raka (22), petugas loket terminal yang selalu membawa buku catatan kecil.',
        kind: 'textarea',
      },
      {
        id: 'keinginan_tokoh',
        label: 'Keinginan Tokoh',
        hint: 'Apa yang sangat ingin dicapai atau dipertahankan tokoh saat ini?',
        example: 'Ia ingin mengembalikan payung milik penumpang lansia sebelum bus terakhir berangkat.',
        kind: 'textarea',
      },
      {
        id: 'latar',
        label: 'Latar Tempat & Waktu',
        hint: 'Di mana dan kapan cerita berlangsung? Sertakan detail kecil suasananya.',
        example: 'Terminal antarkota saat hujan gerimis menjelang magrib, bau aspal basah dan gorengan.',
        kind: 'textarea',
      },
      {
        id: 'pembuka',
        label: 'Adegan Pembuka',
        hint: 'Mulai langsung dari tindakan kecil atau kejadian yang menarik perhatian pembaca.',
        example: 'Raka menemukan payung biru tertinggal di bangku besi tepat ketika peluit bus berbunyi.',
        kind: 'textarea',
      },
      {
        id: 'konflik',
        label: 'Konflik Utama',
        hint: 'Hambatan apa yang membuat keinginan tokoh tidak mudah terwujud?',
        example: 'Pemilik payung sudah naik bus, sementara Raka tidak boleh meninggalkan loketnya yang ramai.',
        kind: 'textarea',
      },
      {
        id: 'klimaks',
        label: 'Klimaks',
        hint: 'Titik paling menentukan saat tokoh harus mengambil keputusan.',
        example: 'Raka menitipkan loket sebentar ke rekannya dan berlari menembus hujan sebelum gerbang keluar ditutup.',
        kind: 'textarea',
      },
      {
        id: 'penyelesaian',
        label: 'Penyelesaian',
        hint: 'Bagaimana keadaan setelah klimaks, dan perubahan kecil apa yang dirasakan tokoh?',
        example: 'Payung berhasil dikembalikan; pemiliknya menyelipkan secarik doa pendek yang membuat Raka tersenyum pulang.',
        kind: 'textarea',
      },
    ],
  },
  {
    id: 'builtin_artikel',
    name: 'Artikel / Opini',
    genre: 'artikel',
    defaultGenre: 'artikel',
    description:
      'Struktur tulisan opini, esai, atau artikel informatif yang runtut, berargumen jelas, dan nyaman dibaca.',
    starterHtml:
      '<h2>Pembuka &amp; Sudut Pandang</h2><p>Awali dengan pengamatan dekat, fenomena nyata, atau pertanyaan utama yang ingin dijawab.</p><h2>Gagasan Utama 1</h2><p>Uraikan argumen pertama disertai contoh konkret atau pengalaman nyata.</p><h2>Gagasan Utama 2</h2><p>Lanjutkan dengan sudut pandang pendukung atau perbandingan yang memperjelas isi.</p><h2>Kesimpulan &amp; Ajakan</h2><p>Rangkum pesan inti dan tinggalkan satu langkah atau renungan kecil bagi pembaca.</p>',
    fields: [
      {
        id: 'judul',
        label: 'Judul Artikel atau Opini',
        hint: 'Buat judul yang jujur, spesifik, dan langsung memberi gambaran isi.',
        example: 'Kenapa Menulis 10 Menit Sehari Lebih Mudah Bertahan daripada Target 1000 Kata',
        kind: 'text',
      },
      {
        id: 'pembaca_sasaran',
        label: 'Pembaca Sasaran',
        hint: 'Tulisan ini paling cocok dibaca siapa dan dalam situasi apa?',
        example: 'Penulis pemula yang sering berhenti di tengah jalan karena merasa tulisannya belum bagus.',
        kind: 'text',
      },
      {
        id: 'masalah',
        label: 'Masalah atau Isu Utama',
        hint: 'Apa kegelisahan, fenomena, atau persoalan nyata yang ingin kamu bahas?',
        example: 'Banyak orang menunda menulis karena memasang target terlalu tinggi di hari pertama.',
        kind: 'textarea',
      },
      {
        id: 'pembuka',
        label: 'Pembuka',
        hint: 'Awali dengan pengamatan sehari-hari, cerita singkat, atau pertanyaan yang dekat dengan pembaca.',
        example: 'Halaman kosong sering terasa menakutkan bukan karena kita tidak punya cerita, melainkan karena kita ingin langsung sempurna.',
        kind: 'textarea',
      },
      {
        id: 'poin_1',
        label: 'Poin Utama 1 & Bukti/Contoh',
        hint: 'Tuliskan gagasan pertama disertai contoh konkret atau pengalaman pribadi.',
        example: 'Target kecil menurunkan rasa berat memulai. Contohnya, menulis satu paragraf setelah minum teh sore jauh lebih mudah diulang.',
        kind: 'textarea',
      },
      {
        id: 'poin_2',
        label: 'Poin Utama 2 & Bukti/Contoh',
        hint: 'Tuliskan gagasan kedua disertai bukti, pengamatan, atau contoh nyata.',
        example: 'Konsistensi datang dari rasa aman, bukan paksaan. Saat catatan tidak dinilai bagus atau buruk, ide mengalir lebih lancar.',
        kind: 'textarea',
      },
      {
        id: 'poin_3',
        label: 'Poin Utama 3 & Bukti/Contoh',
        hint: 'Tuliskan gagasan ketiga yang melengkapi dua poin sebelumnya.',
        example: 'Draf pertama hanya bertugas menangkap gagasan; perbaikan bisa menyusul besok dengan kepala lebih segar.',
        kind: 'textarea',
      },
      {
        id: 'sumber',
        label: 'Sumber / Rujukan',
        hint: 'Catat buku, artikel, wawancara, atau pengalaman pribadi yang mendasari tulisanmu.',
        example: 'Pengalaman pribadi selama 3 bulan mencatat harian + esai tentang kebiasaan menulis rutin.',
        kind: 'textarea',
      },
      {
        id: 'kesimpulan',
        label: 'Kesimpulan',
        hint: 'Rangkum inti tulisanmu dalam 2-3 kalimat yang jernih.',
        example: 'Menulis tidak harus menunggu waktu luang panjang. Sepuluh menit yang tenang sudah cukup untuk menjaga cerita tetap hidup.',
        kind: 'textarea',
      },
      {
        id: 'ajakan',
        label: 'Ajakan untuk Pembaca',
        hint: 'Langkah kecil apa yang ingin kamu tawarkan kepada pembaca setelah selesai membaca?',
        example: 'Coba buka buku catatanmu malam ini dan tulis tiga kalimat tentang satu hal kecil yang kamu lihat hari ini.',
        kind: 'textarea',
      },
    ],
  },
  {
    id: 'builtin_refleksi',
    name: 'Catatan Harian / Refleksi',
    genre: 'lainnya',
    defaultGenre: 'artikel',
    description:
      'Ruang tenang untuk merangkum peristiwa hari ini, perasaan yang tertinggal, dan hal kecil yang layak disyukuri.',
    starterHtml:
      '<h2>Hal yang Terjadi Hari Ini</h2><p>Ceritakan satu atau dua kejadian yang paling membekas hari ini, tanpa perlu terburu-buru merapikan kalimatnya.</p><h2>Perasaan &amp; Pikiran</h2><p>Apa yang terasa hangat, berat, atau melegakan dari kejadian tersebut?</p><h2>Hal Kecil yang Disyukuri</h2><p>Tuliskan hal sederhana yang ingin kamu ingat di lain hari.</p><h2>Langkah Besok</h2><p>Satu niat ringan untuk diri sendiri besok pagi.</p>',
    fields: [
      {
        id: 'judul',
        label: 'Judul Catatan',
        hint: 'Bisa berupa tanggal atau satu frasa yang mewakili harimu.',
        example: 'Sore yang Lebih Pelan Setelah Hujan Reda',
        kind: 'text',
      },
      {
        id: 'momen',
        label: 'Momen yang Paling Membekas',
        hint: 'Peristiwa atau percakapan apa yang paling teringat hari ini?',
        example: 'Mengobrol sebentar dengan teman lama di warung kopi dekat stasiun setelah hampir setahun tidak bertemu.',
        kind: 'textarea',
      },
      {
        id: 'perasaan',
        label: 'Apa yang Kurasakan',
        hint: 'Jujur saja pada diri sendiri—apa emosi utama yang muncul dan mengapa?',
        example: 'Awalnya canggung dan lelah, lalu perlahan lega karena ternyata kami masih bisa tertawa tentang hal-hal kecil.',
        kind: 'textarea',
      },
      {
        id: 'pelajaran',
        label: 'Hal yang Disyukuri atau Dipelajari',
        hint: 'Catat satu hal baik atau pelajaran pelan dari hari ini.',
        example: 'Tidak semua hal harus selesai hari ini; memberi ruang istirahat juga bagian dari berjalan maju.',
        kind: 'textarea',
      },
      {
        id: 'penutup',
        label: 'Pesan untuk Diri Sendiri Besok',
        hint: 'Satu kalimat pengingat lembut saat membuka hari berikutnya.',
        example: 'Mulai pelan saja besok pagi, cukup satu pekerjaan penting diselesaikan dengan tenang.',
        kind: 'textarea',
      },
    ],
  },
  {
    id: 'builtin_bab',
    name: 'Kerangka Bab / Storyboard',
    genre: 'cerpen',
    defaultGenre: 'adegan',
    description:
      'Peta ringkas untuk merancang satu bab novel atau adegan agar tujuan adegan, dialog kunci, dan alurnya tetap terjaga.',
    starterHtml:
      '<h2>Tujuan Bab &amp; Perubahan</h2><p>Apa yang berubah pada tokoh atau situasi antara awal bab dan akhir bab ini?</p><h2>Suasana &amp; Latar Adegan</h2><p>Lokasi, waktu, detail indera, dan tokoh yang terlibat di adegan ini.</p><h2>Alur Kejadian &amp; Ketegangan</h2><p>Urutan peristiwa utama, hambatan kecil, atau dialog penting yang mendorong cerita.</p><h2>Penutup / Jembatan ke Bab Berikutnya</h2><p>Pertanyaan, keputusan, atau adegan penggantung menuju bab selanjutnya.</p>',
    fields: [
      {
        id: 'judul',
        label: 'Judul atau Nomor Bab',
        hint: 'Tulis nama bab atau kode adegan sementara.',
        example: 'Bab 4 — Surat yang Belum Terkirim',
        kind: 'text',
      },
      {
        id: 'tujuan_bab',
        label: 'Tujuan Bab (Apa yang Berubah?)',
        hint: 'Setelah bab ini selesai, informasi, hubungan, atau keputusan apa yang berubah?',
        example: 'Nadia akhirnya mengetahui bahwa kakaknya tidak pernah pergi ke luar kota, melainkan bekerja di pelabuhan.',
        kind: 'textarea',
      },
      {
        id: 'latar_tokoh',
        label: 'Tokoh Hadir & Latar Adegan',
        hint: 'Siapa saja di adegan ini, di mana lokasinya, dan bagaimana atmosfernya?',
        example: 'Nadia dan Pak Harto di ruang arsip gudang kayu pada siang hari yang pengap.',
        kind: 'textarea',
      },
      {
        id: 'inti_adegan',
        label: 'Pemicu & Ketegangan Adegan',
        hint: 'Apa yang memicu adegan bergerak dan konflik kecil apa yang muncul?',
        example: 'Pak Harto ragu menyerahkan buku absen lama; Nadia harus membuktikan bahwa ia keluarga yang bisa dipercaya.',
        kind: 'textarea',
      },
      {
        id: 'dialog_kunci',
        label: 'Kutipan atau Dialog Kunci',
        hint: 'Satu-dua baris dialog atau momen emosional yang menjadi jangkar bab ini.',
        example: '“Kalau kamu memang mencarinya, jangan datang hanya dengan pertanyaan—bawa juga keberanian mendengar jawabannya.”',
        kind: 'textarea',
      },
      {
        id: 'jembatan',
        label: 'Jembatan ke Bab Berikutnya',
        hint: 'Bagaimana bab ini ditutup agar pembaca ingin membuka halaman selanjutnya?',
        example: 'Nadia menemukan alamat dermaga ketiga di halaman terakhir buku absen.',
        kind: 'textarea',
      },
    ],
  },
  {
    id: 'builtin_ide_cepat',
    name: 'Catatan Ide Cepat',
    genre: 'lainnya',
    defaultGenre: 'cerpen',
    description:
      'Format ringkas untuk menangkap percikan ide sebelum menguap, lalu mengembangkannya pelan-pelan.',
    starterHtml:
      '<h2>Percikan Inti Ide</h2><p>Tuliskan gagasan utamanya dalam 1–2 kalimat tanpa khawatir soal gaya bahasa.</p><h2>Mengapa Ide Ini Menarik?</h2><p>Konflik, pertanyaan, atau emosi apa yang ingin kamu gali dari gagasan ini?</p><h2>Arah Pengembangan Awal</h2><ul><li><p>Tokoh atau sudut pandang yang cocok:</p></li><li><p>Bentuk tulisan (cerpen, artikel, atau bab):</p></li><li><p>Adegan atau kalimat pertama yang terlintas:</p></li></ul>',
    fields: [
      {
        id: 'judul',
        label: 'Judul Singkat Ide',
        hint: 'Beri nama pendek agar mudah dikenali nanti.',
        example: 'Toko Jam yang Hanya Menerima Jam Rusak',
        kind: 'text',
      },
      {
        id: 'percikan',
        label: 'Percikan Utama (1–2 Kalimat)',
        hint: 'Tangkap inti ceritanya atau gagasannya sesingkat mungkin.',
        example: 'Seorang reparasi jam tua diam-diam mencatat kenangan di balik setiap jam yang dititipkan pelanggannya.',
        kind: 'textarea',
      },
      {
        id: 'daya_tarik',
        label: 'Kenapa Ide Ini Menarik?',
        hint: 'Rasa penasaran atau pesan apa yang membuatmu ingin menulisnya?',
        example: 'Menyentuh tema kehilangan waktu, kesetiaan, dan cerita kecil di balik benda sehari-hari.',
        kind: 'textarea',
      },
      {
        id: 'pengembangan',
        label: 'Arah Pengembangan Awal',
        hint: 'Tulis satu adegan, tokoh, atau kalimat pembuka yang langsung terlintas.',
        example: 'Bisa dimulai saat seorang anak muda membawa jam dinding mati yang masih berdetak setiap pukul tiga pagi.',
        kind: 'textarea',
      },
    ],
  },
  {
    id: 'builtin_puisi',
    name: 'Kerangka Puisi',
    genre: 'puisi',
    defaultGenre: 'puisi',
    description:
      'Latih kepekaan rasa dan lima indera sebelum merangkai bait-bait puisi.',
    starterHtml:
      '<h2>Bait 1 — Citraan Pembuka</h2><p>Gambarkan satu benda, suara, atau aroma yang memanggil ingatan.</p><h2>Bait 2 — Ruang Perasaan</h2><p>Hubungkan suasana luar tadi dengan emosi yang diam-diam ingin disampaikan.</p><h2>Bait 3 — Gema Penutup</h2><p>Tutup dengan satu baris singkat yang tinggal lebih lama di kepala pembaca.</p>',
    fields: [
      {
        id: 'tema',
        label: 'Tema',
        hint: 'Tentang apa puisi ini secara garis besar?',
        example: 'Pulang ke rumah lama setelah lama merantau.',
        kind: 'text',
      },
      {
        id: 'perasaan',
        label: 'Perasaan Utama',
        hint: 'Emosi apa yang ingin kamu titipkan di balik kata-kata?',
        example: 'Rindu yang tenang bercampur haru melihat hal-hal kecil yang tidak berubah.',
        kind: 'text',
      },
      {
        id: 'citraan_indera',
        label: '5 Citraan Indera',
        hint: 'Isi apa yang dilihat, didengar, dicium, diraba, atau dicecap agar puisimu terasa hidup.',
        example: 'Lihat: cat pagar pudar · Dengar: gemericik keran · Cium: bau tanah basah · Raba: kayu pintu hangat · Cecap: teh melati tawar.',
        kind: 'senses',
      },
      {
        id: 'pilihan_bentuk',
        label: 'Pilihan Bentuk',
        hint: 'Pilih bentuk puisi yang paling nyaman untukmu saat ini.',
        example: 'Puisi bebas tanpa ikatan rima kaku.',
        kind: 'select',
        options: [
          { value: 'bebas', label: 'Puisi Bebas' },
          { value: 'pantun', label: 'Pantun (a-b-a-b)' },
          { value: 'berima', label: 'Puisi Berima Bebas' },
        ],
      },
      {
        id: 'bait',
        label: 'Susunan Bait',
        hint: 'Rangkai baris-baris awal dari citraan indera dan perasaanmu tadi.',
        example: 'Pagar kayu masih menyimpan warna senja lama,\nsaat langkahku berhenti di depan keran yang menetes pelan.\nIbu menyeduh melati tanpa banyak tanya,\nhanya hangat cangkir yang menjawab rindu bertahun-tahun.',
        kind: 'textarea',
      },
      {
        id: 'judul',
        label: 'Judul Puisi',
        hint: 'Pilih judul yang ringkas setelah melihat bait yang sudah jadi.',
        example: 'Teh Melati di Beranda Lama',
        kind: 'text',
      },
    ],
  },
  {
    id: 'builtin_content',
    name: 'Content',
    genre: 'lainnya',
    defaultGenre: 'artikel',
    description:
      'Kerangka praktis untuk menyusun konten digital mulai dari hook pembuka, inti gagasan, CTA, caption, hingga referensi.',
    fields: [
      {
        id: 'hook',
        label: 'Hook',
        hint: 'Kalimat, visual, atau pertanyaan pembuka yang langsung menarik perhatian di detik pertama.',
        example: 'Kenapa banyak draf bagus berhenti di paragraf kedua—padahal idenya sudah kuat?',
        kind: 'textarea',
      },
      {
        id: 'inti_cerita',
        label: 'Inti Cerita / Gagasan / Isi',
        hint: 'Uraikan pesan utama, cerita singkat, poin kunci, atau alur isi konten secara runtut.',
        example:
          '1. Masalah: terlalu cepat mengedit saat ide baru turun.\n2. Perubahan: pisahkan sesi menulis dan sesi merapikan kalimat.\n3. Hasil: tulisan terasa lebih jujur dan selesai tepat waktu.',
        kind: 'textarea',
      },
      {
        id: 'cta',
        label: 'CTA',
        hint: 'Ajakan jelas setelah pembaca atau penonton menyimak konten (simpan, bagikan, atau tulis komentar).',
        example:
          'Simpan kerangka ini untuk sesi menulismu berikutnya, dan tulis topik kontenmu di kolom komentar.',
        kind: 'textarea',
      },
      {
        id: 'caption',
        label: 'Caption',
        hint: 'Teks pendamping unggahan untuk memperjelas konteks, cerita di balik layar, atau pesan penutup.',
        example:
          'Tidak semua tulisan harus langsung sempurna saat pertama kali ditulis. Beri ruang bagi kalimat pertamamu untuk bernapas.',
        kind: 'textarea',
      },
      {
        id: 'format_content',
        label: 'Format Content',
        hint: 'Tentukan bentuk penyajiannya, misalnya Carousel, Reels / Video Pendek, Utas (Thread), atau Artikel Singkat.',
        example: 'Carousel 6 slide bernuansa hangat, atau Reels berdurasi 45 detik.',
        kind: 'text',
      },
      {
        id: 'referensi_konten',
        label: 'Referensi Konten',
        hint: 'Catat tautan, catatan riset, atau inspirasi gaya visual/penceritaan yang menjadi acuan.',
        example: 'Catatan Jurnal Cerita minggu lalu + contoh gaya bercerita esai pendek.',
        kind: 'textarea',
      },
    ],
  },
];

export function resolveTemplateWritingGenre(tpl: BuiltInTemplate | CustomTemplate): Genre {
  if ('defaultGenre' in tpl && tpl.defaultGenre) {
    return tpl.defaultGenre;
  }
  if (tpl.genre === 'lainnya') return 'cerpen';
  return tpl.genre;
}

function buildSectionBoxHtml(options: {
  number?: string | number;
  label: string;
  hint?: string;
  innerHtml?: string;
}): string {
  const numStr =
    options.number !== undefined && options.number !== '' ? String(options.number) : '';
  const attrs = ['data-template-section="1"'];
  if (numStr) {
    attrs.push(`data-section-number="${escapeHtml(numStr)}"`);
  }
  attrs.push(`data-section-label="${escapeHtml(options.label)}"`);
  if (options.hint?.trim()) {
    attrs.push(`data-section-hint="${escapeHtml(options.hint.trim())}"`);
  }
  const body = options.innerHtml?.trim() ? options.innerHtml : '<p></p>';
  return `<div ${attrs.join(' ')}>${body}</div>`;
}

export function buildQuickTemplateDraft(tpl: BuiltInTemplate | CustomTemplate): {
  title: string;
  content: string;
  notes: string;
  genre: Genre;
  templateName: string;
} {
  const genre = resolveTemplateWritingGenre(tpl);
  const bodyFields = tpl.fields.filter((f) => f.id !== 'judul');
  const fieldsToRender = bodyFields.length > 0 ? bodyFields : tpl.fields;

  const sectionsHtml = fieldsToRender
    .map((f, idx) =>
      buildSectionBoxHtml({
        number: idx + 1,
        label: f.label,
        hint: f.hint,
        innerHtml: '<p></p>',
      })
    )
    .join('');

  return {
    title: `${tpl.name} Baru`,
    content: sanitizeRichHtml(sectionsHtml || '<p></p>'),
    notes: `Disusun dari template: ${tpl.name}${tpl.description ? `\n${tpl.description}` : ''}`,
    genre,
    templateName: tpl.name,
  };
}

export function compileTemplateToDraft(
  templateName: string,
  genre: Genre,
  fields: Array<{
    id: string;
    label: string;
    hint?: string;
    kind?: 'text' | 'textarea' | 'select' | 'senses';
    options?: Array<{ value: string; label: string }>;
  }>,
  values: Record<string, string>,
  senseValues: {
    penglihatan: string;
    pendengaran: string;
    penciuman: string;
    perabaan: string;
    pengecapan: string;
  },
  fallbackStarterHtml?: string
): { title: string; content: string; notes: string } {
  const titleCandidate =
    values.judul?.trim() ||
    values.tema?.trim() ||
    `${templateName} Baru`;

  const noteLines: string[] = [`Disusun dari template: ${templateName}`];
  const htmlSections: string[] = [];

  const bodyFields = fields.filter((f) => f.id !== 'judul');
  const fieldsToRender = bodyFields.length > 0 ? bodyFields : fields;

  fieldsToRender.forEach((f, idx) => {
    let innerHtml = '<p></p>';

    if (f.kind === 'senses' || f.id === 'citraan_indera') {
      const senses = [
        senseValues.penglihatan && `Penglihatan: ${senseValues.penglihatan}`,
        senseValues.pendengaran && `Pendengaran: ${senseValues.pendengaran}`,
        senseValues.penciuman && `Penciuman: ${senseValues.penciuman}`,
        senseValues.perabaan && `Perabaan: ${senseValues.perabaan}`,
        senseValues.pengecapan && `Pengecapan: ${senseValues.pengecapan}`,
      ].filter(Boolean);

      if (senses.length > 0) {
        noteLines.push(`\n${f.label}:\n${senses.join('\n')}`);
        innerHtml = senses.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
      }
    } else {
      const rawVal = (values[f.id] || '').trim();
      if (rawVal) {
        const displayVal =
          f.kind === 'select' && f.options
            ? f.options.find((opt) => opt.value === rawVal)?.label || rawVal
            : rawVal;
        noteLines.push(`\n${f.label}:\n${displayVal}`);
        innerHtml = paragraphsToHtml(displayVal) || '<p></p>';
      }
    }

    htmlSections.push(
      buildSectionBoxHtml({
        number: idx + 1,
        label: f.label,
        hint: f.hint,
        innerHtml,
      })
    );
  });

  if (genre === 'puisi' && values.tema?.trim()) {
    noteLines.push(`\nTema: ${values.tema.trim()}`);
  }

  const combinedHtml = htmlSections.join('') || fallbackStarterHtml || '<p></p>';

  return {
    title: titleCandidate.slice(0, 200),
    content: sanitizeRichHtml(combinedHtml),
    notes: noteLines.join('\n'),
  };
}
