function save(rows, id, title, body, meeting = null) {
  if (!title.trim() || !body.trim()) throw Error('Заполните заголовок и текст')
  const updated = Date.now()
  const old = rows.find(row => row.id === id)
  const note = {
    id: id ?? Math.max(updated, ...rows.map(row => row.id + 1)),
    title: title.trim(), body: body.trim(), meeting,
    created: old ? old.created : updated, updated
  }
  return [note, ...remove(rows, note.id)]
}

function remove(rows, id) {
  return rows.filter(row => row.id !== id)
}

function day(value) {
  return new Date(value).toLocaleDateString('ru-RU')
}

function time(value) {
  const d = new Date(value)
  return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
}

function search(rows, query, dateFilter = null, timeFilter = null) {
  return rows.filter(row => {
    const date = row.meeting == null ? '' : day(row.meeting)
    const clock = row.meeting == null ? '' : time(row.meeting)
    return (dateFilter == null || date === day(dateFilter)) &&
      (timeFilter == null || clock === time(timeFilter)) &&
      [row.title, row.body, date, clock].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
}

module.exports = {save, remove, search, day, time}
