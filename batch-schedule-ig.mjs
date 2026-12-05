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

// 18 Pilihan Caption Pendek & Simpel (5 Sudut Hook + Kode Link Bio)
const CAPTION_TEMPLATES = [
  // #Curiosity
  {
    text: 'Jujur baru nemu item se-worth it ini ✨\n👉 Cek kode #{CODE} di link Bio!\n#racunshopee #outfitpria #ootdpria',
  },
  {
    text: 'Nggak nyangka detailnya sebagus ini 👀\n👉 Link kode #{CODE} ada di Bio ya!\n#shopeefinds #fashionpria #menswear',
  },
  {
    text: 'Ternyata ini rahasia look kelihatan rapi 🔥\n👉 Spill produk kode #{CODE} di Bio!\n#stylepria #ootdindo #racunbelanja',
  },
  {
    text: 'Wajib masuk wishlist sebelum stoknya habis 👇\n👉 Klik kode #{CODE} di link Bio!\n#shopeehaul #outfitkeren #mensfashion',
  },

  // #Pain
  {
    text: 'Sering bingung mau pakai baju apa? Ini solusinya 👌\n👉 Cek kode #{CODE} di link Bio!\n#bajupria #outfitkampus #ootdharian',
  },
  {
    text: 'Capek beli baju yang gampang kusut? Coba yang ini 🙌\n👉 Link produk kode #{CODE} di Bio!\n#fashioncowok #cleanlook #mensstyle',
  },
  {
    text: 'Anti gerah & anti ribet buat dipakai seharian 💯\n👉 Cek kode #{CODE} di link Bio ya!\n#outfitnongkrong #shopeeaffiliate #ootdcowok',
  },
  {
    text: 'Penyelamat outfit pas lagi buru-buru keluar rumah ⚡\n👉 Nomor #{CODE} ada di link Bio!\n#outfitminimalis #fashionpriaindonesia #menstyle',
  },

  // #Desire
  {
    text: 'Simple tapi langsung bikin tampilan naik level ✨\n👉 Cek kode #{CODE} di link Bio!\n#outfitdate #gayapria #rekomendasioutfit',
  },
  {
    text: 'Potongannya pas banget di badan, auto kelihatan mahal 🔥\n👉 Link kode #{CODE} tersedia di Bio!\n#mensoutfit #haulindo #styleinspo',
  },
  {
    text: 'Cocok buat ngantor santai, ngedate, sampai nongkrong 👌\n👉 Klik kode #{CODE} di link Bio ya!\n#casualoutfit #fashionharian #racunoutfit',
  },
  {
    text: 'Salah satu item andalan paling kepake bulan ini 💯\n👉 Spill kode #{CODE} di link Bio!\n#rekomendasishopee #outfitpria #ootd',
  },

  // #Objection
  {
    text: 'Harga ramah di kantong tapi kualitasnya niat banget 🙌\n👉 Cek kode #{CODE} di link Bio!\n#racunshopee #fashiondaily #belanjaonline',
  },
  {
    text: 'Bahannya adem & jatuhnya rapi, nggak kelihatan murahan ✨\n👉 Link produk kode #{CODE} di Bio!\n#ootdpria #menswear #shopeefinds',
  },
  {
    text: 'Gampang banget di-mix & match sama celana apa aja 👇\n👉 Cek nomor #{CODE} di link Bio!\n#stylepria #outfitkerenpria #shopeehaul',
  },

  // #Fear
  {
    text: 'Stok ukuran favoritnya cepet banget ludes ⚠️\n👉 Amankan kode #{CODE} di link Bio!\n#racuntiktok #fashionupdate #mensfashionindo',
  },
  {
    text: 'Jangan sampai nyesel kehabisan warna incaranmu 👀\n👉 Langsung cek kode #{CODE} di link Bio!\n#racunbelanja #outfitpria #ootdindo',
  },
  {
    text: 'Mumpung masih ready, langsung cek sebelum sold out 🔥\n👉 Klik kode #{CODE} di link Bio!\n#shopeeaffiliate #fashionpria #menstyle',
  },
];

function buildCaption(index, codeNum) {
  const tpl = CAPTION_TEMPLATES[index % CAPTION_TEMPLATES.length];
  return tpl.text.replace('{CODE}', codeNum);
}

async function publishNow(videoPath, caption) {
  const fileName = path.basename(videoPath);
  const fileBuffer = fs.readFileSync(videoPath);
  const fileSize = fileBuffer.length;

  console.log(`[1/3] Membuat container Resumable Upload untuk ${fileName} (${(fileSize / 1024 / 1024).toFixed(2)} MB)...`);

  const createRes = await fetch(`https://graph.facebook.com/v21.0/${IG_USER_ID}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      media_type: 'REELS',
      upload_type: 'resumable',
      caption,
      share_to_feed: true,
      access_token: IG_ACCESS_TOKEN,
    }),
  });
  const createData = await createRes.json();
  if (!createData.id || !createData.uri) {
    throw new Error('Gagal membuat sesi Resumable Upload IG: ' + JSON.stringify(createData));
  }

  const containerId = createData.id;
  const uploadUri = createData.uri;

  console.log(`[2/3] Mengirim biner MP4 langsung ke server Meta (rupload.facebook.com)...`);
  const uploadRes = await fetch(uploadUri, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${IG_ACCESS_TOKEN}`,
      offset: '0',
      file_size: String(fileSize),
      'Content-Type': 'application/octet-stream',
    },
    body: fileBuffer,
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || uploadData.success === false) {
    throw new Error('Gagal upload biner video ke Meta: ' + JSON.stringify(uploadData));
  }
  console.log('  [UPLOAD SELESAI]', JSON.stringify(uploadData));

  let isFinished = false;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const statusRes = await fetch(
      `https://graph.facebook.com/v21.0/${containerId}?fields=status_code,status&access_token=${IG_ACCESS_TOKEN}`
    );
    const statusData = await statusRes.json();
    console.log(`  [STATUS ${i + 1}/60] ${statusData.status_code || 'UNKNOWN'}`);

    if (statusData.status_code === 'FINISHED') {
      isFinished = true;
      break;
    }
    if (statusData.status_code === 'ERROR' || statusData.status_code === 'EXPIRED') {
      throw new Error('Instagram gagal memproses video: ' + JSON.stringify(statusData));
    }
  }

  if (!isFinished) {
    throw new Error('Timeout: Server Instagram masih memproses video lebih dari 5 menit.');
  }

  await new Promise((r) => setTimeout(r, 5000));

  console.log(`[3/3] Mempublikasikan Reels ke profil IG...`);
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

  const destPath = path.join(UPLOADED_DIR, fileName);
  fs.renameSync(videoPath, destPath);
  console.log(`[SUKSES] ${fileName} tayang di IG Reels! Media ID: ${pubData.id}`);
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