const fs = require('fs');
const path = require('path');
const { logStructured } = require('./logger');

function runAutomatedBackup(db, { keepLatest = 7 } = {}) {
  try {
    const dbFilePath = db?.dbFile || path.join(__dirname, 'data', 'medco.db');
    const backupDir = path.join(path.dirname(dbFilePath), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    let backupFile;

    if (db?.mode === 'sqlite' && db?.sqlite) {
      backupFile = path.join(backupDir, `medco-backup-${stamp}.db`);
      const safePath = backupFile.replace(/'/g, "''");
      db.sqlite.exec(`VACUUM INTO '${safePath}';`);
    } else if (fs.existsSync(dbFilePath)) {
      const ext = path.extname(dbFilePath) || '.json';
      backupFile = path.join(backupDir, `medco-backup-${stamp}${ext}`);
      fs.copyFileSync(dbFilePath, backupFile);
    } else {
      backupFile = path.join(backupDir, `medco-backup-${stamp}.json`);
      fs.writeFileSync(
        backupFile,
        JSON.stringify({ mode: db?.mode || 'mongodb', snapshotAt: new Date().toISOString() }, null, 2),
        'utf8'
      );
    }

    const existing = fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('medco-backup-'))
      .sort();
    while (existing.length > keepLatest) {
      const oldest = existing.shift();
      if (oldest) fs.unlinkSync(path.join(backupDir, oldest));
    }

    const sizeBytes = fs.existsSync(backupFile) ? fs.statSync(backupFile).size : 0;
    logStructured('info', 'automated_backup_created', { backupFile: path.basename(backupFile), sizeBytes });
    return { ok: true, backupFile, fileName: path.basename(backupFile), sizeBytes, retainedCount: existing.length };
  } catch (err) {
    logStructured('error', 'automated_backup_failed', { error: err.message });
    return { ok: false, error: err.message };
  }
}

function listBackups(db) {
  try {
    const dbFilePath = db?.dbFile || path.join(__dirname, 'data', 'medco.db');
    const backupDir = path.join(path.dirname(dbFilePath), 'backups');
    if (!fs.existsSync(backupDir)) return [];
    return fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('medco-backup-'))
      .sort()
      .reverse()
      .map((name) => {
        const full = path.join(backupDir, name);
        const st = fs.statSync(full);
        return { fileName: name, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
      });
  } catch (err) {
    return [];
  }
}

module.exports = {
  runAutomatedBackup,
  listBackups
};
