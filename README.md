# GasCatet

GasCatet adalah aplikasi web untuk mencatat aktivitas operasional harian dan waktu kerja. Aplikasi dibuat dengan Nuxt 4, Vue 3, TypeScript, dan Supabase.

## Fitur

- Login dan pendaftaran akun menggunakan Supabase Auth.
- Dashboard aktivitas hari ini dengan timer yang menghitung durasi dari sesi kerja.
- Mulai cepat dari preset aktivitas, serta jeda, lanjutkan, ganti, dan selesaikan aktivitas.
- Riwayat aktivitas dan sesi waktu, termasuk pencatatan manual, pengeditan catatan/kendala, serta penghapusan aktivitas dengan konfirmasi.
- Rekap durasi aktivitas berdasarkan periode dan kategori.
- Salin ringkasan aktivitas untuk WhatsApp, atau unduh laporan Excel (.xlsx) dan CSV.
- Pengaturan profil dan pengelolaan preset aktivitas.
- Jadwal jam kerja, istirahat terjadwal, dan hari kerja untuk konteks persentase laporan.
- Tampilan responsif untuk ponsel, tablet, dan desktop.
- Dapat dipasang sebagai aplikasi di ponsel melalui Chrome.
- Row Level Security (RLS) Supabase untuk membatasi akses data pengguna.

## Teknologi

- Nuxt 4 dan Vue 3
- TypeScript
- Supabase Auth dan PostgreSQL
- Tailwind CSS 4 dan shadcn-vue

## Persyaratan

- Node.js yang didukung oleh versi Nuxt di project: 22.22.3+, 24.15.0+, atau 26+
- npm
- Project Supabase
- Docker, jika ingin menjalankan Supabase secara lokal

Aplikasi dapat dipasang dari Chrome pada koneksi HTTPS. Di ponsel Android, buka menu Chrome lalu pilih **Install app** atau **Add to Home screen**.

## Instalasi

1. Clone repository dan masuk ke folder project:

   ```powershell
   git clone https://github.com/andriscreen/gascatet.git
   cd gascatet
   ```

2. Pasang dependency:

   ```powershell
   npm ci
   ```

3. Buat file `.env` dari template:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Isi konfigurasi Supabase di `.env`:

   ```dotenv
   NUXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NUXT_PUBLIC_SUPABASE_KEY=your-publishable-or-anon-key
   ```

   Gunakan publishable key atau anon key Supabase. Jangan gunakan atau membagikan `service_role` key di aplikasi client.

5. Siapkan database Supabase. Untuk project hosted:

   ```powershell
   npx supabase login
   npx supabase link --project-ref your-project-ref
   npx supabase db push
   ```

   Migration aplikasi tersedia di `supabase/migrations/`. Untuk Supabase lokal, jalankan Docker terlebih dahulu, lalu:

   ```powershell
   npx supabase start
   npx supabase db reset
   ```

6. Jalankan aplikasi:

   ```powershell
   npm run dev
   ```

   Buka `http://localhost:3000`.

Pastikan URL lokal dan URL deployment terdaftar pada konfigurasi URL Supabase Auth, termasuk Site URL dan redirect URLs.

## Perintah

```powershell
npm run dev        # Menjalankan development server
npm run typecheck  # Memeriksa tipe TypeScript
npm run build      # Membuat production build
npm run preview    # Menjalankan production build secara lokal
```

## Deployment ke Vercel

1. Import repository ini ke Vercel.
2. Tambahkan `NUXT_PUBLIC_SUPABASE_URL` dan `NUXT_PUBLIC_SUPABASE_KEY` pada Environment Variables.
3. Pastikan Site URL dan redirect URLs Supabase Auth mencakup domain Vercel.
4. Deploy menggunakan konfigurasi Nuxt yang terdeteksi otomatis.

## Lisensi

GasCatet menggunakan lisensi MIT. Lihat file [LICENSE](./LICENSE).
