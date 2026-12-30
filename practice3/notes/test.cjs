const assert = require('node:assert/strict')
const {save, remove, search} = require('./model')
let rows = save([], null, ' План ', 'Встреча')
assert.equal(rows[0].title, 'План')
assert.ok(Number.isFinite(rows[0].updated))
const id = rows[0].id
rows = save(rows, null, 'План', 'Обед')
assert.equal(search(rows, 'ВСТР').length, 1)
assert.equal(search(rows, 'план').length, 2)
assert.equal(search(rows, 'отчёт').length, 0)
rows = save(rows, id, 'Итоги', 'Протокол')
assert.equal(rows.length, 2)
assert.equal(rows[0].body, 'Протокол')
assert.throws(() => save(rows, null, ' ', 'текст'))
assert.throws(() => save(rows, null, 'тема', ' '))
assert.equal(remove(rows, id)[0].body, 'Обед')
assert.equal(remove(rows, id).length, 1)
console.log('11 assertions passed')

const {fileStore, sqlStore} = require('./storage')
const {day} = require('./model')
const {DatabaseSync} = require('node:sqlite')
const fs = require('node:fs/promises')
const meeting = new Date(2027, 1, 10, 9, 15).getTime()
const plan = save([], null, 'План', 'Текст', meeting)
const changed = save(plan, plan[0].id, 'План', 'Текст', meeting + 60000)
assert.equal(changed[0].created, plan[0].created)
assert.equal(search(plan, day(meeting)).length, 1)
assert.equal(search(plan, '09:15').length, 1)
assert.equal(search(plan, 'план', meeting, meeting).length, 1)
assert.equal(search(changed, '', null, meeting).length, 0)
assert.equal(search(plan, '', meeting + 86400000).length, 0)
assert.equal(search(rows, '', meeting).length, 0)
assert.equal(save(plan, plan[0].id, 'План', 'Текст', null)[0].meeting, null)

async function check() {
  const db = new DatabaseSync(':memory:')
  db.exec("CREATE TABLE notes(id INTEGER PRIMARY KEY,title TEXT,body TEXT,date INTEGER); INSERT INTO notes VALUES(1,'A','B',123)")
  const sql = sqlStore({
    execSync: s => db.exec(s),
    getAllSync: s => db.prepare(s).all().map(row => ({...row})),
    runSync: (s,...params) => db.prepare(s).run(...params),
    withTransactionSync(action) {
      db.exec('BEGIN')
      try {
        action()
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  })
  assert.equal(sql.read()[0].updated, 123)
  sql.write(plan)
  assert.deepEqual(sql.read(), plan)
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON notes BEGIN SELECT RAISE(ABORT,'full'); END")
  assert.throws(() => sql.write(changed), /full/)
  assert.deepEqual(sql.read(), plan)
  db.close()

  const dir = await fs.mkdtemp('test-notes-')
  const path = dir + '/notes.json'
  const adapter = {
    getInfoAsync: async file => ({exists: !!await fs.stat(file, {throwIfNoEntry:false}).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })}),
    readAsStringAsync: file => fs.readFile(file,'utf8'),
    writeAsStringAsync: fs.writeFile,
    deleteAsync: file => fs.rm(file,{force:true}),
    moveAsync: ({from,to}) => fs.rename(from,to)
  }
  try {
    const file = fileStore(adapter,path)
    await fs.writeFile(path, JSON.stringify([{id:1,title:'A',body:'B',date:123}]))
    assert.equal((await file.read())[0].created, null)
    await file.write(plan)
    assert.deepEqual(await file.read(), plan)
    const faulty = fileStore({...adapter, moveAsync(args) {
      if (args.to === path) throw Error('disk')
      return adapter.moveAsync(args)
    }},path)
    await assert.rejects(faulty.write(changed), /disk/)
    assert.deepEqual(await file.read(), plan)
    await fs.writeFile(path, '{')
    await assert.rejects(file.read(), SyntaxError)
    await fs.writeFile(path, '[{"id":1}]')
    await assert.rejects(file.read(), /Повреждены/)
  } finally {
    await fs.rm(dir,{recursive:true})
  }
  console.log('Meeting and storage checks passed')
}
check().catch(error => {
  console.error(error)
  process.exitCode = 1
})
