import type { IdeaRecommendation } from '../types';

export const IDEA_GREETING_MESSAGE = 'Hari ini udah ada ide belum?';

export const WRITING_IDEA_RECOMMENDATIONS: IdeaRecommendation[] = [
  {
    id: 'rec_payung_kuning',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Penumpang Terakhir di Halte Hujan',
    prompt:
      'Dua orang asing sama-sama menunggu angkutan terakhir yang terlambat 40 menit. Obrolan ringan tentang tas yang tertukar membuka rahasia kecil yang tak mereka duga.',
    openingLine:
      'Hujan baru saja reda ketika aku sadar tas kain di pangkuanku bukan milikku.',
  },
  {
    id: 'rec_kue_lebaran',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Resep yang Sengaja Disembunyikan',
    prompt:
      'Seorang cucu menemukan buku resep tulisan tangan neneknya dengan satu halaman terakhir yang dilipat rapat. Di balik lipatan itu bukan daftar bahan, melainkan alasan mengapa keluarga mereka pindah kota.',
    openingLine:
      'Di halaman paling belakang buku bersampul batik itu, tulisan Nenek tiba-tiba berubah menjadi kalimat pesan.',
  },
  {
    id: 'rec_surat_kos',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Penghuni Sebelumnya di Kamar 3B',
    prompt:
      'Saat membersihkan lemari kamar kos baru, penghuni baru menemukan daftar hal-hal yang disukai penghuni lama. Seminggu kemudian, ia menyadari salah satu kebiasaan itu mulai ia tiru.',
    openingLine:
      'Ada tempelan kertas kecil di bagian dalam pintu lemari: “Jangan lupa menyiram tanaman di jendela tiap Kamis.”',
  },
  {
    id: 'rec_opini_fokus',
    category: 'Artikel / Opini',
    genre: 'artikel',
    title: 'Mengapa Catatan Sederhana Lebih Menolong daripada Rencana Sempurna',
    prompt:
      'Banyak orang menunda memulai karya karena menunggu perangkat, waktu, atau suasana hati yang ideal. Tuliskan sudut pandangmu tentang kekuatan langkah kecil yang nyata.',
    openingLine:
      'Sering kali yang menghambat kita bukan kurangnya kemampuan, melainkan standar awal yang terlalu tinggi.',
  },
  {
    id: 'rec_opini_hening',
    category: 'Artikel / Opini',
    genre: 'artikel',
    title: 'Kehilangan Ruang Hening di Tengah Layar',
    prompt:
      'Di era notifikasi tanpa henti, momen bosan lima menit di ruang tunggu terasa langka. Bahas bagaimana momen diam itu sebenarnya menjadi tempat ide terbaik lahir.',
    openingLine:
      'Kapan terakhir kali kamu duduk menunggu tanpa langsung membuka ponsel?',
  },
  {
    id: 'rec_opini_membaca',
    category: 'Artikel / Opini',
    genre: 'artikel',
    title: 'Membaca Ulang Buku Lama saat Usia Bertambah',
    prompt:
      'Buku yang sama bisa terasa sangat berbeda ketika dibaca lima tahun kemudian. Ceritakan apa yang berubah: kalimat di bukunya, atau cara kita memaknai hidup.',
    openingLine:
      'Beberapa tahun lalu aku menganggap tokoh itu terlalu penakut; hari ini aku justru mengerti mengapa ia ragu.',
  },
  {
    id: 'rec_refleksi_suara',
    category: 'Refleksi Harian',
    genre: 'artikel',
    title: 'Satu Percakapan yang Masih Teringat Minggu Ini',
    prompt:
      'Ada kalimat sederhana dari orang terdekat—atau orang asing—yang diam-diam tinggal lama di pikiranmu. Uraikan apa yang membuat kalimat itu terasa bermakna.',
    openingLine:
      'Kalimatnya pendek sekali waktu itu, tapi entah mengapa terus kembali saat aku berjalan pulang.',
  },
  {
    id: 'rec_refleksi_tempat',
    category: 'Refleksi Harian',
    genre: 'artikel',
    title: 'Sudut Kota yang Selalu Membuatmu Merasa Pulang',
    prompt:
      'Deskripsikan satu tempat—warung kopi kecil, bangku taman, atau jalanan pagi—yang paling cepat menenangkan pikiranmu saat hari terasa penuh.',
    openingLine:
      'Setiap kali melewati belokan itu, langkahku selalu melambat dengan sendirinya.',
  },
  {
    id: 'rec_refleksi_barang',
    category: 'Refleksi Harian',
    genre: 'artikel',
    title: 'Benda Kecil yang Masih Disimpan Bertahun-Tahun',
    prompt:
      'Terkadang sebuah tiket kereta lama, pulpen usang, atau cangkir retak menyimpan cerita utuh tentang satu fase hidup kita. Tuliskan kenangan di balik benda itu.',
    openingLine:
      'Benda itu sebenarnya tidak lagi terpakai, tapi selalu ikut masuk ke dalam kotak setiap kali aku berpindah tempat.',
  },
  {
    id: 'rec_adegan_meja',
    category: 'Adegan / Bab',
    genre: 'adegan',
    title: 'Makan Malam dengan Satu Rahasia Besar',
    prompt:
      'Tulis adegan dua anggota keluarga makan malam seperti biasa, padahal salah satu dari mereka baru mengetahui rahasia besar dan menunggu waktu untuk bicara.',
    openingLine:
      'Suara sendok beradu dengan piring terdengar jauh lebih nyaring daripada biasanya.',
  },
  {
    id: 'rec_adegan_pintu',
    category: 'Adegan / Bab',
    genre: 'adegan',
    title: 'Pertemuan Kembali di Stasiun Tanpa Rencana',
    prompt:
      'Dua orang yang berjanji tidak akan saling mencari tiba-tiba berdiri di peron yang sama. Waktu kereta berangkat tinggal empat menit.',
    openingLine:
      'Aku mengenali jaketnya bahkan sebelum ia menoleh ke arah papan jadwal keberangkatan.',
  },
  {
    id: 'rec_adegan_kunci',
    category: 'Adegan / Bab',
    genre: 'adegan',
    title: 'Tiga Menit Sebelum Ruangan Ditutup',
    prompt:
      'Tokoh utamamu harus mengambil sesuatu dari ruangan yang sebentar lagi dikunci penjaga. Ia menemukannya, tetapi sesuatu di ruangan itu tidak berada di tempat semula.',
    openingLine:
      'Lampu lorong sudah dipadamkan setengah ketika tanganku akhirnya menyentuh gagang pintu.',
  },
  {
    id: 'rec_puisi_subuh',
    category: 'Puisi & Sketsa',
    genre: 'puisi',
    title: 'Lampu Teras Sebelum Subuh',
    prompt:
      'Tangkap suasana sunyi antara malam yang hampir selesai dan pagi yang belum benar-benar datang lewat aroma kopi, udara dingin, dan suara jalanan pertama.',
    openingLine:
      'Lampu teras masih menyala, menunggu embun selesai turun di daun mangga.',
  },
  {
    id: 'rec_puisi_perjalanan',
    category: 'Puisi & Sketsa',
    genre: 'puisi',
    title: 'Catatan dari Kursi Dekat Jendela',
    prompt:
      'Susun bait pendek dari apa yang terlintas di luar jendela kereta atau bus—lampu rumah orang asing, sawah gelap, dan bayangan sendiri di kaca.',
    openingLine:
      'Di kaca jendela, wajahku berjalan beriringan dengan tiang-tiang lampu yang tertinggal.',
  },
  {
    id: 'rec_cerpen_toko_jam',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Tukang Jam yang Menolak Memperbaiki Satu Arloji',
    prompt:
      'Seorang tukang servis jam tua selalu ramah menerima semua kerusakan, kecuali satu model arloji tertentu yang ia kenali dari masa lalunya.',
    openingLine:
      'Begitu melihat angka di balik tutup arloji itu, kacamata baca Pak Darmo langsung ia lepas pelan-pelan.',
  },
  {
    id: 'rec_opini_ritme',
    category: 'Artikel / Opini',
    genre: 'artikel',
    title: 'Belajar Berhenti Sejenak Tanpa Merasa Tertinggal',
    prompt:
      'Kita sering mengukur hari dari banyaknya hal yang dicentang. Tulis refleksi atau opini tentang bagaimana jeda singkat justru menjaga napas kreativitas.',
    openingLine:
      'Istirahat yang sengaja kita pilih terasa jauh berbeda dengan berhenti karena kehabisan tenaga.',
  },
  {
    id: 'rec_cerpen_tetangga',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Lampu Balkon di Seberang Jalan',
    prompt:
      'Setiap pukul sebelas malam, lampu balkon tetangga seberang selalu menyala selama tepat sepuluh menit. Suatu malam, lampu itu menyala di luar jam biasanya.',
    openingLine:
      'Sudah hampir dua tahun lampu di lantai tiga seberang selalu menyala tepat sebelum tengah malam—kecuali malam ini.',
  },
  {
    id: 'rec_refleksi_awal',
    category: 'Refleksi Harian',
    genre: 'artikel',
    title: 'Hal yang Ingin Kukatakan ke Diriku Setahun Lalu',
    prompt:
      'Bayangkan menulis surat singkat untuk dirimu sendiri di bulan yang sama tahun lalu. Apa kekhawatiran waktu itu yang ternyata sudah terlewati hari ini?',
    openingLine:
      'Kalau saja kamu tahu betapa banyak hal yang dulu kamu cemaskan ternyata berlalu dengan baik.',
  },
  {
    id: 'rec_cerpen_perpustakaan',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Catatan Tepi di Buku Pinjaman',
    prompt:
      'Seseorang meminjam novel tua dari perpustakaan daerah dan menemukan balasan tulisan pensil di margin halaman demi halaman. Ia mulai mencari tahu siapa pemilik tulisan itu.',
    openingLine:
      'Di halaman empat puluh dua, seseorang menuliskan kalimat kecil di tepi kertas: “Di bagian ini aku juga berhenti menangis.”',
  },
  {
    id: 'rec_adegan_hujan_atap',
    category: 'Adegan / Bab',
    genre: 'adegan',
    title: 'Menunggu Listrik Menyala di Teras Rumah',
    prompt:
      'Pemadaman listrik malam hari memaksa dua saudara yang lama canggung duduk berdua di teras dengan satu lilin. Dalam gelap, percakapan yang selama ini tertunda akhirnya terbuka.',
    openingLine:
      'Begitu seluruh kompleks mendadak gelap, hanya bunyi kipas yang melambat dan napas kami yang terdengar.',
  },
  {
    id: 'rec_opini_konsistensi',
    category: 'Artikel / Opini',
    genre: 'artikel',
    title: 'Sepuluh Menit Sehari yang Mengubah Kebiasaan',
    prompt:
      'Orang kerap meremehkan sesi menulis singkat karena merasa harus menunggu dua jam kosong. Jelaskan bagaimana kebiasaan kecil yang konsisten membentuk karya utuh.',
    openingLine:
      'Buku tebal jarang lahir dari satu akhir pekan yang panjang; ia tumbuh dari sepuluh menit yang tidak dibatalkan.',
  },
  {
    id: 'rec_puisi_pasar_pagi',
    category: 'Puisi & Sketsa',
    genre: 'puisi',
    title: 'Aroma Jahe di Sudut Pasar Pagi',
    prompt:
      'Abadikan gerakan cepat pagi hari: uap termos wedang, bunyi keranjang plastik, dan langkah orang-orang yang memulai hari sebelum matahari tinggi.',
    openingLine:
      'Uap jahe naik pelan dari gelas kaca, menyapa jaket tipis para penjemput pagi.',
  },
  {
    id: 'rec_cerpen_kunci_cadangan',
    category: 'Cerita Pendek',
    genre: 'cerpen',
    title: 'Paket Salah Alamat yang Tak Kunjung Diambil',
    prompt:
      'Sebuah paket kecil tanpa nama pengirim tertinggal di pos satpam selama berminggu-minggu. Ketika akhirnya dibuka bersama ketua RT, isinya justru mengarah pada kisah masa kecil warga lama.',
    openingLine:
      'Kardus seukuran buku saku itu sudah tiga kali berpindah rak di meja jaga sebelum akhirnya kami memutuskan membukanya.',
  },
  {
    id: 'rec_adegan_kafe_tutup',
    category: 'Adegan / Bab',
    genre: 'adegan',
    title: 'Lima Menit Setelah Kedai Ditutup',
    prompt:
      'Dua rekan kerja yang baru menyelesaikan proyek besar masih bertahan saat kursi-kursi mulai dinaikkan ke meja. Salah satu dari mereka mengajukan tawaran yang mengubah rencana tahun depan.',
    openingLine:
      'Barista sudah membalik papan tanda di pintu kaca menjadi “Tutup”, tetapi gelas kami masih setengah penuh.',
  },
  {
    id: 'rec_refleksi_kebiasaan',
    category: 'Refleksi Harian',
    genre: 'artikel',
    title: 'Kebiasaan Kecil yang Diam-Diam Menjaga Kewarasan',
    prompt:
      'Ceritakan satu rutinitas sederhana—merapikan meja sebelum tidur, jalan kaki sore, atau menulis tiga baris syukur—yang membantumu tetap tenang saat jadwal padat.',
    openingLine:
      'Tidak ada yang tampak istimewa dari kegiatan itu, sampai aku melewatkannya selama tiga hari berturut-turut.',
  },
];

export function pickIdeaRecommendations(
  excludeIds: string[] = [],
  count = 3
): IdeaRecommendation[] {
  const excluded = new Set(excludeIds);
  const freshPool = WRITING_IDEA_RECOMMENDATIONS.filter((item) => !excluded.has(item.id));
  const source = freshPool.length >= count ? freshPool : [...WRITING_IDEA_RECOMMENDATIONS];

  // Fisher-Yates shuffle on a copy
  const copy = [...source];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  if (count >= copy.length) {
    return copy.slice(0, count);
  }

  // Prefer distinct categories in a small selection when available
  const picked: IdeaRecommendation[] = [];
  const usedCategories = new Set<string>();

  for (const item of copy) {
    if (picked.length >= count) break;
    if (!usedCategories.has(item.category)) {
      picked.push(item);
      usedCategories.add(item.category);
    }
  }

  for (const item of copy) {
    if (picked.length >= count) break;
    if (!picked.some((existing) => existing.id === item.id)) {
      picked.push(item);
    }
  }

  return picked;
}
