# Rumah Tongkonan — Procedural three.js

Rekonstruksi 3D **Rumah Tongkonan** (rumah adat Toraja, Sulawesi Selatan) yang dibangun
**sepenuhnya dari kode three.js**. Tidak ada model 3D eksternal yang dimuat saat runtime —
semua geometri dibuat dari primitif, `BufferGeometry` kustom, dan permukaan parametrik.

Tugas mata kuliah Grafika Komputer (Final Project).

---

## Cara Menjalankan

```bash
npm install
npm run dev      # buka http://localhost:5173
```

Perintah lain:

```bash
npm run build    # hasil produksi ke folder dist/
npm run preview  # uji hasil build
```

> **Penting:** jangan buka `index.html` langsung lewat `file://`. Aplikasi memakai ES modules
> dan tekstur yang dibuat saat runtime, jadi harus lewat dev server.

---

## Kontrol

Panel di pojok kanan atas:

| Kontrol | Fungsi |
|---|---|
| **Shadows** | Menyalakan/mematikan shadow mapping |
| **Auto rotate** | Kamera berputar pelan mengelilingi rumah |
| **Sun direction** | Memutar arah matahari (0°–360°), mengubah arah bayangan |
| **Reset camera** | Mengembalikan kamera ke posisi awal |

Mouse: **drag** = orbit, **scroll** = zoom, **klik kanan** = pan.

---

## Struktur Folder

```
Tongkonan/
├─ index.html               Shell halaman + panel kontrol + style
├─ package.json
├─ vite.config.js           Dev server + izin akses folder Referensi (dev tool)
├─ NOTES.md                 Analisis referensi & tabel proporsi
├─ README.md
├─ src/
│  ├─ main.js               Setup renderer, scene, kamera, loop
│  ├─ params.js             SATU-SATUNYA sumber dimensi & warna
│  ├─ materials.js          Material PBR + texture sharing
│  ├─ buildTongkonan.js     Merakit semua bagian -> satu THREE.Group
│  ├─ ui.js                 Panel kontrol -> scene
│  ├─ geometry/
│  │  ├─ shell.js           Generator cangkang permukaan ber-ketebalan
│  │  ├─ taperedTube.js     Tabung melengkung yang mengecil (BufferGeometry kustom)
│  │  └─ merge.js           Penggabungan mesh statis per material
│  ├─ parts/
│  │  ├─ foundation.js      Umpak batu + tiang + balok pengikat
│  │  ├─ floorFrame.js      Gelagar + papan lantai + teras
│  │  ├─ walls.js           Panel dinding ukir, pintu, jendela
│  │  ├─ roof.js            Atap perahu (permukaan parametrik)
│  │  ├─ gables.js          Muka atap depan/belakang
│  │  ├─ stairs.js          Tangga depan
│  │  └─ environment.js     Tanah, langit (shader), pencahayaan
│  └─ textures/
│     ├─ noise.js           Value noise + fBm deterministik
│     ├─ canvas.js          Helper CanvasTexture
│     ├─ wood.js            Kayu, papan, bambu
│     ├─ shingles.js        Sirap bambu, papan tepi, papan gable
│     ├─ carvings.js        5 motif ukiran Toraja
│     └─ stone.js           Batu, tanah, anyaman bambu
├─ dev/
│  ├─ reference-viewer.html Alat bantu: memuat scene.gltf (TIDAK ikut build)
│  ├─ verify.mjs            Uji geometri + raycast sambungan atap-dinding
│  ├─ shoot.mjs             Screenshot 6 sudut
│  ├─ roof-poke.mjs         Deteksi geometri menembus atap
│  ├─ ui-check.mjs          Uji panel kontrol
│  ├─ removal-check.mjs     Uji bagian yang dihapus
│  └─ viewer-check.mjs      Uji reference viewer
└─ screenshots/             Hasil render
```

---

## Konsep Grafkom yang Digunakan

Ringkasan untuk penulisan laporan.

### 1. Geometri Primitif
`BoxGeometry` (panel dinding, balok, papan), `CylinderGeometry` (tiang, umpak),
`SphereGeometry`, `CircleGeometry`, `TorusGeometry`, `ConeGeometry` (pelepah lama),
`PlaneGeometry` (tanah), `DodecahedronGeometry` (batu).

### 2. Permukaan Parametrik — inti dari atap
Atap Tongkonan bukan bidang datar. Ia didefinisikan sebagai fungsi

```
P(u, v) = (x(u,v), y(u,v), z(u,v))
```

- `u` = posisi sepanjang rumah (Z)
- `v` = posisi melintang: 0 = tepi kiri, 0.5 = bubungan, 1 = tepi kanan

Dua lengkung yang membentuk siluet perahu:

```
ridgeY(u) = RIDGE_Y + lift · (|z| / halfLength) ^ endPower
y(u,v)    = ridgeY − (ridgeY − eaveY) · |2v−1| ^ crossPower + curl · |2v−1|^10
```

Fungsi yang sama dipakai untuk atap, gable, papan tepi, dan tutup ujung — sehingga
semua bagian selalu konsisten dan tidak ada celah.

### 3. BufferGeometry Kustom
`buildShellGeometry()` membuat cangkang ber-ketebalan: grid vertex (nu+1)×(nv+1)
dibuat dua lapis (atas & bawah), lalu dijahit di keempat tepi (rim). Tanpa ini tepi atap
akan terlihat setipis kertas.

`buildTaperedTube()` membuat tabung yang radiusnya mengecil mengikuti kurva
`CatmullRomCurve3` — dipakai untuk bubungan atap yang meruncing di kedua ujung.

### 4. Modifikasi Vertex
Normal dihitung ulang dengan `computeVertexNormals()` setelah posisi diubah, supaya
shading tetap halus di sepanjang lengkungan.

### 5. UV Mapping & Tekstur Prosedural
Seluruh tekstur dibuat dari `<canvas>` 2D lalu dibungkus `CanvasTexture`:

- **Kayu** — fBm + fungsi sinus → serat memanjang; mata kayu dari radial gradient
- **Sirap bambu** — baris sisik pola *running bond*, variasi warna per sisik
- **Ukiran Toraja** — 5 motif vektor: `pa'barre allo` (matahari), `pa'tedong` (kerbau),
  `pa'sussu` (zigzag), `pa'kapu' baka` (belah ketupat), `pa'manuk` (ayam)
- **Batu, tanah, anyaman** — noise + butiran

`RepeatWrapping` + `texture.repeat` membuat satu canvas 512px menutupi seluruh permukaan.
`colorSpace = SRGBColorSpace` wajib untuk peta warna agar tidak pudar.

### 6. Material PBR
`MeshStandardMaterial`: `color` (albedo), `roughness` (kayu/batu 0.8–0.95), `metalness` (0).
Material & tekstur dipakai bersama (*texture sharing*) untuk menghemat VRAM.

### 7. Pencahayaan & Bayangan
- `DirectionalLight` — matahari, dengan `shadow.camera` orthographic yang diatur agar
  mencakup rumah; `shadow.bias` / `normalBias` mencegah *shadow acne*
- `HemisphereLight` — cahaya langit/tanah, membuat bayangan tidak hitam pekat
- `AmbientLight` — pengisi lembut
- `PCFShadowMap` + `ACESFilmicToneMapping` + `SRGBColorSpace`

### 8. Shader Sederhana
Langit memakai `ShaderMaterial` pada bola `BackSide`: vertex shader meneruskan posisi
dunia, fragment shader mencampur dua warna berdasarkan ketinggian.

### 9. Transformasi & Hierarki
Tiap bagian adalah `THREE.Group`. Tangga dibangun dalam ruang lokal lalu diputar pada
sumbu X dan dipindahkan — contoh komposisi rotasi + translasi. Anak tangga
di-*counter-rotate* agar tetap horizontal.

### 10. InstancedMesh
Tiang (21 buah) dan papan lantai digambar dengan satu draw call per kelompok.

### 11. Optimasi
`mergeGeometries()` menggabungkan mesh statis per material — 281 mesh menjadi 32.
Transformasi tiap mesh di-*bake* ke vertex sebelum digabung.

### 12. Manajemen Memori GPU
`dispose()` dipanggil pada geometry, material, dan tekstur saat halaman ditutup.
Objek GPU tidak ikut garbage-collected otomatis.

---

## Verifikasi

Skrip di `dev/` menjalankan uji otomatis lewat Playwright:

```bash
node dev/verify.mjs       # geometri, siluet, raycast sambungan
node dev/roof-poke.mjs    # deteksi geometri menembus atap
node dev/shoot.mjs --clean# screenshot 6 sudut
node dev/ui-check.mjs     # panel kontrol
```

Hasil uji terakhir:

| Uji | Hasil |
|---|---|
| Eave bertemu kepala dinding | PASS |
| Celah atap–dinding (141 sampel raycast) | PASS — 0 lubang |
| Gable depan & belakang menutup | PASS — 0 lubang |
| Siluet perahu (naik di kedua ujung) | PASS |
| Ridge: tengah 7.60 m → depan 10.82 m → belakang 9.43 m | PASS |
| Tidak ada vertex NaN | PASS |
| Error console | tidak ada |

---

## Referensi dan Atribusi

### Model 3D acuan

Model ini **tidak dimuat** oleh aplikasi. Hanya dipakai sebagai acuan bentuk dan proporsi,
dan dapat dilihat lewat `dev/reference-viewer.html`.

> This work is based on "Tongkonan / Toraja House"
> (https://sketchfab.com/3d-models/tongkonan-toraja-house-d614270568e24b0284a98aa1998b122c)
> by **mochamadyuda** (https://sketchfab.com/mochamadyuda)
> licensed under **CC-BY-4.0** (http://creativecommons.org/licenses/by/4.0/)

### Foto referensi

Foto di folder `reference/` dipakai sebagai acuan visual bentuk, proporsi, warna, dan
motif ukiran. Semua geometri dan tekstur pada hasil akhir dibuat sendiri secara prosedural.

### Musik latar

> "Bamboo Wind Serenity" oleh **Djovan**, Pixabay
> (Pixabay Content License, bebas dipakai tanpa atribusi wajib).
> File: `reference/djovan-bamboo-wind-serenity-497194.mp3`

### Catatan

Seluruh model akhir dibangun dari kode. Tidak ada `GLTFLoader` atau model/tekstur eksternal
di dalam `src/`. Satu-satunya aset luar adalah musik latar di atas.


ANOTHER REFERNCE:

- <div class="sketchfab-embed-wrapper"> <iframe title="Rumah Tongkonan (Toraja)" frameborder="0" allowfullscreen mozallowfullscreen="true" webkitallowfullscreen="true" allow="autoplay; fullscreen; xr-spatial-tracking" xr-spatial-tracking execution-while-out-of-viewport execution-while-not-rendered web-share src="https://sketchfab.com/models/583cec1e58d443b9920fc13414d5049a/embed"> </iframe> <p style="font-size: 13px; font-weight: normal; margin: 5px; color: #4A4A4A;"> <a href="https://sketchfab.com/3d-models/rumah-tongkonan-toraja-583cec1e58d443b9920fc13414d5049a" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;"> Rumah Tongkonan (Toraja) </a> by <a href="https://sketchfab.com/damaz" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;"> damaz </a> on <a href="https://sketchfab.com" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;">Sketchfab</a></p></div>

<div class="sketchfab-embed-wrapper"> <iframe title="Tongkonan Tana Toraja" frameborder="0" allowfullscreen mozallowfullscreen="true" webkitallowfullscreen="true" allow="autoplay; fullscreen; xr-spatial-tracking" xr-spatial-tracking execution-while-out-of-viewport execution-while-not-rendered web-share src="https://sketchfab.com/models/414e7d9ff4054e42b909064fc6c3a351/embed"> </iframe> <p style="font-size: 13px; font-weight: normal; margin: 5px; color: #4A4A4A;"> <a href="https://sketchfab.com/3d-models/tongkonan-tana-toraja-414e7d9ff4054e42b909064fc6c3a351" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;"> Tongkonan Tana Toraja </a> by <a href="https://sketchfab.com/imanboer" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;"> imanboer </a> on <a href="https://sketchfab.com" target="_blank" rel="nofollow" style="font-weight: bold; color: #1CAAD9;">Sketchfab</a></p></div>



