powershell -Command "$code = @'
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import 'dotenv/config';

const IG_USER_ID = process.env.IG_USER_ID;
const IG_ACCESS_TOKEN = process.env.IG_ACCESS_TOKEN;

if (!IG_USER_ID || !IG_ACCESS_TOKEN) {
  console.error('ERROR: Pastikan IG_USER_ID dan IG_ACCESS_TOKEN sudah diisi!');
  process.exit(1);
}

const RENDER_DIR = path.join(process.cwd(), 'hasil-render');
const UPLOADED_DIR = path.join(RENDER_DIR, 'terjadwal-ig');
if (!fs.existsSync(UPLOADED_DIR)) fs.mkdirSync(UPLOADED_DIR, { recursive: true });

const PRIME_SLOTS = ['08:15', '12:30', '16:15', '19:30', '21:00', '22:30'];

const CAPTION_TEMPLATES = [
  {
    hook: 'Jujur baru nemu item se-worth it ini, dipakai langsung kelihatan rapi & mahal! ✨',
    body: 'Bahannya adem, jatuhnya pas di badan, dan gampang banget di-mix & match buat harian maupun hangout.',
    cta: '👉 Cek produk kode #{CODE} di link Bio ya! Atau komen \"MAU\" biar gampang nyarinya 👇',
    tags: '#outfitpria #fashionpria #ootdpria #racunshopee #stylepria #mensfashionindo #rekomendasioutfit',
  },
  {
    hook: 'Upgrade penampilan harian nggak perlu ribet, cukup pakai satu item andalan ini 🔥',
    body: 'Detail jahitan dan teksturnya rapi banget, nyaman dipakai seharian tanpa gerah.',
    cta: '👉 Cek produk kode #{CODE} di link Bio! Komen \"INFO\" kalau mau spill ukuran & bahannya 👇',
    tags: '#ootdindo #fashioncowok #outfitkampus #outfitnongkrong #shopeehaul #racunoutfit #menswear',
  },
  {
    hook: 'Buat yang sering bingung mau pakai baju apa, ini penyelamat outfit paling aman! 👌',
    body: 'Modelnya clean, timeless, dan bikin look kelihatan lebih dewasa & tertata.',
    cta: '👉 Link beli kode #{CODE} ada di Bio profil ya! Tulis \"SPILL\" di komentar kalau suka model kayak gini 👇',
    tags: '#bajupria #outfitkeren #inspirasiootd #fashionharian #belanjaonline #racuntiktok #outfitminimalis',
  },
  {
    hook: 'Kualitas sebagus ini tapi harganya masih ramah di kantong, auto jadi favorit! 🙌',
    body: 'Cocok banget buat dipakai ngantor santai, ngedate, atau jalan sore.',
    cta: '👉 Klik link di Bio (kode #{CODE}) buat cek stok warnanya sebelum kehabisan! 👇',
    tags: '#outfitdate #gayapria #menstyle #rekomendasishopee #haulindo #fashionupdate #cleanlook',
  },
  {
    hook: 'Detail teksturnya bikin tampilan langsung naik level tanpa harus usaha lebih ✨',
    body: 'Ringan, nggak gampang kusut, dan tetap rapi dari pagi sampai malam.',
    cta: '👉 Link produk kode #{CODE} tersedia di Bio! Bagusan warna terang atau gelap? Komen di bawah 👇',
    tags: '#mensoutfit #fashionpriaindonesia #ootdcowok #shopeeaffiliate #styleinspo #casualoutfit',
  },
  {
    hook: 'Salah satu temuan terbaik bulan ini—simple tapi efeknya langsung bikin rapi! 💯',
    body: 'Potongannya pas di bahu dan nyaman buat aktivitas padat seharian.',
    cta: '👉 Langsung cek kode #{CODE} di link Bio ya sebelum promo & stok ukurannya habis! 👇',
    tags: '#racunbelanja #outfitkerenpria #fashiondaily #ootdharian #shopeefinds #mensstyle',
  },
];

function buildCaption(index, codeNum) {
  const tpl = CAPTION_TEMPLATES[index % CAPTION_TEMPLATES.length];
  const ctaWithCode = tpl.cta.replace('{CODE}', codeNum);
  return `${tpl.hook}\n\n${tpl.body}\n\n${ctaWithCode}\n\n${tpl.tags}`;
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
  console.log(`[UPLOAD] Mengunggah ${path.basename(videoPath)} ke server IG...`);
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
  let isFinished = false;

  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const statusRes = await fetch(
      `https://graph.facebook.com/v21.0/${containerId}?fields=status_code,status&access_token=${IG_ACCESS_TOKEN}`
    );
    const statusData = await statusRes.json();
    console.log(`  [STATUS ${i + 1}/90] ${statusData.status_code || 'UNKNOWN'}`);

    if (statusData.status_code === 'FINISHED') {
      isFinished = true;
      break;
    }
    if (statusData.status_code === 'ERROR' || statusData.status_code === 'EXPIRED') {
      throw new Error('Instagram gagal memproses video: ' + JSON.stringify(statusData));
    }
  }

  if (!isFinished) {
    throw new Error('Timeout: Server Instagram masih memproses video lebih dari 7,5 menit.');
  }

  await new Promise((r) => setTimeout(r, 10000));

  await new Promise(r=>setTimeout(r,10000));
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

async function publishNextInQueue() {
  if (!fs.existsSync(RENDER_DIR)) {
    console.log('Folder hasil-render tidak ditemukan.');
    return;
  }

  const files = fs
    .readdirSync(RENDER_DIR)
    .filter((f) => /^\d+[_-]AFFILIATE\.mp4$/i.test(f))
    .filter((f) => !/\s*S\.mp4$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (files.length === 0) {
    console.log('Antrean kosong: semua video di hasil-render sudah terbit ke IG.');
    return;
  }

  const nextFile = files[0];
  const fullVideoPath = path.join(RENDER_DIR, nextFile);
  const codeNum = nextFile.match(/^(\d+)/)[1];
  const captionTxtPath = path.join(RENDER_DIR, nextFile.replace(/\.mp4$/i, '_CAPTION.txt'));

  let caption = '';
  if (fs.existsSync(captionTxtPath)) {
    const rawTxt = fs.readFileSync(captionTxtPath, 'utf-8');
    caption = rawTxt.startsWith('JADWAL TAYANG:')
      ? rawTxt.split('\n\n').slice(1).join('\n\n').trim()
      : rawTxt.trim();
  } else {
    caption = buildCaption(parseInt(codeNum, 10), codeNum);
  }

  await publishNow(fullVideoPath, caption);
}

function scheduleDailyBatch(targetDateDDMMYYYY) {
  const files = fs
    .readdirSync(RENDER_DIR)
    .filter((f) => /^\d+[_-]AFFILIATE\.mp4$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .slice(0, 6);

  if (files.length === 0) {
    console.log('Tidak ada file berformat 001_AFFILIATE.mp4 di folder hasil-render.');
    return;
  }

  files.forEach((file, idx) => {
    const slotTime = PRIME_SLOTS[idx];
    const fullVideoPath = path.join(RENDER_DIR, file);
    const codeNum = file.match(/^(\d+)/)[1];
    const caption = buildCaption(idx, codeNum);

    const captionTxtPath = path.join(RENDER_DIR, file.replace(/\.mp4$/i, '_CAPTION.txt'));
    fs.writeFileSync(captionTxtPath, `JADWAL TAYANG: ${targetDateDDMMYYYY} pukul ${slotTime} WITA\n\n${caption}`, 'utf-8');

    const taskName = `IG_BATCH_${file.replace(/\.mp4$/i, '')}_${Date.now().toString().slice(-4)}`;
    const runnerBat = path.join(process.cwd(), `run_${taskName}.bat`);

    const batContent = [
      '@echo off',
      `cd /d \"${process.cwd()}\"`,
      `node batch-schedule-ig.mjs --publish \"${fullVideoPath}\" \"${captionTxtPath}\" >> \"${path.join(process.cwd(), 'ig-batch.log')}\" 2>&1`,
      `schtasks /delete /tn \"${taskName}\" /f >nul 2>&1`,
      'del \"%~f0\"',
    ].join('\r\n');

    fs.writeFileSync(runnerBat, batContent, 'ascii');
    execSync(
      `schtasks /create /tn \"${taskName}\" /tr \"\\\"${runnerBat}\\\"\" /sc once /sd ${targetDateDDMMYYYY} /st ${slotTime} /f`,
      { stdio: 'ignore' }
    );
    console.log(`[${idx + 1}/6] ${file} --> Dijadwalkan pukul ${slotTime} WITA`);
  });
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
} else if (args[0] && /^\d{2}\/\d{2}\/\d{4}$/.test(args[0])) {
  scheduleDailyBatch(args[0]);
} else {
  publishNextInQueue().catch((err) => {
    console.error('[ERROR AUTO-IG]', err.message);
    process.exit(1);
  });
}
'@; [System.IO.File]::WriteAllText('D:\AFFILIATE-VIDEO\batch-schedule-ig.mjs', $code, [System.Text.UTF8Encoding]::new($false)); Write-Host 'BERHASIL UPDATE batch-schedule-ig.mjs!'" && cd /d D:\AFFILIATE-VIDEO && git add batch-schedule-ig.mjs && git commit -m "Perpanjang timeout IG publish ke 7.5 menit" && git push -u origin main