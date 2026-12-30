function normalize(rows) {
  const ids = new Set()
  const valid = n => Number.isSafeInteger(n) && Math.abs(n) <= 8640000000000000
  if (!Array.isArray(rows)) throw Error('Неверный формат списка')
  return rows.map(row => {
    const legacy = row && !('updated' in row) && valid(row.date)
    const item = legacy ? {...row, created:null, updated:row.date, meeting:null} : row
    if (!item || !Number.isSafeInteger(item.id) || ids.has(item.id) ||
        typeof item.title !== 'string' || typeof item.body !== 'string' ||
        !valid(item.updated) || (item.created !== null && !valid(item.created)) ||
        (item.meeting !== null && !valid(item.meeting))) throw Error('Повреждены данные заметки')
    ids.add(item.id)
    return item
  })
}

function fileStore(fs, path) {
  const backup = path + '.bak'
  const temp = path + '.tmp'
  return {
    async read() {
      if (!(await fs.getInfoAsync(path)).exists) {
        if (!(await fs.getInfoAsync(backup)).exists) return []
        await fs.moveAsync({from:backup,to:path})
      }
      return normalize(JSON.parse(await fs.readAsStringAsync(path)))
    },
    async write(rows) {
      await fs.writeAsStringAsync(temp, JSON.stringify(normalize(rows)))
      if ((await fs.getInfoAsync(path)).exists) {
        await fs.deleteAsync(backup, {idempotent:true})
        await fs.moveAsync({from:path,to:backup})
      }
      await fs.moveAsync({from:temp,to:path})
    }
  }
}

function sqlStore(db) {
  db.withTransactionSync(() => {
    db.execSync('CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT, body TEXT, date INTEGER)')
    const columns = db.getAllSync('PRAGMA table_info(notes)').map(c => c.name)
    if (!columns.includes('created')) db.execSync('ALTER TABLE notes ADD COLUMN created INTEGER')
    if (!columns.includes('meeting')) db.execSync('ALTER TABLE notes ADD COLUMN meeting INTEGER')
    if (columns.includes('date')) db.execSync('ALTER TABLE notes RENAME COLUMN date TO updated')
  })
  return {
    read: () => normalize(db.getAllSync('SELECT * FROM notes ORDER BY updated DESC')),
    write(rows) {
      normalize(rows)
      db.withTransactionSync(() => {
        db.execSync('DELETE FROM notes')
        for (const r of rows)
          db.runSync('INSERT INTO notes (id,title,body,created,updated,meeting) VALUES (?,?,?,?,?,?)',
            r.id, r.title, r.body, r.created, r.updated, r.meeting)
      })
    }
  }
}

module.exports = {fileStore, sqlStore}
