const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Muat .env secara manual jika variabel belum ter-inject oleh panel Pterodactyl
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const envLines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of envLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

// Hapus sisa folder dist/ lama agar tidak memicu konflik path di Bun
if (fs.existsSync('./dist')) {
  fs.rmSync('./dist', { recursive: true, force: true });
}

// Deteksi tipe database dari DATABASE_URL (default ke SQLite lokal jika kosong)
const dbUrl = (process.env.DATABASE_URL || 'file:./dev.db').trim();
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = dbUrl;
}

let dbProvider = 'sqlite';
let dbLabel = 'SQLite';

if (dbUrl.startsWith('postgresql://') || dbUrl.startsWith('postgres://')) {
  dbProvider = 'postgresql';
  dbLabel = 'PostgreSQL';
} else if (dbUrl.startsWith('mysql://') || dbUrl.startsWith('mariadb://')) {
  dbProvider = 'mysql';
  dbLabel = 'MySQL / MariaDB';
} else if (dbUrl.startsWith('file:')) {
  dbProvider = 'sqlite';
  dbLabel = 'SQLite';
}

// Otomatis sesuaikan provider di prisma/schema.prisma agar cocok dengan DATABASE_URL aktif
const schemaPath = path.resolve(process.cwd(), 'prisma/schema.prisma');
if (fs.existsSync(schemaPath)) {
  let schemaContent = fs.readFileSync(schemaPath, 'utf8');
  const updatedSchema = schemaContent.replace(
    /(datasource\s+db\s*\{[\s\S]*?provider\s*=\s*")[^"]+(")/,
    `$1${dbProvider}$2`
  );
  if (updatedSchema !== schemaContent) {
    fs.writeFileSync(schemaPath, updatedSchema, 'utf8');
    console.log(`[SYSTEM] Updated Prisma datasource provider to "${dbProvider}"`);
  }
}

try {
  console.log(`[SYSTEM] Syncing ${dbLabel} schema...`);
  execSync('bunx prisma db push --accept-data-loss', { stdio: 'inherit', env: process.env });

  console.log('[SYSTEM] Generating Prisma Client...');
  execSync('bunx prisma generate', { stdio: 'inherit', env: process.env });
} catch (error) {
  console.error(`[SYSTEM WARNING] Pre-start ${dbLabel} step encountered an error:`, error);
}

console.log(`[SYSTEM] Starting bot in Native Bun Mode (${dbLabel}) -> src/index.ts...`);
const child = spawn('bun', ['run', 'src/index.ts'], { stdio: 'inherit', env: process.env });

child.on('exit', (code) => {
  process.exit(code ?? 0);
});