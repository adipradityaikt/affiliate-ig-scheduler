import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import 'dotenv/config';

const IG_USER_ID = process.env.IG_USER_ID;
const IG_ACCESS_TOKEN = process.env.IG_ACCESS_TOKEN;

if (!IG_USER_ID || !IG_ACCESS_TOKEN) {
  console.error('ERROR: Pastikan IG_USER_ID dan IG_ACCESS_TOKEN sudah diisi di file .env!');
  process.exit(1);
}

const RENDER_DIR = path.join(process.cwd(), 'hasil-render');
const UPLOADED_DIR = path.join(RENDER_DIR, 'terjadwal-ig');
if (!fs.existsSync(UPLOADED_DIR)) fs.mkdirSync(UPLOADED_DIR, { recursive: true });

// 6 Jam Prime Time FYP (WITA)
const PRIME_SLOTS = ['08:15', '12:30', '16:15', '19:30', '21:00', '22:30'];

// Variasi Hook Caption, CTA Komentar, & Tagar FYP
const CAPTION_TEMPLATES = [
  {
    hook: 'Jujur baru nemu item se-worth it ini, dipakai langsung kelihatan rapi & mahal! ✨',
    body: 'Bahannya adem, jatuhnya pas di badan, dan gampang banget di-mix & match buat harian maupun hangout.',
    cta: '👉 Link produk sudah aku taruh di Bio ya! Atau komen "MAU" biar gampang nyarinya 👇',
    tags: '#outfitpria #fashionpria #ootdpria #racunshopee #stylepria #mensfashionindo #rekomendasioutfit',
  },
  {
    hook: 'Upgrade penampilan harian nggak perlu ribet, cukup pakai satu item andalan ini 🔥',
    body: 'Detail jahitan dan teksturnya rapi banget, nyaman dipakai seharian tanpa gerah.',
    cta: '👉 Cek nomor produknya di link Bio! Komen "INFO" kalau mau spill ukuran & bahannya 👇',
    tags: '#ootdindo #fashioncowok #outfitkampus #outfitnongkrong #shopeehaul #racunoutfit #menswear',
  },
  {
    hook: 'Buat yang sering bingung mau pakai baju apa, ini penyelamat outfit paling aman! 👌',
    body: 'Modelnya clean, timeless, dan bikin look kelihatan lebih dewasa & tertata.',
    cta: '👉 Link beli ada di Bio profil ya! Tulis "SPILL" di komentar kalau suka model kayak gini 👇',
    tags: '#bajupria #outfitkeren #inspirasiootd #fashionharian #belanjaonline #racuntiktok #outfitminimalis',
  },
  {
    hook: 'Kualitas sebagus ini tapi harganya masih ramah di kantong, auto jadi favorit! 🙌',
    body: 'Cocok banget buat dipakai ngantor santai, ngedate, atau jalan sore.',
    cta: '👉 Klik link di Bio buat cek stok warnanya sebelum kehabisan! 👇',
    tags: '#outfitdate #gayapria #menstyle #rekomendasishopee #haulindo #fashionupdate #cleanlook',
  },
  {
    hook: 'Detail teksturnya bikin tampilan langsung naik level tanpa harus usaha lebih ✨',
    body: 'Ringan, nggak gampang kusut, dan tetap rapi dari pagi sampai malam.',
    cta: '👉 Link produk tersedia di Bio! Menurut kalian bagusan warna terang atau gelap? Komen di bawah 👇',
    tags: '#mensoutfit #fashionpriaindonesia #ootdcowok #shopeeaffiliate #styleinspo #casualoutfit',
  },
  {
    hook: 'Salah satu temuan terbaik bulan ini—simple tapi efeknya langsung bikin rapi! 💯',
    body: 'Potongannya pas di bahu dan nyaman buat aktivitas padat seharian.',
    cta: '👉 Langsung cek link di Bio ya sebelum promo & stok ukurannya habis! 👇',
    tags: '#racunbelanja #outfitkerenpria #fashiondaily #ootdharian #shopeefinds #mensstyle',
  },
];

function buildCaption(index) {
  const tpl = CAPTION_TEMPLATES[index % CAPTION_TEMPLATES.length];
  return `${tpl.hook}\n\n${tpl.body}\n\n${tpl.cta}\n\n${tpl.tags}`;
}

async function uploadToTempHost(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const blob = new Blob([fileBuffer], { type: 'video/mp4' });
  const form = new FormData();
  form.append('file', blob, path.basename(filePath));

  const res = await fetch('https://tmpfiles.org/api/v1/upload', {
    method: 'POST',
    body: form,
  });
  const json = await res.json();
  if (!json?.data?.url) {
    throw new Error('Gagal upload ke host sementara: ' + JSON.stringify(json));
  }
  return json.data.url.replace('https://tmpfiles.org/', 'https://tmpfiles.org/dl/');
}

async function publishNow(videoPath, caption) {
  console.log(`[UPLOAD] Mengunggah ${path.basename(videoPath)} ke server...`);
  const videoUrl = await uploadToTempHost(videoPath);

  const createRes = await fetch(`https://graph.facebook.com/v21.0/${IG_USER_ID}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      media_type: 'REELS',
      video_url: videoUrl,
      caption,
      share_to_feed: true,
      access_token: IG_ACCESS_TOKEN,
    }),
  });
  const createData = await createRes.json();
  if (!createData.id) {
    throw new Error('Gagal membuat container Reels: ' + JSON.stringify(createData));
  }

  const containerId = createData.id;
  for (let i = 0; i < 36; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const statusRes = await fetch(
      `https://graph.facebook.com/v21.0/${containerId}?fields=status_code&access_token=${IG_ACCESS_TOKEN}`
    );
    const statusData = await statusRes.json();
    if (statusData.status_code === 'FINISHED') break;
    if (statusData.status_code === 'ERROR') {
      throw new Error('Instagram gagal memproses video: ' + JSON.stringify(statusData));
    }
  }

  const pubRes = await fetch(`https://graph.facebook.com/v21.0/${IG_USER_ID}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      creation_id: containerId,
      access_token: IG_ACCESS_TOKEN,
    }),
  });
  const pubData = await pubRes.json();
  if (!pubData.id) {
    throw new Error('Gagal publish Reels: ' + JSON.stringify(pubData));
  }

  const destPath = path.join(UPLOADED_DIR, path.basename(videoPath));
  fs.renameSync(videoPath, destPath);
  console.log(`[SUKSES] ${path.basename(videoPath)} tayang di IG Reels! Media ID: ${pubData.id}`);
}

function scheduleDailyBatch(targetDateDDMMYYYY) {
  if (!fs.existsSync(RENDER_DIR)) {
    console.error('Folder hasil-render tidak ditemukan!');
    process.exit(1);
  }

  // Mendukung format 001_AFFILIATE.mp4 maupun 001-AFFILIATE.mp4
  const files = fs
    .readdirSync(RENDER_DIR)
    .filter((f) => /^\d+[_-]AFFILIATE\.mp4$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .slice(0, 6);

  if (files.length === 0) {
    console.log('Tidak ada file berformat 001_AFFILIATE.mp4 di folder hasil-render.');
    return;
  }

  console.log(`\n=== MENJADWALKAN ${files.length} VIDEO UNTUK TANGGAL ${targetDateDDMMYYYY} ===\n`);

  const summaryLog = [];

  files.forEach((file, idx) => {
    const slotTime = PRIME_SLOTS[idx];
    const fullVideoPath = path.join(RENDER_DIR, file);
    const caption = buildCaption(idx);

    const captionTxtPath = path.join(RENDER_DIR, file.replace(/\.mp4$/i, '_CAPTION.txt'));
    fs.writeFileSync(captionTxtPath, `JADWAL TAYANG: ${targetDateDDMMYYYY} pukul ${slotTime} WITA\n\n${caption}`, 'utf-8');

    const taskName = `IG_BATCH_${file.replace(/\.mp4$/i, '')}_${Date.now().toString().slice(-4)}`;
    const runnerBat = path.join(process.cwd(), `run_${taskName}.bat`);

    const batContent = [
      '@echo off',
      `cd /d "${process.cwd()}"`,
      `node batch-schedule-ig.mjs --publish "${fullVideoPath}" "${captionTxtPath}" >> "${path.join(process.cwd(), 'ig-batch.log')}" 2>&1`,
      `schtasks /delete /tn "${taskName}" /f >nul 2>&1`,
      'del "%~f0"',
    ].join('\r\n');

    fs.writeFileSync(runnerBat, batContent, 'ascii');

    execSync(
      `schtasks /create /tn "${taskName}" /tr "\\"${runnerBat}\\"" /sc once /sd ${targetDateDDMMYYYY} /st ${slotTime} /f`,
      { stdio: 'ignore' }
    );

    console.log(`[${idx + 1}/6] ${file}  -->  Dijadwalkan pukul ${slotTime} WITA`);
    summaryLog.push(`${slotTime} WITA | ${file} | Caption: ${path.basename(captionTxtPath)}`);
  });

  fs.appendFileSync(
    path.join(process.cwd(), 'jadwal-aktif.txt'),
    `\n=== JADWAL ${targetDateDDMMYYYY} ===\n` + summaryLog.join('\n') + '\n',
    'utf-8'
  );

  console.log('\nSELESAI! Semua jadwal & file _CAPTION.txt sudah dibuat.');
  console.log('Catatan: Pastikan PC/Laptop menyala saat jam tayang tiba.');
}

const args = process.argv.slice(2);
if (args[0] === '--publish') {
  const vidPath = args[1];
  const capPath = args[2];
  const rawTxt = fs.readFileSync(capPath, 'utf-8');
  const cleanCaption = rawTxt.split('\n\n').slice(1).join('\n\n').trim();
  publishNow(vidPath, cleanCaption).catch((err) => {
    console.error('[ERROR PUBLISH]', err.message);
    process.exit(1);
  });
} else {
  const dateArg = args[0];
  if (!dateArg || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateArg)) {
    console.error('Gunakan format tanggal DD/MM/YYYY. Contoh: node batch-schedule-ig.mjs 01/12/2026');
    process.exit(1);
  }
  scheduleDailyBatch(dateArg);
}