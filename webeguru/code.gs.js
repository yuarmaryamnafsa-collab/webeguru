/**
 * ============================================================================
 * E-GURU — BACKEND API & DATABASE CEPAT (Code.gs)
 * Fitur: Auto-Setup Standalone, CacheService, Bootstrap 1-Request,
 *        Bank Soal ABCDE + Upload Massal, Tugas/Ujian Identity Lock.
 * ============================================================================
 */

const CONFIG = {
  APP_NAME: 'E-Guru',
  SPREADSHEET_ID: '', // Kosong = otomatis buat Spreadsheet baru saat Run setupDatabase()
  ROOT_FOLDER_NAME: 'E-GURU',
  SESSION_TTL_SECONDS: 21600,
  SHEET_CACHE_TTL: 120, // Cache baca sheet 2 menit untuk loading super cepat
  MAX_UPLOAD_BYTES: 8 * 1024 * 1024,
  DEFAULT_GURU_USER: 'guru',
  DEFAULT_GURU_PASS: 'guru123',
  DEFAULT_GURU_NAMA: 'Administrator Guru'
};

const DB_SCHEMA = {
  Pengaturan: ['Kunci', 'Nilai', 'Keterangan', 'Diperbarui_Pada'],
  Kelas: ['ID_Kelas', 'Nama_Kelas', 'Tingkat', 'Tahun_Ajaran', 'Deskripsi', 'Status', 'Dibuat_Pada'],
  Siswa: ['ID_Siswa', 'ID_Kelas', 'NISN', 'Nama_Siswa', 'Jenis_Kelamin', 'PIN_Akses', 'Status', 'Dibuat_Pada'],
  Akun_Kelas: ['ID_Akun', 'ID_Kelas', 'Username', 'Password_Hash', 'Salt', 'Status', 'Terakhir_Login'],
  Materi: ['ID_Materi', 'ID_Kelas', 'Judul', 'Deskripsi', 'Jenis', 'URL_Video', 'ID_File_Drive', 'Nama_File', 'Tanggal_Publikasi', 'Status', 'Dibuat_Pada'],
  Tugas: ['ID_Tugas', 'ID_Kelas', 'Judul', 'Deskripsi', 'Jenis_Jawaban', 'ID_File_Lampiran', 'Nama_File_Lampiran', 'Tanggal_Mulai', 'Tenggat', 'Status', 'Dibuat_Pada'],
  Pengumpulan: ['ID_Pengumpulan', 'ID_Tugas', 'ID_Kelas', 'ID_Siswa', 'Nama_Siswa', 'Device_Token', 'Status', 'Jawaban_Teks', 'ID_File_Jawaban', 'Nama_File_Jawaban', 'Waktu_Mulai', 'Waktu_Kumpul', 'Nilai', 'Komentar_Guru', 'Dikunci'],
  Bank_Soal: ['ID_Soal', 'Mata_Pelajaran', 'Topik', 'Jenis_Soal', 'Pertanyaan', 'Opsi_JSON', 'Kunci_Jawaban', 'Bobot', 'ID_Gambar_Drive', 'Dibuat_Pada'],
  Ujian: ['ID_Ujian', 'ID_Kelas', 'Judul', 'Deskripsi', 'Daftar_ID_Soal_JSON', 'Jumlah_Soal', 'Durasi_Menit', 'Waktu_Mulai', 'Waktu_Selesai', 'Acak_Soal', 'Acak_Opsi', 'Tampil_Nilai', 'Status', 'Dibuat_Pada'],
  Pengerjaan_Ujian: ['ID_Pengerjaan', 'ID_Ujian', 'ID_Kelas', 'ID_Siswa', 'Nama_Siswa', 'Device_Token', 'Urutan_Soal_JSON', 'Jawaban_JSON', 'Status', 'Waktu_Mulai', 'Batas_Waktu', 'Waktu_Selesai', 'Skor_Otomatis', 'Skor_Manual', 'Total_Nilai', 'Dikunci'],
  Jawaban_Ujian: ['ID_Jawaban', 'ID_Pengerjaan', 'ID_Ujian', 'ID_Siswa', 'ID_Soal', 'Jenis_Soal', 'Jawaban_Siswa', 'Benar', 'Skor', 'Komentar_Guru', 'Diperbarui_Pada'],
  Absensi: ['ID_Absensi', 'Tanggal', 'ID_Kelas', 'ID_Siswa', 'Nama_Siswa', 'Status_Kehadiran', 'Keterangan', 'Dicatat_Oleh', 'Diperbarui_Pada'],
  Nilai: ['ID_Nilai', 'ID_Kelas', 'ID_Siswa', 'Nama_Siswa', 'Sumber', 'ID_Referensi', 'Judul_Aktivitas', 'Nilai', 'Komentar', 'Tanggal'],
  Log_Aktivitas: ['ID_Log', 'Waktu', 'Role', 'User_ID', 'Nama_User', 'Aksi', 'Detail']
};

const DRIVE_SUBFOLDERS = ['Materi', 'Tugas', 'Jawaban_Siswa', 'Dokumen_Ujian', 'Laporan'];

// Cache memori selama 1 eksekusi request agar tidak membaca sheet berulang
let _MEM_DB = null;
const _MEM_SHEETS = {};

/**
 * ============================================================================
 * 1. WEB APP ROUTER (doGet & doPost)
 * ============================================================================
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'ping') return jsonOutput_(pingServer());
  try {
    return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('E-Guru — Aplikasi Pembelajaran Online')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
  } catch (err) {
    return jsonOutput_({ success: true, app: CONFIG.APP_NAME, message: 'Backend API E-Guru aktif.' });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');
    const args = Array.isArray(body.args) ? body.args : [];

    const handlers = {
      pingServer: pingServer,
      verifySession: verifySession,
      loginGuru: loginGuru,
      loginKelas: loginKelas,
      logout: logout,
      getTeacherBootstrap: getTeacherBootstrap,
      getTeacherDashboardData: getTeacherDashboardData,
      updateTeacherAccount: updateTeacherAccount,
      backupDatabase: backupDatabase,
      getClassesAndStudents: getClassesAndStudents,
      saveClass: saveClass,
      deleteClass: deleteClass,
      saveStudent: saveStudent,
      deleteStudent: deleteStudent,
      importStudentsBatch: importStudentsBatch,
      getMaterials: getMaterials,
      saveMaterial: saveMaterial,
      deleteMaterial: deleteMaterial,
      downloadDriveFile: downloadDriveFile,
      getTasks: getTasks,
      saveTask: saveTask,
      deleteTask: deleteTask,
      checkStudentTaskState: checkStudentTaskState,
      startStudentTask: startStudentTask,
      submitStudentTask: submitStudentTask,
      getTaskSubmissions: getTaskSubmissions,
      gradeTaskSubmission: gradeTaskSubmission,
      unlockTaskSubmission: unlockTaskSubmission,
      getQuestionBank: getQuestionBank,
      saveQuestion: saveQuestion,
      importQuestionsBatch: importQuestionsBatch,
      deleteQuestion: deleteQuestion,
      getExams: getExams,
      saveExam: saveExam,
      deleteExam: deleteExam,
      getStudentBootstrap: getStudentBootstrap,
      checkStudentExamState: checkStudentExamState,
      startOrResumeExam: startOrResumeExam,
      saveExamProgress: saveExamProgress,
      submitExam: submitExam,
      getExamMonitoring: getExamMonitoring,
      unlockExamAttempt: unlockExamAttempt,
      getExamAttemptAnswersForGrading: getExamAttemptAnswersForGrading,
      saveManualExamGrades: saveManualExamGrades,
      getAttendanceSheet: getAttendanceSheet,
      saveAttendanceBatch: saveAttendanceBatch,
      getAttendanceRecap: getAttendanceRecap,
      getGradesAndReport: getGradesAndReport,
      saveManualGrade: saveManualGrade
    };

    if (!handlers[action]) return jsonOutput_({ success: false, message: 'Endpoint tidak valid: ' + action });
    return jsonOutput_(handlers[action].apply(null, args));
  } catch (err) {
    return jsonOutput_({ success: false, message: 'Kesalahan API: ' + err.message });
  }
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * ============================================================================
 * 2. SETUP DATABASE & GOOGLE DRIVE
 * ============================================================================
 */
function setupDatabase() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getOrCreateSpreadsheet_();
    const createdSheets = [];

    Object.keys(DB_SCHEMA).forEach(function(name) {
      const headers = DB_SCHEMA[name];
      let sheet = ss.getSheetByName(name);
      if (!sheet) {
        sheet = ss.insertSheet(name);
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        formatHeaderRow_(sheet, headers.length);
        createdSheets.push(name);
      } else {
        const lastCol = sheet.getLastColumn();
        if (lastCol === 0) {
          sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
          formatHeaderRow_(sheet, headers.length);
        } else {
          const existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
          const missing = headers.filter(function(h) { return existing.indexOf(h) === -1; });
          if (missing.length > 0) {
            sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
            formatHeaderRow_(sheet, lastCol + missing.length);
          }
        }
      }
      invalidateSheetCache_(name);
    });

    const defSheet = ss.getSheetByName('Sheet1');
    if (defSheet && ss.getSheets().length > 1 && defSheet.getLastRow() === 0) ss.deleteSheet(defSheet);

    const driveInfo = setupDriveFolders_();
    seedInitialData_(ss, driveInfo);
    upsertSetting_(ss, 'SPREADSHEET_ID', ss.getId(), 'ID Database E-Guru');
    upsertSetting_(ss, 'SPREADSHEET_URL', ss.getUrl(), 'URL Database E-Guru');

    Logger.log('SETUP BERHASIL | Sheet: ' + ss.getUrl() + ' | Drive: ' + driveInfo.rootUrl);
    return { success: true, spreadsheetUrl: ss.getUrl(), driveRootUrl: driveInfo.rootUrl, createdSheets: createdSheets };
  } catch (err) {
    throw new Error('Gagal setup database: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  let ssId = (CONFIG.SPREADSHEET_ID || '').trim() || props.getProperty('SPREADSHEET_ID') || '';
  if (ssId) {
    try {
      const ss = SpreadsheetApp.openById(ssId);
      if (!DriveApp.getFileById(ssId).isTrashed()) {
        props.setProperty('SPREADSHEET_ID', ssId);
        return ss;
      }
    } catch (e) {
      if (CONFIG.SPREADSHEET_ID && CONFIG.SPREADSHEET_ID.trim() !== '') throw new Error('SPREADSHEET_ID invalid: ' + e.message);
    }
  }
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) { props.setProperty('SPREADSHEET_ID', active.getId()); return active; }
  } catch (e) {}
  const created = SpreadsheetApp.create('DB_E-GURU');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function getDb_() {
  if (_MEM_DB) return _MEM_DB;
  const props = PropertiesService.getScriptProperties();
  const ssId = (CONFIG.SPREADSHEET_ID || '').trim() || props.getProperty('SPREADSHEET_ID');
  if (!ssId) {
    setupDatabase();
    _MEM_DB = SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
  } else {
    _MEM_DB = SpreadsheetApp.openById(ssId);
  }
  return _MEM_DB;
}

function formatHeaderRow_(sheet, colCount) {
  sheet.getRange(1, 1, 1, colCount).setBackground('#DBEAFE').setFontColor('#1E3A8A').setFontWeight('bold').setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
}

function setupDriveFolders_() {
  const props = PropertiesService.getScriptProperties();
  let root = null;
  const savedId = props.getProperty('DRIVE_ROOT_FOLDER_ID');
  if (savedId) { try { const c = DriveApp.getFolderById(savedId); if (!c.isTrashed()) root = c; } catch (e) {} }
  if (!root) {
    const it = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER_NAME);
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) { root = f; break; } }
  }
  if (!root) root = DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME);
  props.setProperty('DRIVE_ROOT_FOLDER_ID', root.getId());

  const subfolders = {};
  DRIVE_SUBFOLDERS.forEach(function(name) {
    let sub = null;
    const it = root.getFoldersByName(name);
    while (it.hasNext()) { const sf = it.next(); if (!sf.isTrashed()) { sub = sf; break; } }
    if (!sub) sub = root.createFolder(name);
    subfolders[name] = sub.getId();
    props.setProperty('DRIVE_FOLDER_' + name.toUpperCase(), sub.getId());
  });
  return { rootId: root.getId(), rootUrl: root.getUrl(), subfolders: subfolders };
}

function getDriveFolderByKey_(subName) {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('DRIVE_FOLDER_' + subName.toUpperCase());
  if (!id) id = setupDriveFolders_().subfolders[subName];
  return DriveApp.getFolderById(id);
}

function seedInitialData_(ss, driveInfo) {
  const now = nowIso_();
  upsertSetting_(ss, 'DRIVE_ROOT_FOLDER_ID', driveInfo.rootId, 'Folder utama E-GURU');
  upsertSetting_(ss, 'DRIVE_ROOT_URL', driveInfo.rootUrl, 'URL Folder E-GURU');
  Object.keys(driveInfo.subfolders).forEach(function(k) {
    upsertSetting_(ss, 'DRIVE_FOLDER_' + k.toUpperCase(), driveInfo.subfolders[k], 'Subfolder ' + k);
  });

  const st = getSettingsMap_(ss);
  if (!st['GURU_USERNAME']) {
    const salt = generateToken_(16);
    upsertSetting_(ss, 'GURU_USERNAME', CONFIG.DEFAULT_GURU_USER, 'Username Guru');
    upsertSetting_(ss, 'GURU_PASSWORD_HASH', hashPassword_(CONFIG.DEFAULT_GURU_PASS, salt), 'Hash Password Guru');
    upsertSetting_(ss, 'GURU_SALT', salt, 'Salt Password Guru');
    upsertSetting_(ss, 'GURU_NAMA', CONFIG.DEFAULT_GURU_NAMA, 'Nama Tampilan Guru');
  }

  const kelasSheet = ss.getSheetByName('Kelas');
  if (kelasSheet.getLastRow() <= 1) {
    const idKelas = generateId_('KLS');
    kelasSheet.appendRow([idKelas, 'Kelas 7A', '7', '2025/2026', 'Kelas contoh awal', 'Aktif', now]);
    const kSalt = generateToken_(16);
    ss.getSheetByName('Akun_Kelas').appendRow([generateId_('AKN'), idKelas, 'kelas7a', hashPassword_('siswa123', kSalt), kSalt, 'Aktif', '']);
    const siswaRows = [['Ahmad Pratama','L','0011223301'],['Budi Santoso','L','0011223302'],['Citra Lestari','P','0011223303'],['Dewi Anggraini','P','0011223304']]
      .map(function(s) { return [generateId_('SIS'), idKelas, s[2], s[0], s[1], '', 'Aktif', now]; });
    ss.getSheetByName('Siswa').getRange(2, 1, siswaRows.length, 8).setValues(siswaRows);
    invalidateSheetCache_('Kelas'); invalidateSheetCache_('Akun_Kelas'); invalidateSheetCache_('Siswa');
    writeLog_(ss, 'SYSTEM', 'SYSTEM', 'Installer', 'INIT_DB', 'Database awal berhasil dibuat.');
  }
}

/**
 * ============================================================================
 * 3. AUTENTIKASI & BOOTSTRAP CEPAT (1-REQUEST)
 * ============================================================================
 */
function pingServer() { return { success: true, serverTime: nowIso_() }; }

function loginGuru(username, password) {
  try {
    const u = String(username || '').trim(), p = String(password || '');
    if (!u || !p) return { success: false, message: 'Username dan password wajib diisi.' };
    const ss = getDb_(), st = getSettingsMap_(ss);
    if (u.toLowerCase() !== String(st['GURU_USERNAME'] || '').toLowerCase() || hashPassword_(p, st['GURU_SALT']) !== String(st['GURU_PASSWORD_HASH'] || '')) {
      writeLog_(ss, 'ANONIM', '-', u, 'LOGIN_GURU_GAGAL', 'Kredensial salah.');
      return { success: false, message: 'Username atau password guru salah.' };
    }
    const token = generateToken_(32);
    const user = { role: 'GURU', username: st['GURU_USERNAME'], nama: st['GURU_NAMA'] || 'Guru', loginAt: nowIso_() };
    saveSession_(token, user);
    writeLog_(ss, 'GURU', user.username, user.nama, 'LOGIN_GURU', 'Guru masuk.');
    return { success: true, token: token, role: 'GURU', user: user };
  } catch (err) { return { success: false, message: err.message }; }
}

function loginKelas(username, password) {
  try {
    const u = String(username || '').trim().toLowerCase(), p = String(password || '');
    if (!u || !p) return { success: false, message: 'Username dan password kelas wajib diisi.' };
    const ss = getDb_();
    const akun = getSheetObjects_(ss, 'Akun_Kelas').find(function(a) { return String(a.Username || '').trim().toLowerCase() === u; });
    if (!akun) return { success: false, message: 'Akun kelas tidak ditemukan.' };
    if (akun.Status !== 'Aktif') return { success: false, message: 'Akun kelas nonaktif.' };
    if (hashPassword_(p, akun.Salt) !== String(akun.Password_Hash || '')) return { success: false, message: 'Password kelas salah.' };

    const kelas = getSheetObjects_(ss, 'Kelas').find(function(k) { return k.ID_Kelas === akun.ID_Kelas && k.Status === 'Aktif'; });
    if (!kelas) return { success: false, message: 'Kelas tidak aktif.' };

    updateRowCells_(ss, 'Akun_Kelas', akun._rowIndex, { 7: nowIso_() });
    invalidateSheetCache_('Akun_Kelas');
    const siswaList = getStudentsByClassId_(ss, kelas.ID_Kelas);
    const token = generateToken_(32);
    const sessionData = { role: 'SISWA', idAkun: akun.ID_Akun, username: akun.Username, idKelas: kelas.ID_Kelas, namaKelas: kelas.Nama_Kelas, tingkat: kelas.Tingkat, tahunAjaran: kelas.Tahun_Ajaran };
    saveSession_(token, sessionData);
    writeLog_(ss, 'SISWA', kelas.ID_Kelas, kelas.Nama_Kelas, 'LOGIN_KELAS', 'Login kelas ' + kelas.Nama_Kelas);
    return { success: true, token: token, role: 'SISWA', kelas: sessionData, siswaList: siswaList };
  } catch (err) { return { success: false, message: err.message }; }
}

function verifySession(token) {
  try {
    const s = getSession_(token);
    if (!s) return { success: false };
    saveSession_(token, s);
    if (s.role === 'GURU') return { success: true, role: 'GURU', user: s };
    if (s.role === 'SISWA') return { success: true, role: 'SISWA', kelas: s, siswaList: getStudentsByClassId_(getDb_(), s.idKelas) };
    return { success: false };
  } catch (e) { return { success: false }; }
}

function logout(token) {
  try {
    const s = getSession_(token);
    if (s) {
      CacheService.getScriptCache().remove('SESSION_' + token);
      writeLog_(getDb_(), s.role, s.username || s.idKelas, s.nama || s.namaKelas, 'LOGOUT', 'Keluar.');
    }
  } catch (e) {}
  return { success: true };
}

/**
 * Mengambil seluruh data awal Guru dalam 1 kali panggilan API (super cepat)
 */
function getTeacherBootstrap(token) {
  try {
    requireRole_(token, 'GURU');
    const dash = getTeacherDashboardData(token);
    const ks = getClassesAndStudents(token);
    return {
      success: true,
      dashboard: dash.success ? dash : null,
      kelasList: ks.success ? ks.kelasList : [],
      siswaList: ks.success ? ks.siswaList : []
    };
  } catch (err) { return { success: false, message: err.message }; }
}

/**
 * Mengambil Materi, Tugas, Ujian siswa dalam 1 kali panggilan API (super cepat)
 */
function getStudentBootstrap(token) {
  try {
    requireRole_(token, 'SISWA');
    const m = getMaterials(token), t = getTasks(token), u = getExams(token);
    return {
      success: true,
      materiList: m.materiList || [],
      tugasList: t.tugasList || [],
      ujianList: u.ujianList || []
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function getTeacherDashboardData(token) {
  try {
    requireRole_(token, 'GURU');
    const ss = getDb_(), st = getSettingsMap_(ss);
    const kelas = getSheetObjects_(ss, 'Kelas').filter(function(k) { return k.Status === 'Aktif'; });
    const siswa = getSheetObjects_(ss, 'Siswa').filter(function(s) { return s.Status === 'Aktif'; });
    const materi = getSheetObjects_(ss, 'Materi').filter(function(m) { return m.Status === 'Aktif'; });
    const tugas = getSheetObjects_(ss, 'Tugas').filter(function(t) { return t.Status === 'Aktif'; });
    const ujian = getSheetObjects_(ss, 'Ujian').filter(function(u) { return u.Status !== 'Dihapus'; });
    const pengumpulan = getSheetObjects_(ss, 'Pengumpulan').filter(function(p) { return p.Status === 'DIKUMPULKAN'; });
    const absensi = getSheetObjects_(ss, 'Absensi');

    const absenStat = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    absensi.forEach(function(a) { if (absenStat.hasOwnProperty(a.Status_Kehadiran)) absenStat[a.Status_Kehadiran]++; });

    return {
      success: true,
      stats: { totalKelas: kelas.length, totalSiswa: siswa.length, totalMateri: materi.length, totalTugas: tugas.length, totalUjian: ujian.length, totalPengumpulan: pengumpulan.length, absenStat: absenStat },
      recentLogs: getSheetObjects_(ss, 'Log_Aktivitas').slice(-10).reverse(),
      systemInfo: { spreadsheetUrl: ss.getUrl(), driveRootUrl: st['DRIVE_ROOT_URL'] || '', totalTabs: ss.getSheets().length, guruUsername: st['GURU_USERNAME'] || '', guruNama: st['GURU_NAMA'] || '' }
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function updateTeacherAccount(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_(), st = getSettingsMap_(ss);
    const nama = String(payload.nama || '').trim(), user = String(payload.username || '').trim();
    if (!nama || !user || /\s/.test(user)) return { success: false, message: 'Nama dan username valid wajib tanpa spasi.' };
    if (payload.newPassword) {
      if (hashPassword_(payload.oldPassword || '', st['GURU_SALT']) !== st['GURU_PASSWORD_HASH']) return { success: false, message: 'Password lama salah.' };
      if (String(payload.newPassword).length < 6) return { success: false, message: 'Password baru minimal 6 karakter.' };
      const salt = generateToken_(16);
      upsertSetting_(ss, 'GURU_SALT', salt, 'Salt Password Guru');
      upsertSetting_(ss, 'GURU_PASSWORD_HASH', hashPassword_(payload.newPassword, salt), 'Hash Password Guru');
    }
    upsertSetting_(ss, 'GURU_NAMA', nama, 'Nama Guru');
    upsertSetting_(ss, 'GURU_USERNAME', user, 'Username Guru');
    s.nama = nama; s.username = user; saveSession_(token, s);
    writeLog_(ss, 'GURU', user, nama, 'UPDATE_AKUN', 'Profil guru diperbarui.');
    return { success: true, message: 'Akun guru diperbarui.', user: s };
  } catch (err) { return { success: false, message: err.message }; }
}

function backupDatabase(token) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const folder = getDriveFolderByKey_('Laporan');
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyyMMdd_HHmmss');
    const copy = DriveApp.getFileById(ss.getId()).makeCopy('BACKUP_DB_E-GURU_' + stamp, folder);
    writeLog_(ss, 'GURU', s.username, s.nama, 'BACKUP_DB', copy.getName());
    return { success: true, message: 'Backup tersimpan di Drive E-GURU/Laporan: ' + copy.getName() };
  } catch (err) { return { success: false, message: err.message }; }
}

/**
 * ============================================================================
 * 4. MANAJEMEN KELAS & SISWA
 * ============================================================================
 */
function getClassesAndStudents(token) {
  try {
    requireRole_(token, 'GURU');
    const ss = getDb_();
    const kelasList = getSheetObjects_(ss, 'Kelas').filter(function(k) { return k.Status === 'Aktif'; });
    const akunList = getSheetObjects_(ss, 'Akun_Kelas');
    const siswaList = getSheetObjects_(ss, 'Siswa').filter(function(s) { return s.Status === 'Aktif'; });

    const kelasEnriched = kelasList.map(function(k) {
      const akun = akunList.find(function(a) { return a.ID_Kelas === k.ID_Kelas; }) || {};
      return {
        ID_Kelas: k.ID_Kelas, Nama_Kelas: k.Nama_Kelas, Tingkat: k.Tingkat, Tahun_Ajaran: k.Tahun_Ajaran,
        Deskripsi: k.Deskripsi, Username: akun.Username || '', Akun_Status: akun.Status || 'Aktif',
        Jumlah_Siswa: siswaList.filter(function(s) { return s.ID_Kelas === k.ID_Kelas; }).length
      };
    });
    const kMap = {}; kelasList.forEach(function(k) { kMap[k.ID_Kelas] = k.Nama_Kelas; });
    siswaList.forEach(function(s) { s.Nama_Kelas = kMap[s.ID_Kelas] || '-'; });
    return { success: true, kelasList: kelasEnriched, siswaList: siswaList };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveClass(token, payload) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    invalidateSheetCache_('Kelas'); invalidateSheetCache_('Akun_Kelas');
    const namaKelas = String(payload.namaKelas || '').trim(), username = String(payload.username || '').trim().toLowerCase(), password = String(payload.password || '');
    if (!namaKelas || !username || /\s/.test(username)) return { success: false, message: 'Nama kelas dan username tanpa spasi wajib diisi.' };

    const akunRows = getSheetObjects_(ss, 'Akun_Kelas', true);
    if (akunRows.find(function(a) { return String(a.Username).toLowerCase() === username && a.ID_Kelas !== payload.idKelas; })) {
      return { success: false, message: 'Username kelas sudah digunakan.' };
    }

    if (!payload.idKelas) {
      if (password.length < 4) return { success: false, message: 'Password kelas minimal 4 karakter.' };
      const idKelas = generateId_('KLS'), salt = generateToken_(16);
      ss.getSheetByName('Kelas').appendRow([idKelas, namaKelas, String(payload.tingkat || ''), String(payload.tahunAjaran || ''), String(payload.deskripsi || ''), 'Aktif', nowIso_()]);
      ss.getSheetByName('Akun_Kelas').appendRow([generateId_('AKN'), idKelas, username, hashPassword_(password, salt), salt, 'Aktif', '']);
      invalidateSheetCache_('Kelas'); invalidateSheetCache_('Akun_Kelas');
      writeLog_(ss, 'GURU', s.username, s.nama, 'TAMBAH_KELAS', namaKelas);
      return { success: true, message: 'Kelas ditambahkan.' };
    } else {
      const kRow = getSheetObjects_(ss, 'Kelas', true).find(function(k) { return k.ID_Kelas === payload.idKelas; });
      if (!kRow) return { success: false, message: 'Kelas tidak ditemukan.' };
      updateRowCells_(ss, 'Kelas', kRow._rowIndex, { 2: namaKelas, 3: String(payload.tingkat || ''), 4: String(payload.tahunAjaran || ''), 5: String(payload.deskripsi || '') });
      const aRow = akunRows.find(function(a) { return a.ID_Kelas === payload.idKelas; });
      if (aRow) {
        const upd = { 3: username };
        if (password) { const salt = generateToken_(16); upd[4] = hashPassword_(password, salt); upd[5] = salt; }
        updateRowCells_(ss, 'Akun_Kelas', aRow._rowIndex, upd);
      }
      invalidateSheetCache_('Kelas'); invalidateSheetCache_('Akun_Kelas');
      return { success: true, message: 'Kelas diperbarui.' };
    }
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function deleteClass(token, idKelas) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const kRow = getSheetObjects_(ss, 'Kelas', true).find(function(k) { return k.ID_Kelas === idKelas; });
    if (!kRow) return { success: false, message: 'Kelas tidak ditemukan.' };
    updateRowCells_(ss, 'Kelas', kRow._rowIndex, { 6: 'Nonaktif' });
    const aRow = getSheetObjects_(ss, 'Akun_Kelas', true).find(function(a) { return a.ID_Kelas === idKelas; });
    if (aRow) updateRowCells_(ss, 'Akun_Kelas', aRow._rowIndex, { 6: 'Nonaktif' });
    invalidateSheetCache_('Kelas'); invalidateSheetCache_('Akun_Kelas');
    writeLog_(ss, 'GURU', s.username, s.nama, 'HAPUS_KELAS', kRow.Nama_Kelas);
    return { success: true, message: 'Kelas dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function saveStudent(token, payload) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const idKelas = String(payload.idKelas || ''), nama = String(payload.namaSiswa || '').trim();
    if (!idKelas || !nama) return { success: false, message: 'Kelas dan nama siswa wajib diisi.' };
    if (!payload.idSiswa) {
      ss.getSheetByName('Siswa').appendRow([generateId_('SIS'), idKelas, String(payload.nisn || ''), nama, String(payload.jenisKelamin || 'L'), '', 'Aktif', nowIso_()]);
    } else {
      const row = getSheetObjects_(ss, 'Siswa', true).find(function(r) { return r.ID_Siswa === payload.idSiswa; });
      if (!row) return { success: false, message: 'Siswa tidak ditemukan.' };
      updateRowCells_(ss, 'Siswa', row._rowIndex, { 2: idKelas, 3: String(payload.nisn || ''), 4: nama, 5: String(payload.jenisKelamin || 'L') });
    }
    invalidateSheetCache_('Siswa');
    return { success: true, message: 'Data siswa tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function deleteStudent(token, idSiswa) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const row = getSheetObjects_(ss, 'Siswa', true).find(function(r) { return r.ID_Siswa === idSiswa; });
    if (!row) return { success: false, message: 'Siswa tidak ditemukan.' };
    updateRowCells_(ss, 'Siswa', row._rowIndex, { 7: 'Nonaktif' });
    invalidateSheetCache_('Siswa');
    return { success: true, message: 'Siswa dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function importStudentsBatch(token, idKelas, rows) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = requireRole_(token, 'GURU');
    if (!idKelas || !Array.isArray(rows) || !rows.length) return { success: false, message: 'Data impor kosong.' };
    const ss = getDb_(), now = nowIso_(), toInsert = [];
    rows.forEach(function(r) {
      const nama = String(r.nama || r.Nama_Siswa || r.NAMA || '').trim();
      if (!nama) return;
      let jk = String(r.jk || r.Jenis_Kelamin || r.JK || 'L').trim().toUpperCase();
      if (jk !== 'L' && jk !== 'P') jk = jk.indexOf('P') === 0 || jk.indexOf('W') === 0 ? 'P' : 'L';
      toInsert.push([generateId_('SIS'), idKelas, String(r.nisn || r.NISN || '').trim(), nama, jk, '', 'Aktif', now]);
    });
    if (!toInsert.length) return { success: false, message: 'Tidak ada baris siswa valid.' };
    const sheet = ss.getSheetByName('Siswa');
    sheet.getRange(sheet.getLastRow() + 1, 1, toInsert.length, 8).setValues(toInsert);
    invalidateSheetCache_('Siswa');
    writeLog_(ss, 'GURU', s.username, s.nama, 'IMPOR_SISWA', toInsert.length + ' siswa');
    return { success: true, message: toInsert.length + ' siswa berhasil diimpor.' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

/**
 * ============================================================================
 * 5. MATERI PEMBELAJARAN & DRIVE
 * ============================================================================
 */
function getMaterials(token) {
  try {
    const s = requireRole_(token), ss = getDb_(), kMap = getKelasNameMap_(ss), today = nowDateOnly_();
    let list = getSheetObjects_(ss, 'Materi').filter(function(m) { return m.Status === 'Aktif'; });
    if (s.role === 'SISWA') {
      list = list.filter(function(m) {
        const pub = String(m.Tanggal_Publikasi || '').substring(0, 10);
        return (m.ID_Kelas === s.idKelas || m.ID_Kelas === 'SEMUA') && (!pub || pub <= today);
      });
    }
    return { success: true, materiList: list.reverse().map(function(m) { m.Nama_Kelas = m.ID_Kelas === 'SEMUA' ? 'Semua Kelas' : (kMap[m.ID_Kelas] || '-'); return m; }) };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveMaterial(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const judul = String(payload.judul || '').trim();
    if (!judul || !payload.idKelas) return { success: false, message: 'Judul dan kelas wajib diisi.' };
    let fileId = payload.existingFileId || '', fileName = payload.existingFileName || '';
    if (payload.fileData && payload.fileData.base64Data) {
      const saved = saveBase64ToDrive_(payload.fileData, 'Materi');
      fileId = saved.fileId; fileName = saved.fileName;
    }
    if (!payload.idMateri) {
      ss.getSheetByName('Materi').appendRow([generateId_('MAT'), payload.idKelas, judul, String(payload.deskripsi || ''), payload.jenis || 'PDF', String(payload.urlVideo || '').trim(), fileId, fileName, payload.tanggalPublikasi || nowDateOnly_(), 'Aktif', nowIso_()]);
      writeLog_(ss, 'GURU', s.username, s.nama, 'TAMBAH_MATERI', judul);
    } else {
      const row = getSheetObjects_(ss, 'Materi', true).find(function(m) { return m.ID_Materi === payload.idMateri; });
      if (!row) return { success: false, message: 'Materi tidak ditemukan.' };
      updateRowCells_(ss, 'Materi', row._rowIndex, { 2: payload.idKelas, 3: judul, 4: String(payload.deskripsi || ''), 5: payload.jenis || 'PDF', 6: String(payload.urlVideo || '').trim(), 7: fileId, 8: fileName, 9: payload.tanggalPublikasi || row.Tanggal_Publikasi });
    }
    invalidateSheetCache_('Materi');
    return { success: true, message: 'Materi tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function deleteMaterial(token, idMateri) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const row = getSheetObjects_(ss, 'Materi', true).find(function(m) { return m.ID_Materi === idMateri; });
    if (!row) return { success: false, message: 'Materi tidak ditemukan.' };
    updateRowCells_(ss, 'Materi', row._rowIndex, { 10: 'Nonaktif' });
    invalidateSheetCache_('Materi');
    return { success: true, message: 'Materi dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function downloadDriveFile(token, fileId) {
  try {
    requireRole_(token);
    if (!fileId) return { success: false, message: 'ID File tidak valid.' };
    const file = DriveApp.getFileById(fileId), blob = file.getBlob(), bytes = blob.getBytes();
    if (bytes.length > 10 * 1024 * 1024) return { success: false, message: 'File > 10 MB.' };
    return { success: true, fileName: file.getName(), mimeType: blob.getContentType(), base64Data: Utilities.base64Encode(bytes) };
  } catch (err) { return { success: false, message: 'Gagal unduh: ' + err.message }; }
}

/**
 * ============================================================================
 * 6. SISTEM TUGAS & PENGUNCIAN IDENTITAS
 * ============================================================================
 */
function getTasks(token) {
  try {
    const s = requireRole_(token), ss = getDb_(), kMap = getKelasNameMap_(ss);
    let tasks = getSheetObjects_(ss, 'Tugas').filter(function(t) { return t.Status === 'Aktif'; });
    const subs = getSheetObjects_(ss, 'Pengumpulan');
    if (s.role === 'SISWA') tasks = tasks.filter(function(t) { return t.ID_Kelas === s.idKelas || t.ID_Kelas === 'SEMUA'; });
    return {
      success: true,
      tugasList: tasks.reverse().map(function(t) {
        t.Nama_Kelas = t.ID_Kelas === 'SEMUA' ? 'Semua Kelas' : (kMap[t.ID_Kelas] || '-');
        t.Total_Pengumpul = subs.filter(function(p) { return p.ID_Tugas === t.ID_Tugas && p.Status === 'DIKUMPULKAN'; }).length;
        return t;
      })
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveTask(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_(), judul = String(payload.judul || '').trim();
    if (!judul || !payload.idKelas) return { success: false, message: 'Judul dan kelas wajib diisi.' };
    let fileId = payload.existingFileId || '', fileName = payload.existingFileName || '';
    if (payload.fileData && payload.fileData.base64Data) {
      const saved = saveBase64ToDrive_(payload.fileData, 'Tugas');
      fileId = saved.fileId; fileName = saved.fileName;
    }
    if (!payload.idTugas) {
      ss.getSheetByName('Tugas').appendRow([generateId_('TGS'), payload.idKelas, judul, String(payload.deskripsi || ''), payload.jenisJawaban || 'Teks & File', fileId, fileName, payload.tanggalMulai || nowDateOnly_(), payload.tenggat || '', 'Aktif', nowIso_()]);
      writeLog_(ss, 'GURU', s.username, s.nama, 'BUAT_TUGAS', judul);
    } else {
      const row = getSheetObjects_(ss, 'Tugas', true).find(function(t) { return t.ID_Tugas === payload.idTugas; });
      if (!row) return { success: false, message: 'Tugas tidak ditemukan.' };
      updateRowCells_(ss, 'Tugas', row._rowIndex, { 2: payload.idKelas, 3: judul, 4: String(payload.deskripsi || ''), 5: payload.jenisJawaban || 'Teks & File', 6: fileId, 7: fileName, 8: payload.tanggalMulai || row.Tanggal_Mulai, 9: payload.tenggat || '' });
    }
    invalidateSheetCache_('Tugas');
    return { success: true, message: 'Tugas tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function deleteTask(token, idTugas) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const row = getSheetObjects_(ss, 'Tugas', true).find(function(t) { return t.ID_Tugas === idTugas; });
    if (!row) return { success: false, message: 'Tugas tidak ditemukan.' };
    updateRowCells_(ss, 'Tugas', row._rowIndex, { 10: 'Nonaktif' });
    invalidateSheetCache_('Tugas');
    return { success: true, message: 'Tugas dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function checkStudentTaskState(token, idTugas, deviceToken) {
  try {
    const s = requireRole_(token, 'SISWA'), ss = getDb_();
    const subs = getSheetObjects_(ss, 'Pengumpulan', true).filter(function(p) { return p.ID_Tugas === idTugas && p.ID_Kelas === s.idKelas; });
    return {
      success: true,
      lockedAttempt: subs.find(function(p) { return p.Device_Token && p.Device_Token === deviceToken && p.Dikunci === 'YA'; }) || null,
      takenStudentIds: subs.filter(function(p) { return p.Dikunci === 'YA'; }).map(function(p) { return p.ID_Siswa; })
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function startStudentTask(token, idTugas, idSiswa, deviceToken) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = requireRole_(token, 'SISWA');
    if (!deviceToken) return { success: false, message: 'Token perangkat tidak valid.' };
    const ss = getDb_();
    const tugas = getSheetObjects_(ss, 'Tugas').find(function(t) { return t.ID_Tugas === idTugas && t.Status === 'Aktif' && (t.ID_Kelas === s.idKelas || t.ID_Kelas === 'SEMUA'); });
    if (!tugas) return { success: false, message: 'Tugas tidak ditemukan.' };
    const siswa = getSheetObjects_(ss, 'Siswa').find(function(st) { return st.ID_Siswa === idSiswa && st.ID_Kelas === s.idKelas && st.Status === 'Aktif'; });
    if (!siswa) return { success: false, message: 'Siswa tidak valid.' };

    const subs = getSheetObjects_(ss, 'Pengumpulan', true).filter(function(p) { return p.ID_Tugas === idTugas && p.ID_Kelas === s.idKelas; });
    const conflict = subs.find(function(p) { return p.Device_Token === deviceToken && p.Dikunci === 'YA' && p.ID_Siswa !== idSiswa; });
    if (conflict) return { success: false, message: 'Perangkat terkunci atas nama "' + conflict.Nama_Siswa + '".' };

    const existing = subs.find(function(p) { return p.ID_Siswa === idSiswa; });
    if (existing) {
      if (existing.Dikunci === 'YA' && existing.Device_Token && existing.Device_Token !== deviceToken) return { success: false, message: 'Identitas terkunci di perangkat lain.' };
      if (existing.Dikunci === 'TIDAK') {
        updateRowCells_(ss, 'Pengumpulan', existing._rowIndex, { 6: deviceToken, 7: 'DIKERJAKAN', 15: 'YA' });
        invalidateSheetCache_('Pengumpulan');
        existing.Device_Token = deviceToken; existing.Status = 'DIKERJAKAN'; existing.Dikunci = 'YA';
      }
      return { success: true, attempt: existing };
    }

    const idPeng = generateId_('PGL'), now = nowIso_();
    ss.getSheetByName('Pengumpulan').appendRow([idPeng, idTugas, s.idKelas, siswa.ID_Siswa, siswa.Nama_Siswa, deviceToken, 'DIKERJAKAN', '', '', '', now, '', '', '', 'YA']);
    invalidateSheetCache_('Pengumpulan');
    writeLog_(ss, 'SISWA', siswa.ID_Siswa, siswa.Nama_Siswa, 'MULAI_TUGAS', tugas.Judul);
    return { success: true, attempt: { ID_Pengumpulan: idPeng, ID_Tugas: idTugas, ID_Kelas: s.idKelas, ID_Siswa: siswa.ID_Siswa, Nama_Siswa: siswa.Nama_Siswa, Device_Token: deviceToken, Status: 'DIKERJAKAN', Jawaban_Teks: '', Waktu_Mulai: now, Dikunci: 'YA' } };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function submitStudentTask(token, payload) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = requireRole_(token, 'SISWA'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengumpulan', true).find(function(p) { return p.ID_Pengumpulan === payload.idPengumpulan && p.ID_Kelas === s.idKelas; });
    if (!row) return { success: false, message: 'Data tugas tidak ditemukan.' };
    if (row.Device_Token && row.Device_Token !== payload.deviceToken) return { success: false, message: 'Validasi perangkat gagal.' };
    if (row.Status === 'DIKUMPULKAN' && row.Dikunci === 'YA') return { success: false, message: 'Tugas sudah dikumpulkan.' };

    const teks = String(payload.jawabanTeks || '').trim();
    let fileId = row.ID_File_Jawaban || '', fileName = row.Nama_File_Jawaban || '';
    if (payload.fileData && payload.fileData.base64Data) {
      const saved = saveBase64ToDrive_(payload.fileData, 'Jawaban_Siswa');
      fileId = saved.fileId; fileName = saved.fileName;
    }
    if (!teks && !fileId) return { success: false, message: 'Isi jawaban atau unggah file.' };
    updateRowCells_(ss, 'Pengumpulan', row._rowIndex, { 7: 'DIKUMPULKAN', 8: teks, 9: fileId, 10: fileName, 12: nowIso_(), 15: 'YA' });
    invalidateSheetCache_('Pengumpulan');
    writeLog_(ss, 'SISWA', row.ID_Siswa, row.Nama_Siswa, 'KUMPUL_TUGAS', row.ID_Tugas);
    return { success: true, message: 'Tugas berhasil dikumpulkan!' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function getTaskSubmissions(token, idTugas) {
  try { requireRole_(token, 'GURU'); return { success: true, submissions: getSheetObjects_(getDb_(), 'Pengumpulan', true).filter(function(p) { return p.ID_Tugas === idTugas; }) }; }
  catch (err) { return { success: false, message: err.message }; }
}

function gradeTaskSubmission(token, idPengumpulan, nilai, komentar) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengumpulan', true).find(function(p) { return p.ID_Pengumpulan === idPengumpulan; });
    if (!row) return { success: false, message: 'Data tidak ditemukan.' };
    const tugas = getSheetObjects_(ss, 'Tugas').find(function(t) { return t.ID_Tugas === row.ID_Tugas; });
    const score = Number(nilai);
    if (isNaN(score) || score < 0 || score > 100) return { success: false, message: 'Nilai harus 0 - 100.' };
    updateRowCells_(ss, 'Pengumpulan', row._rowIndex, { 13: score, 14: String(komentar || '') });
    invalidateSheetCache_('Pengumpulan');
    upsertGradeRecord_(ss, { idKelas: row.ID_Kelas, idSiswa: row.ID_Siswa, namaSiswa: row.Nama_Siswa, sumber: 'TUGAS', idReferensi: row.ID_Tugas, judul: tugas ? tugas.Judul : 'Tugas', nilai: score, komentar: String(komentar || '') });
    writeLog_(ss, 'GURU', s.username, s.nama, 'NILAI_TUGAS', row.Nama_Siswa + ': ' + score);
    return { success: true, message: 'Nilai tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function unlockTaskSubmission(token, idPengumpulan) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengumpulan', true).find(function(p) { return p.ID_Pengumpulan === idPengumpulan; });
    if (!row) return { success: false, message: 'Data tidak ditemukan.' };
    updateRowCells_(ss, 'Pengumpulan', row._rowIndex, { 6: '', 7: 'DIKERJAKAN', 15: 'TIDAK' });
    invalidateSheetCache_('Pengumpulan');
    writeLog_(ss, 'GURU', s.username, s.nama, 'BUKA_KUNCI_TUGAS', row.Nama_Siswa);
    return { success: true, message: 'Kunci tugas dibuka.' };
  } catch (err) { return { success: false, message: err.message }; }
}

/**
 * ============================================================================
 * 7. BANK SOAL (ABCDE + UPLOAD MASSAL) & UJIAN ONLINE
 * ============================================================================
 */
function getQuestionBank(token) {
  try { requireRole_(token, 'GURU'); return { success: true, soalList: getSheetObjects_(getDb_(), 'Bank_Soal').slice().reverse() }; }
  catch (err) { return { success: false, message: err.message }; }
}

function saveQuestion(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_(), pertanyaan = String(payload.pertanyaan || '').trim();
    if (!pertanyaan) return { success: false, message: 'Pertanyaan wajib diisi.' };
    let imgId = payload.existingImageId || '';
    if (payload.fileData && payload.fileData.base64Data) imgId = saveBase64ToDrive_(payload.fileData, 'Dokumen_Ujian').fileId;
    const opsiJson = JSON.stringify(payload.opsi || []), kunci = typeof payload.kunciJawaban === 'object' ? JSON.stringify(payload.kunciJawaban) : String(payload.kunciJawaban || '').trim();
    const bobot = Math.max(1, Number(payload.bobot || 1));

    if (!payload.idSoal) {
      ss.getSheetByName('Bank_Soal').appendRow([generateId_('SOL'), String(payload.mataPelajaran || 'Umum').trim(), String(payload.topik || '').trim(), payload.jenisSoal || 'PG', pertanyaan, opsiJson, kunci, bobot, imgId, nowIso_()]);
      writeLog_(ss, 'GURU', s.username, s.nama, 'TAMBAH_SOAL', payload.jenisSoal);
    } else {
      const row = getSheetObjects_(ss, 'Bank_Soal', true).find(function(q) { return q.ID_Soal === payload.idSoal; });
      if (!row) return { success: false, message: 'Soal tidak ditemukan.' };
      updateRowCells_(ss, 'Bank_Soal', row._rowIndex, { 2: String(payload.mataPelajaran || 'Umum').trim(), 3: String(payload.topik || '').trim(), 4: payload.jenisSoal || 'PG', 5: pertanyaan, 6: opsiJson, 7: kunci, 8: bobot, 9: imgId });
    }
    invalidateSheetCache_('Bank_Soal');
    return { success: true, message: 'Soal tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

/**
 * Impor / Upload Soal Massal (mendukung pilihan A, B, C, D, E dan 5 jenis soal)
 */
function importQuestionsBatch(token, rows) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const s = requireRole_(token, 'GURU');
    if (!Array.isArray(rows) || !rows.length) return { success: false, message: 'File soal kosong atau tidak valid.' };
    const ss = getDb_(), now = nowIso_(), toInsert = [];

    rows.forEach(function(r) {
      const pertanyaan = String(r.Pertanyaan || r.pertanyaan || r.Soal || r.soal || '').trim();
      if (!pertanyaan) return;
      const mapel = String(r.Mata_Pelajaran || r.Mapel || r.mapel || 'Umum').trim();
      const topik = String(r.Topik || r.topik || '').trim();
      let jenis = String(r.Jenis_Soal || r.Jenis || r.jenis || 'PG').trim().toUpperCase().replace(/\s+/g, '_');
      if (['PG', 'PG_KOMPLEKS', 'BENAR_SALAH', 'ISIAN', 'URAIAN'].indexOf(jenis) === -1) jenis = 'PG';

      let opsi = [];
      if (jenis === 'PG' || jenis === 'PG_KOMPLEKS') {
        ['A', 'B', 'C', 'D', 'E'].forEach(function(k) {
          const val = String(r['Opsi_' + k] || r['opsi_' + k] || r[k] || '').trim();
          if (val) opsi.push({ key: k, text: val });
        });
      } else if (jenis === 'BENAR_SALAH') {
        opsi = [{ key: 'Benar', text: 'Benar' }, { key: 'Salah', text: 'Salah' }];
      }

      let kunci = String(r.Kunci_Jawaban || r.Kunci || r.kunci || '').trim();
      if (jenis === 'PG') kunci = kunci.toUpperCase();
      else if (jenis === 'PG_KOMPLEKS') kunci = JSON.stringify(kunci.split(',').map(function(x) { return x.trim().toUpperCase(); }).filter(Boolean));

      const bobot = Math.max(1, Number(r.Bobot || r.bobot || 1));
      toInsert.push([generateId_('SOL'), mapel, topik, jenis, pertanyaan, JSON.stringify(opsi), kunci, bobot, '', now]);
    });

    if (!toInsert.length) return { success: false, message: 'Tidak ada baris soal valid (pastikan ada kolom Pertanyaan).' };
    const sheet = ss.getSheetByName('Bank_Soal');
    sheet.getRange(sheet.getLastRow() + 1, 1, toInsert.length, 10).setValues(toInsert);
    invalidateSheetCache_('Bank_Soal');
    writeLog_(ss, 'GURU', s.username, s.nama, 'UPLOAD_SOAL', toInsert.length + ' soal diunggah.');
    return { success: true, message: toInsert.length + ' soal berhasil diunggah ke Bank Soal!' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function deleteQuestion(token, idSoal) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const row = getSheetObjects_(ss, 'Bank_Soal', true).find(function(q) { return q.ID_Soal === idSoal; });
    if (!row) return { success: false, message: 'Soal tidak ditemukan.' };
    ss.getSheetByName('Bank_Soal').deleteRow(row._rowIndex);
    invalidateSheetCache_('Bank_Soal');
    return { success: true, message: 'Soal dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function getExams(token) {
  try {
    const s = requireRole_(token), ss = getDb_(), kMap = getKelasNameMap_(ss);
    let list = getSheetObjects_(ss, 'Ujian').filter(function(u) { return u.Status !== 'Dihapus'; });
    if (s.role === 'SISWA') list = list.filter(function(u) { return (u.ID_Kelas === s.idKelas || u.ID_Kelas === 'SEMUA') && u.Status === 'Aktif'; });
    const attempts = getSheetObjects_(ss, 'Pengerjaan_Ujian');
    return {
      success: true,
      ujianList: list.slice().reverse().map(function(u) {
        u.Nama_Kelas = u.ID_Kelas === 'SEMUA' ? 'Semua Kelas' : (kMap[u.ID_Kelas] || '-');
        u.Total_Peserta = attempts.filter(function(a) { return a.ID_Ujian === u.ID_Ujian && a.Status !== 'DIULANG'; }).length;
        return u;
      })
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveExam(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_(), judul = String(payload.judul || '').trim();
    if (!judul || !payload.idKelas) return { success: false, message: 'Judul ujian dan kelas wajib diisi.' };
    let soalIds = Array.isArray(payload.soalIds) ? payload.soalIds : [];
    const bank = getSheetObjects_(ss, 'Bank_Soal');
    if (!soalIds.length && Number(payload.autoPickCount) > 0) soalIds = shuffleArray_(bank.map(function(b) { return b.ID_Soal; })).slice(0, Number(payload.autoPickCount));
    if (!soalIds.length) return { success: false, message: 'Pilih minimal 1 soal.' };
    const jml = Math.min(soalIds.length, Math.max(1, Number(payload.jumlahSoal || soalIds.length))), durasi = Math.max(1, Number(payload.durasiMenit || 60));

    if (!payload.idUjian) {
      ss.getSheetByName('Ujian').appendRow([generateId_('UJN'), payload.idKelas, judul, String(payload.deskripsi || ''), JSON.stringify(soalIds), jml, durasi, payload.waktuMulai || '', payload.waktuSelesai || '', payload.acakSoal ? 'YA' : 'TIDAK', payload.acakOpsi ? 'YA' : 'TIDAK', payload.tampilNilai ? 'YA' : 'TIDAK', payload.status || 'Aktif', nowIso_()]);
      writeLog_(ss, 'GURU', s.username, s.nama, 'BUAT_UJIAN', judul);
    } else {
      const row = getSheetObjects_(ss, 'Ujian', true).find(function(u) { return u.ID_Ujian === payload.idUjian; });
      if (!row) return { success: false, message: 'Ujian tidak ditemukan.' };
      updateRowCells_(ss, 'Ujian', row._rowIndex, { 2: payload.idKelas, 3: judul, 4: String(payload.deskripsi || ''), 5: JSON.stringify(soalIds), 6: jml, 7: durasi, 8: payload.waktuMulai || '', 9: payload.waktuSelesai || '', 10: payload.acakSoal ? 'YA' : 'TIDAK', 11: payload.acakOpsi ? 'YA' : 'TIDAK', 12: payload.tampilNilai ? 'YA' : 'TIDAK', 13: payload.status || 'Aktif' });
    }
    invalidateSheetCache_('Ujian');
    return { success: true, message: 'Ujian tersimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function deleteExam(token, idUjian) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const row = getSheetObjects_(ss, 'Ujian', true).find(function(u) { return u.ID_Ujian === idUjian; });
    if (!row) return { success: false, message: 'Ujian tidak ditemukan.' };
    updateRowCells_(ss, 'Ujian', row._rowIndex, { 13: 'Dihapus' });
    invalidateSheetCache_('Ujian');
    return { success: true, message: 'Ujian dihapus.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function checkStudentExamState(token, idUjian, deviceToken) {
  try {
    const s = requireRole_(token, 'SISWA'), ss = getDb_();
    const attempts = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).filter(function(a) { return a.ID_Ujian === idUjian && a.ID_Kelas === s.idKelas && a.Status !== 'DIULANG'; });
    const my = attempts.find(function(a) { return a.Device_Token && a.Device_Token === deviceToken && a.Dikunci === 'YA'; });
    return {
      success: true, hasLockedAttempt: !!my,
      attemptSummary: my ? { idPengerjaan: my.ID_Pengerjaan, idSiswa: my.ID_Siswa, namaSiswa: my.Nama_Siswa, status: my.Status, totalNilai: my.Total_Nilai } : null,
      takenStudentIds: attempts.filter(function(a) { return a.Dikunci === 'YA'; }).map(function(a) { return a.ID_Siswa; })
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function startOrResumeExam(token, idUjian, idSiswa, deviceToken) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const s = requireRole_(token, 'SISWA');
    if (!deviceToken) return { success: false, message: 'Token perangkat invalid.' };
    const ss = getDb_();
    const ujian = getSheetObjects_(ss, 'Ujian').find(function(u) { return u.ID_Ujian === idUjian && u.Status === 'Aktif' && (u.ID_Kelas === s.idKelas || u.ID_Kelas === 'SEMUA'); });
    if (!ujian) return { success: false, message: 'Ujian tidak tersedia.' };

    const nowMs = Date.now();
    if (ujian.Waktu_Mulai) { const st = parseDateMs_(ujian.Waktu_Mulai); if (st && nowMs < st) return { success: false, message: 'Ujian dimulai pada: ' + ujian.Waktu_Mulai }; }
    if (ujian.Waktu_Selesai) { const en = parseDateMs_(ujian.Waktu_Selesai); if (en && nowMs > en) return { success: false, message: 'Jadwal ujian sudah berakhir.' }; }

    const attempts = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).filter(function(a) { return a.ID_Ujian === idUjian && a.ID_Kelas === s.idKelas && a.Status !== 'DIULANG'; });
    const devOwner = attempts.find(function(a) { return a.Device_Token === deviceToken && a.Dikunci === 'YA'; });
    if (devOwner && idSiswa && devOwner.ID_Siswa !== idSiswa) return { success: false, message: 'Perangkat terkunci atas nama "' + devOwner.Nama_Siswa + '".' };

    const targetId = devOwner ? devOwner.ID_Siswa : idSiswa;
    const siswa = getSheetObjects_(ss, 'Siswa').find(function(st) { return st.ID_Siswa === targetId && st.ID_Kelas === s.idKelas && st.Status === 'Aktif'; });
    if (!siswa) return { success: false, message: 'Identitas siswa tidak valid.' };

    const existing = attempts.find(function(a) { return a.ID_Siswa === siswa.ID_Siswa; });
    if (existing) {
      if (existing.Dikunci === 'YA' && existing.Device_Token && existing.Device_Token !== deviceToken) return { success: false, message: 'Identitas terkunci di perangkat lain.' };
      if (existing.Status === 'SELESAI') {
        return { success: false, alreadyFinished: true, result: { namaSiswa: existing.Nama_Siswa, totalNilai: ujian.Tampil_Nilai === 'YA' ? existing.Total_Nilai : 'Disembunyikan guru' } };
      }
      if (!existing.Device_Token || existing.Dikunci === 'TIDAK') {
        updateRowCells_(ss, 'Pengerjaan_Ujian', existing._rowIndex, { 6: deviceToken, 16: 'YA' });
        invalidateSheetCache_('Pengerjaan_Ujian');
      }
      const order = safeJsonParse_(existing.Urutan_Soal_JSON, []);
      const batas = parseDateMs_(existing.Batas_Waktu) || (nowMs + Number(ujian.Durasi_Menit) * 60000);
      return {
        success: true, resumed: true, idPengerjaan: existing.ID_Pengerjaan,
        siswa: { idSiswa: siswa.ID_Siswa, namaSiswa: siswa.Nama_Siswa },
        ujian: { idUjian: ujian.ID_Ujian, judul: ujian.Judul, durasiMenit: ujian.Durasi_Menit, tampilNilai: ujian.Tampil_Nilai },
        questions: buildExamQuestionsForStudent_(ss, order),
        savedAnswers: safeJsonParse_(existing.Jawaban_JSON, {}),
        remainingSeconds: Math.max(0, Math.floor((batas - nowMs) / 1000))
      };
    }

    let poolIds = safeJsonParse_(ujian.Daftar_ID_Soal_JSON, []);
    if (ujian.Acak_Soal === 'YA') poolIds = shuffleArray_(poolIds);
    poolIds = poolIds.slice(0, Number(ujian.Jumlah_Soal || poolIds.length));

    const bank = getSheetObjects_(ss, 'Bank_Soal'), orderPayload = [];
    poolIds.forEach(function(qid) {
      const q = bank.find(function(b) { return b.ID_Soal === qid; });
      if (!q) return;
      let opsi = safeJsonParse_(q.Opsi_JSON, []);
      if (ujian.Acak_Opsi === 'YA' && (q.Jenis_Soal === 'PG' || q.Jenis_Soal === 'PG_KOMPLEKS')) opsi = shuffleArray_(opsi);
      orderPayload.push({ idSoal: q.ID_Soal, optionKeys: opsi.map(function(o) { return o.key; }) });
    });

    let batasMs = nowMs + Number(ujian.Durasi_Menit || 60) * 60000;
    if (ujian.Waktu_Selesai) { const se = parseDateMs_(ujian.Waktu_Selesai); if (se && se < batasMs) batasMs = se; }
    const idP = generateId_('PRJ');
    ss.getSheetByName('Pengerjaan_Ujian').appendRow([idP, ujian.ID_Ujian, s.idKelas, siswa.ID_Siswa, siswa.Nama_Siswa, deviceToken, JSON.stringify(orderPayload), '{}', 'DIKERJAKAN', formatMs_(nowMs), formatMs_(batasMs), '', 0, 0, 0, 'YA']);
    invalidateSheetCache_('Pengerjaan_Ujian');
    writeLog_(ss, 'SISWA', siswa.ID_Siswa, siswa.Nama_Siswa, 'MULAI_UJIAN', ujian.Judul);

    return {
      success: true, resumed: false, idPengerjaan: idP,
      siswa: { idSiswa: siswa.ID_Siswa, namaSiswa: siswa.Nama_Siswa },
      ujian: { idUjian: ujian.ID_Ujian, judul: ujian.Judul, durasiMenit: ujian.Durasi_Menit, tampilNilai: ujian.Tampil_Nilai },
      questions: buildExamQuestionsForStudent_(ss, orderPayload), savedAnswers: {},
      remainingSeconds: Math.max(0, Math.floor((batasMs - nowMs) / 1000))
    };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function buildExamQuestionsForStudent_(ss, orderPayload) {
  const bank = getSheetObjects_(ss, 'Bank_Soal');
  return orderPayload.map(function(item) {
    const q = bank.find(function(b) { return b.ID_Soal === item.idSoal; });
    if (!q) return null;
    const raw = safeJsonParse_(q.Opsi_JSON, []);
    const ordered = Array.isArray(item.optionKeys) && item.optionKeys.length ? item.optionKeys.map(function(k) { return raw.find(function(o) { return o.key === k; }); }).filter(Boolean) : raw;
    return { idSoal: q.ID_Soal, jenisSoal: q.Jenis_Soal, pertanyaan: q.Pertanyaan, opsi: ordered, bobot: q.Bobot, idGambar: q.ID_Gambar_Drive || '' };
  }).filter(Boolean);
}

function saveExamProgress(token, idPengerjaan, deviceToken, answersObj) {
  try {
    const s = requireRole_(token, 'SISWA'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).find(function(p) { return p.ID_Pengerjaan === idPengerjaan && p.ID_Kelas === s.idKelas; });
    if (!row || row.Device_Token !== deviceToken) return { success: false, message: 'Sesi tidak valid.' };
    if (row.Status === 'SELESAI') return { success: false, alreadyFinished: true };
    updateRowCells_(ss, 'Pengerjaan_Ujian', row._rowIndex, { 8: JSON.stringify(answersObj || {}) });
    invalidateSheetCache_('Pengerjaan_Ujian');
    return { success: true, savedAt: nowIso_() };
  } catch (err) { return { success: false, message: err.message }; }
}

function submitExam(token, idPengerjaan, deviceToken, answersObj) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const s = requireRole_(token, 'SISWA'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).find(function(p) { return p.ID_Pengerjaan === idPengerjaan && p.ID_Kelas === s.idKelas; });
    if (!row || row.Device_Token !== deviceToken) return { success: false, message: 'Sesi perangkat tidak valid.' };
    if (row.Status === 'SELESAI') return { success: false, message: 'Ujian sudah dikumpulkan.' };

    const ujian = getSheetObjects_(ss, 'Ujian').find(function(u) { return u.ID_Ujian === row.ID_Ujian; });
    const bank = getSheetObjects_(ss, 'Bank_Soal');
    const order = safeJsonParse_(row.Urutan_Soal_JSON, []), answers = answersObj || safeJsonParse_(row.Jawaban_JSON, {});
    let maxBobot = 0, earnedAuto = 0, hasEssay = false;
    const now = nowIso_(), detailRows = [];

    order.forEach(function(item) {
      const q = bank.find(function(b) { return b.ID_Soal === item.idSoal; });
      if (!q) return;
      const bobot = Math.max(1, Number(q.Bobot || 1)); maxBobot += bobot;
      const ans = answers[q.ID_Soal]; let benar = 'TIDAK', skor = 0;

      if (q.Jenis_Soal === 'PG' || q.Jenis_Soal === 'BENAR_SALAH') {
        if (String(ans || '').trim().toLowerCase() === String(q.Kunci_Jawaban || '').trim().toLowerCase()) { benar = 'YA'; skor = bobot; }
      } else if (q.Jenis_Soal === 'PG_KOMPLEKS') {
        const keyArr = safeJsonParse_(q.Kunci_Jawaban, String(q.Kunci_Jawaban || '').split(',').map(function(x){return x.trim();}).filter(Boolean)).sort();
        const ansArr = (Array.isArray(ans) ? ans : []).slice().sort();
        if (keyArr.length && JSON.stringify(keyArr) === JSON.stringify(ansArr)) { benar = 'YA'; skor = bobot; }
      } else if (q.Jenis_Soal === 'ISIAN') {
        const valid = String(q.Kunci_Jawaban || '').split('|').map(function(v) { return v.trim().toLowerCase(); }).filter(Boolean);
        if (valid.indexOf(String(ans || '').trim().toLowerCase()) !== -1) { benar = 'YA'; skor = bobot; }
      } else if (q.Jenis_Soal === 'URAIAN') { hasEssay = true; benar = 'KOREKSI_MANUAL'; }

      earnedAuto += skor;
      detailRows.push([generateId_('JWB'), idPengerjaan, row.ID_Ujian, row.ID_Siswa, q.ID_Soal, q.Jenis_Soal, typeof ans === 'object' ? JSON.stringify(ans) : String(ans || ''), benar, skor, '', now]);
    });

    if (detailRows.length) { const js = ss.getSheetByName('Jawaban_Ujian'); js.getRange(js.getLastRow() + 1, 1, detailRows.length, 11).setValues(detailRows); }
    const finalScore = maxBobot > 0 ? Math.round((earnedAuto / maxBobot) * 1000) / 10 : 0;
    updateRowCells_(ss, 'Pengerjaan_Ujian', row._rowIndex, { 8: JSON.stringify(answers), 9: 'SELESAI', 12: now, 13: earnedAuto, 14: 0, 15: finalScore, 16: 'YA' });
    invalidateSheetCache_('Pengerjaan_Ujian'); invalidateSheetCache_('Jawaban_Ujian');
    upsertGradeRecord_(ss, { idKelas: row.ID_Kelas, idSiswa: row.ID_Siswa, namaSiswa: row.Nama_Siswa, sumber: 'UJIAN', idReferensi: row.ID_Ujian, judul: ujian ? ujian.Judul : 'Ujian', nilai: finalScore, komentar: hasEssay ? 'Menunggu koreksi uraian' : 'Nilai otomatis' });
    writeLog_(ss, 'SISWA', row.ID_Siswa, row.Nama_Siswa, 'SELESAI_UJIAN', (ujian ? ujian.Judul : '') + ' | ' + finalScore);
    return { success: true, tampilNilai: ujian ? ujian.Tampil_Nilai === 'YA' : true, hasEssay: hasEssay, totalNilai: finalScore };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function getExamMonitoring(token, idUjian) {
  try {
    requireRole_(token, 'GURU');
    return { success: true, attempts: getSheetObjects_(getDb_(), 'Pengerjaan_Ujian', true).filter(function(a) { return a.ID_Ujian === idUjian && a.Status !== 'DIULANG'; }) };
  } catch (err) { return { success: false, message: err.message }; }
}

function unlockExamAttempt(token, idPengerjaan, mode) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const row = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).find(function(p) { return p.ID_Pengerjaan === idPengerjaan; });
    if (!row) return { success: false, message: 'Data tidak ditemukan.' };
    updateRowCells_(ss, 'Pengerjaan_Ujian', row._rowIndex, mode === 'RETAKE' ? { 6: '', 9: 'DIULANG', 16: 'TIDAK' } : { 6: '', 16: 'TIDAK' });
    invalidateSheetCache_('Pengerjaan_Ujian');
    writeLog_(ss, 'GURU', s.username, s.nama, mode === 'RETAKE' ? 'IZIN_ULANG_UJIAN' : 'BUKA_KUNCI_UJIAN', row.Nama_Siswa);
    return { success: true, message: mode === 'RETAKE' ? 'Siswa diizinkan ujian ulang.' : 'Kunci perangkat dibuka.' };
  } catch (err) { return { success: false, message: err.message }; }
}

function getExamAttemptAnswersForGrading(token, idPengerjaan) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const attempt = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).find(function(p) { return p.ID_Pengerjaan === idPengerjaan; });
    if (!attempt) return { success: false, message: 'Tidak ditemukan.' };
    const bank = getSheetObjects_(ss, 'Bank_Soal');
    const answers = getSheetObjects_(ss, 'Jawaban_Ujian', true).filter(function(j) { return j.ID_Pengerjaan === idPengerjaan; }).map(function(j) {
      const q = bank.find(function(b) { return b.ID_Soal === j.ID_Soal; }) || {};
      return { ID_Jawaban: j.ID_Jawaban, Jenis_Soal: j.Jenis_Soal, Pertanyaan: q.Pertanyaan || '-', Bobot_Maks: Number(q.Bobot || 1), Jawaban_Siswa: j.Jawaban_Siswa, Skor: Number(j.Skor || 0), Komentar_Guru: j.Komentar_Guru || '' };
    });
    return { success: true, attempt: attempt, answers: answers };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveManualExamGrades(token, idPengerjaan, updates) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const attempt = getSheetObjects_(ss, 'Pengerjaan_Ujian', true).find(function(p) { return p.ID_Pengerjaan === idPengerjaan; });
    if (!attempt) return { success: false, message: 'Data tidak ditemukan.' };
    const allAns = getSheetObjects_(ss, 'Jawaban_Ujian', true).filter(function(j) { return j.ID_Pengerjaan === idPengerjaan; });
    const bank = getSheetObjects_(ss, 'Bank_Soal'), now = nowIso_();

    updates.forEach(function(u) {
      const target = allAns.find(function(a) { return a.ID_Jawaban === u.idJawaban; });
      if (target) {
        const sc = Math.max(0, Number(u.skor || 0));
        updateRowCells_(ss, 'Jawaban_Ujian', target._rowIndex, { 8: sc > 0 ? 'DINILAI' : 'TIDAK', 9: sc, 10: String(u.komentar || ''), 11: now });
        target.Skor = sc;
      }
    });

    let totalSkor = 0, skorManual = 0, maxBobot = 0;
    allAns.forEach(function(a) {
      const q = bank.find(function(b) { return b.ID_Soal === a.ID_Soal; });
      maxBobot += Number(q ? q.Bobot : 1);
      totalSkor += Number(a.Skor || 0);
      if (a.Jenis_Soal === 'URAIAN') skorManual += Number(a.Skor || 0);
    });
    const totalNilai = maxBobot > 0 ? Math.round((totalSkor / maxBobot) * 1000) / 10 : 0;
    updateRowCells_(ss, 'Pengerjaan_Ujian', attempt._rowIndex, { 14: skorManual, 15: totalNilai });
    invalidateSheetCache_('Pengerjaan_Ujian'); invalidateSheetCache_('Jawaban_Ujian');

    const ujian = getSheetObjects_(ss, 'Ujian').find(function(u) { return u.ID_Ujian === attempt.ID_Ujian; });
    upsertGradeRecord_(ss, { idKelas: attempt.ID_Kelas, idSiswa: attempt.ID_Siswa, namaSiswa: attempt.Nama_Siswa, sumber: 'UJIAN', idReferensi: attempt.ID_Ujian, judul: ujian ? ujian.Judul : 'Ujian', nilai: totalNilai, komentar: 'Sudah dikoreksi guru' });
    writeLog_(ss, 'GURU', s.username, s.nama, 'KOREKSI_UJIAN', attempt.Nama_Siswa + ': ' + totalNilai);
    return { success: true, message: 'Koreksi disimpan. Total Nilai: ' + totalNilai };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

/**
 * ============================================================================
 * 8. ABSENSI, PENILAIAN & LAPORAN
 * ============================================================================
 */
function getAttendanceSheet(token, idKelas, tanggal) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_();
    const siswaList = getStudentsByClassId_(ss, idKelas);
    const records = getSheetObjects_(ss, 'Absensi', true).filter(function(a) { return a.ID_Kelas === idKelas && String(a.Tanggal).substring(0, 10) === tanggal; });
    return {
      success: true,
      rows: siswaList.map(function(st) {
        const rec = records.find(function(r) { return r.ID_Siswa === st.idSiswa; });
        return { idSiswa: st.idSiswa, namaSiswa: st.namaSiswa, status: rec ? rec.Status_Kehadiran : 'Hadir', keterangan: rec ? rec.Keterangan : '' };
      })
    };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveAttendanceBatch(token, idKelas, tanggal, entries) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = requireRole_(token, 'GURU');
    if (!idKelas || !tanggal) return { success: false, message: 'Kelas dan tanggal wajib dipilih.' };
    const ss = getDb_(), sheet = ss.getSheetByName('Absensi'), now = nowIso_(), newRows = [];
    const existing = getSheetObjects_(ss, 'Absensi', true).filter(function(a) { return a.ID_Kelas === idKelas && String(a.Tanggal).substring(0, 10) === tanggal; });
    entries.forEach(function(e) {
      const match = existing.find(function(ex) { return ex.ID_Siswa === e.idSiswa; });
      if (match) updateRowCells_(ss, 'Absensi', match._rowIndex, { 6: e.status, 7: String(e.keterangan || ''), 8: s.nama, 9: now });
      else newRows.push([generateId_('ABS'), tanggal, idKelas, e.idSiswa, e.namaSiswa, e.status, String(e.keterangan || ''), s.nama, now]);
    });
    if (newRows.length) sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, 9).setValues(newRows);
    invalidateSheetCache_('Absensi');
    writeLog_(ss, 'GURU', s.username, s.nama, 'SIMPAN_ABSENSI', tanggal);
    return { success: true, message: 'Absensi berhasil disimpan.' };
  } catch (err) { return { success: false, message: err.message }; }
  finally { lock.releaseLock(); }
}

function getAttendanceRecap(token, filter) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_(), kMap = getKelasNameMap_(ss), f = filter || {};
    let rows = getSheetObjects_(ss, 'Absensi');
    if (f.idKelas) rows = rows.filter(function(r) { return r.ID_Kelas === f.idKelas; });
    if (f.tglMulai) rows = rows.filter(function(r) { return String(r.Tanggal).substring(0, 10) >= f.tglMulai; });
    if (f.tglSelesai) rows = rows.filter(function(r) { return String(r.Tanggal).substring(0, 10) <= f.tglSelesai; });
    return { success: true, rows: rows.slice().reverse().map(function(r) { r.Tanggal = String(r.Tanggal).substring(0, 10); r.Nama_Kelas = kMap[r.ID_Kelas] || '-'; return r; }) };
  } catch (err) { return { success: false, message: err.message }; }
}

function getGradesAndReport(token, filter) {
  try {
    requireRole_(token, 'GURU'); const ss = getDb_(), kMap = getKelasNameMap_(ss), f = filter || {};
    let rows = getSheetObjects_(ss, 'Nilai').map(function(n) { n.Nama_Kelas = kMap[n.ID_Kelas] || '-'; n.Tanggal_Pendek = String(n.Tanggal || '').substring(0, 10); return n; });
    if (f.idKelas) rows = rows.filter(function(n) { return n.ID_Kelas === f.idKelas; });
    if (f.namaSiswa) { const q = String(f.namaSiswa).toLowerCase(); rows = rows.filter(function(n) { return String(n.Nama_Siswa).toLowerCase().indexOf(q) !== -1; }); }
    if (f.sumber) rows = rows.filter(function(n) { return n.Sumber === f.sumber; });
    if (f.tglMulai) rows = rows.filter(function(n) { return n.Tanggal_Pendek >= f.tglMulai; });
    if (f.tglSelesai) rows = rows.filter(function(n) { return n.Tanggal_Pendek <= f.tglSelesai; });

    const sum = {};
    rows.forEach(function(n) {
      if (!sum[n.ID_Siswa]) sum[n.ID_Siswa] = { idSiswa: n.ID_Siswa, namaSiswa: n.Nama_Siswa, namaKelas: n.Nama_Kelas, total: 0, count: 0 };
      sum[n.ID_Siswa].total += Number(n.Nilai || 0); sum[n.ID_Siswa].count++;
    });
    const avg = Object.keys(sum).map(function(k) { const it = sum[k]; it.rataRata = it.count ? Math.round((it.total / it.count) * 10) / 10 : 0; return it; });
    return { success: true, grades: rows.slice().reverse(), studentAverages: avg };
  } catch (err) { return { success: false, message: err.message }; }
}

function saveManualGrade(token, payload) {
  try {
    const s = requireRole_(token, 'GURU'), ss = getDb_();
    const siswa = getSheetObjects_(ss, 'Siswa').find(function(st) { return st.ID_Siswa === payload.idSiswa; });
    if (!siswa) return { success: false, message: 'Siswa tidak ditemukan.' };
    const val = Number(payload.nilai);
    if (isNaN(val) || val < 0 || val > 100) return { success: false, message: 'Nilai harus 0 - 100.' };
    ss.getSheetByName('Nilai').appendRow([generateId_('NIL'), siswa.ID_Kelas, siswa.ID_Siswa, siswa.Nama_Siswa, 'MANUAL', '-', String(payload.judul || 'Penilaian'), val, String(payload.komentar || ''), nowIso_()]);
    invalidateSheetCache_('Nilai');
    return { success: true, message: 'Nilai ditambahkan.' };
  } catch (err) { return { success: false, message: err.message }; }
}

/**
 * ============================================================================
 * 9. HELPER & CACHE ENGINE
 * ============================================================================
 */
function saveBase64ToDrive_(fileData, subFolderName) {
  const bytes = Utilities.base64Decode(fileData.base64Data);
  if (bytes.length > CONFIG.MAX_UPLOAD_BYTES) throw new Error('Ukuran file maksimal 8 MB.');
  const file = getDriveFolderByKey_(subFolderName).createFile(Utilities.newBlob(bytes, fileData.mimeType || 'application/octet-stream', fileData.fileName || 'file'));
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return { fileId: file.getId(), fileName: file.getName() };
}

function upsertGradeRecord_(ss, g) {
  const sheet = ss.getSheetByName('Nilai');
  const match = getSheetObjects_(ss, 'Nilai', true).find(function(r) { return r.ID_Siswa === g.idSiswa && r.Sumber === g.sumber && r.ID_Referensi === g.idReferensi; });
  const now = nowIso_();
  if (match) updateRowCells_(ss, 'Nilai', match._rowIndex, { 7: g.judul, 8: g.nilai, 9: g.komentar, 10: now });
  else sheet.appendRow([generateId_('NIL'), g.idKelas, g.idSiswa, g.namaSiswa, g.sumber, g.idReferensi, g.judul, g.nilai, g.komentar, now]);
  invalidateSheetCache_('Nilai');
}

function requireRole_(token, expectedRole) {
  const s = getSession_(token);
  if (!s) throw new Error('Sesi berakhir. Silakan login ulang.');
  if (expectedRole && s.role !== expectedRole) throw new Error('Akses ditolak.');
  return s;
}

function saveSession_(token, obj) { CacheService.getScriptCache().put('SESSION_' + token, JSON.stringify(obj), CONFIG.SESSION_TTL_SECONDS); }
function getSession_(token) { if (!token) return null; const r = CacheService.getScriptCache().get('SESSION_' + token); try { return r ? JSON.parse(r) : null; } catch (e) { return null; } }

function hashPassword_(password, salt) {
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(salt) + '::' + String(password), Utilities.Charset.UTF_8);
  return d.map(function(b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}

function generateId_(p) { return p + '_' + Date.now().toString(36).toUpperCase() + '_' + Math.random().toString(36).substring(2, 6).toUpperCase(); }
function generateToken_(len) { return (Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '')).substring(0, len || 32); }
function nowIso_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'); }
function nowDateOnly_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd'); }
function formatMs_(ms) { return Utilities.formatDate(new Date(ms), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'); }
function parseDateMs_(v) { if (!v) return null; if (v instanceof Date) return v.getTime(); const d = new Date(String(v).trim().replace(' ', 'T')); return isNaN(d.getTime()) ? null : d.getTime(); }
function normalizeCellValue_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss') : v; }

function invalidateSheetCache_(sheetName) {
  delete _MEM_SHEETS[sheetName];
  try { CacheService.getScriptCache().remove('SH_' + sheetName); } catch (e) {}
}

function getSheetObjects_(ss, sheetName, bypassCache) {
  if (!bypassCache && _MEM_SHEETS[sheetName]) return _MEM_SHEETS[sheetName];
  if (!bypassCache) {
    try {
      const cached = CacheService.getScriptCache().get('SH_' + sheetName);
      if (cached) {
        const parsed = JSON.parse(cached);
        _MEM_SHEETS[sheetName] = parsed;
        return parsed;
      }
    } catch (e) {}
  }

  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) { _MEM_SHEETS[sheetName] = []; return []; }
  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0], out = [];
  for (let r = 1; r < values.length; r++) {
    const obj = { _rowIndex: r + 1 };
    let has = false;
    for (let c = 0; c < headers.length; c++) {
      const v = normalizeCellValue_(values[r][c]);
      if (v !== '' && v !== null && v !== undefined) has = true;
      obj[headers[c]] = v;
    }
    if (has) out.push(obj);
  }
  _MEM_SHEETS[sheetName] = out;
  try {
    const str = JSON.stringify(out);
    if (str.length < 90000) CacheService.getScriptCache().put('SH_' + sheetName, str, CONFIG.SHEET_CACHE_TTL);
  } catch (e) {}
  return out;
}

function getStudentsByClassId_(ss, idKelas) {
  return getSheetObjects_(ss, 'Siswa').filter(function(s) { return s.ID_Kelas === idKelas && s.Status === 'Aktif'; })
    .map(function(s) { return { idSiswa: s.ID_Siswa, nisn: s.NISN, namaSiswa: s.Nama_Siswa, jenisKelamin: s.Jenis_Kelamin }; })
    .sort(function(a, b) { return String(a.namaSiswa).localeCompare(String(b.namaSiswa)); });
}

function getKelasNameMap_(ss) {
  const m = {}; getSheetObjects_(ss, 'Kelas').forEach(function(k) { m[k.ID_Kelas] = k.Nama_Kelas; }); return m;
}

function getSettingsMap_(ss) {
  const m = {}; getSheetObjects_(ss, 'Pengaturan').forEach(function(r) { if (r.Kunci) m[String(r.Kunci)] = r.Nilai; }); return m;
}

function upsertSetting_(ss, key, val, desc) {
  const sheet = ss.getSheetByName('Pengaturan'), lastRow = sheet.getLastRow(), now = nowIso_();
  if (lastRow > 1) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === String(key)) { sheet.getRange(i + 2, 2, 1, 3).setValues([[val, desc || '', now]]); invalidateSheetCache_('Pengaturan'); return; }
    }
  }
  sheet.appendRow([key, val, desc || '', now]);
  invalidateSheetCache_('Pengaturan');
}

function updateRowCells_(ss, sheetName, rowIndex, colMap) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || rowIndex <= 1) return;
  Object.keys(colMap).forEach(function(col) { sheet.getRange(rowIndex, Number(col)).setValue(colMap[col]); });
}

function shuffleArray_(arr) {
  const c = arr.slice();
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = c[i]; c[i] = c[j]; c[j] = t; }
  return c;
}

function safeJsonParse_(s, fb) { try { return JSON.parse(s); } catch (e) { return fb; } }

function writeLog_(ss, role, userId, namaUser, aksi, detail) {
  try {
    const sh = ss.getSheetByName('Log_Aktivitas');
    if (sh) { sh.appendRow([generateId_('LOG'), nowIso_(), role, userId, namaUser, aksi, detail]); invalidateSheetCache_('Log_Aktivitas'); }
  } catch (e) {}
}
