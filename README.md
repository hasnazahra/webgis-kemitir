# AquaGIS — WebGIS Kebutuhan Air Bersih Desa Kemitir

WebGIS statis berbasis HTML, CSS, JavaScript, dan Leaflet. Aplikasi ini menggunakan tujuh layer hasil konversi dari SHP yang diberikan menjadi GeoJSON agar dapat ditampilkan langsung di browser.

## Isi aplikasi

- Dashboard statistik penduduk dan kebutuhan air harian.
- Peta interaktif Leaflet dengan peta dasar Esri World Imagery.
- Layer batas RT/area, 29 titik sumber air, serta buffer 100 m, 200 m, 400 m, 600 m, dan 1 km.
- Empat poligon dengan `Jml_warga = 0` tetap dipertahankan dan ditampilkan tanpa isian (transparan), hanya garis batas.
- Statistik, grafik, dan tabel kebutuhan air hanya menghitung 14 fitur dengan `Jml_warga > 0`.
- Detail objek ketika poligon, titik sumber air, atau buffer diklik.
- Pencarian RT dan sumber air.
- Unduh tabel kebutuhan air per RT dalam CSV.
- Layout responsif untuk desktop dan ponsel.

## Data yang digunakan

| File GeoJSON | Jumlah fitur |
|---|---:|
| `data/batas_rt.geojson` | 18 |
| `data/titik_sumber_air.geojson` | 29 |
| `data/buffer_100m.geojson` | 29 |
| `data/buffer_200m.geojson` | 29 |
| `data/buffer_400m.geojson` | 29 |
| `data/buffer_600m.geojson` | 29 |
| `data/buffer_1km.geojson` | 29 |

SHP sumber menggunakan WGS 84 / UTM Zone 49S (EPSG:32749). GeoJSON pada aplikasi sudah ditransformasikan ke WGS 84 (EPSG:4326) untuk Leaflet.

## Menjalankan di komputer melalui VS Code

Jangan membuka `index.html` dengan alamat `file://`, karena browser dapat memblokir pembacaan GeoJSON melalui `fetch`.

**Pilihan 1 — Live Server**

1. Ekstrak ZIP proyek.
2. Buka folder `webgis-kemitir` di VS Code.
3. Pasang ekstensi **Live Server** jika belum ada.
4. Klik kanan `index.html` → **Open with Live Server**.

**Pilihan 2 — Python**

Buka terminal pada folder proyek, lalu jalankan:

```bash
python -m http.server 5500
```

Buka `http://localhost:5500` pada browser.

## Deploy gratis melalui GitHub dan Vercel

1. Buat repository baru di akun GitHub personal, misalnya `webgis-kebutuhan-air-kemitir`.
2. Upload seluruh isi folder proyek ini ke root repository (pastikan `index.html` berada di root, bukan di dalam subfolder tambahan).
3. Buka Vercel dan masuk menggunakan akun GitHub yang sama.
4. Pilih **Add New → Project**, lalu **Import** repository tersebut.
5. Pada konfigurasi proyek, pilih **Framework Preset: Other**.
6. Karena ini aplikasi statis, kosongkan Build Command dan Install Command. Atur Output Directory menjadi `.` jika diminta.
7. Klik **Deploy**.
8. Setelah deployment berhasil, Vercel akan memberikan URL publik. Setiap `git push` ke branch produksi dapat memicu deployment baru.

## Catatan metodologi dan interpretasi

1. Kebutuhan air dihitung/ditampilkan dari atribut sumber `air_RT_l_d` dan `air_l_day`. Nilai per kapita pada data saat ini adalah 43,99 liter/orang/hari. Aplikasi tidak menggantinya dengan standar 60 liter/orang/hari.
2. Klasifikasi `Kelas 1`, `Kelas 2`, dan `Kelas 3` divisualisasikan sebagai Rendah, Sedang, dan Tinggi. Klasifikasi ini bersifat relatif terhadap data kebutuhan air dan bukan ukuran kecukupan pasokan.
3. Atribut `t_tempuh` pada buffer ditampilkan persis seperti yang tersedia pada SHP. Aplikasi tidak menghitung ulang waktu tempuh.
4. Buffer menunjukkan jarak geometris. Buffer bukan analisis rute jaringan jalan dan tidak memperhitungkan medan, perjalanan pulang-pergi, atau antrean.
5. Acuan WHO/JMP yang dijelaskan dalam proposal membedakan layanan dasar dan terbatas berdasarkan waktu pengambilan air pulang-pergi termasuk antre. Oleh karena itu, nilai estimasi `t_tempuh` dari layer tidak boleh langsung dianggap sebagai pengukuran waktu layanan WHO yang terverifikasi.
6. Peta dasar menggunakan tile Esri World Imagery dan Leaflet dimuat dari CDN, sehingga browser memerlukan koneksi internet saat membuka WebGIS.

## Struktur folder

```text
webgis-kemitir/
├── index.html
├── styles.css
├── app.js
├── vercel.json
├── README.md
└── data/
    ├── metadata.json
    ├── batas_rt.geojson
    ├── titik_sumber_air.geojson
    ├── buffer_100m.geojson
    ├── buffer_200m.geojson
    ├── buffer_400m.geojson
    ├── buffer_600m.geojson
    └── buffer_1km.geojson
```
