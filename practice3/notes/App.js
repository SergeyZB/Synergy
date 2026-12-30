import React, {useState} from 'react'
import {Alert, Button, ScrollView, Text, TextInput, Pressable} from 'react-native'
import * as SQLite from 'expo-sqlite'
import * as FS from 'expo-file-system/legacy'
import {save, remove, search} from './model'

const path = FS.documentDirectory + 'notes.json'
const field = {padding: 14, backgroundColor: 'white', borderRadius: 12, marginVertical: 8}
const heading = {fontSize: 22, fontWeight: '600', color: '#183652'}

import {DateTimePickerAndroid} from '@react-native-community/datetimepicker'
import {fileStore, sqlStore} from './storage'
import {day, time} from './model'

function storage(sql) {
  return sql ? sqlStore(SQLite.openDatabaseSync('notes.db')) : fileStore(FS, path)
}

function pick(mode, value, apply) {
  DateTimePickerAndroid.open({
    mode, value:new Date(value ?? Date.now()), is24Hour:true,
    onChange(event, selected) {
      if (event.type !== 'set' || !selected) return
      const result = new Date(value ?? selected)
      if (mode === 'date') result.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate())
      else result.setHours(selected.getHours(), selected.getMinutes())
      result.setSeconds(0,0)
      apply(result.getTime())
    }
  })
}
export default function App() {
  const [store, setStore] = useState(null)
  const [rows, setRows] = useState([])
  const [draft, edit] = useState(null)
  const [query, filter] = useState('')
  const [busy, lock] = useState(false)

  async function run(action) {
    lock(true)
    try {
      await action()
    } catch (error) {
      Alert.alert('Ошибка', error.message)
    } finally {
      lock(false)
    }
  }

  function open(sql) {
    run(async () => {
      const source = storage(sql)
      setRows(await source.read())
      setStore({...source, name: sql ? 'SQLite' : 'Файл'})
      filter(''); setDate(null); setTime(null)
    })
  }

  function commit(change) {
    run(async () => {
      const next = change()
      await store.write(next)
      setRows(next)
      edit(null)
      filter(''); setDate(null); setTime(null)
    })
  }

  const [dateFilter, setDate] = useState(null)
  const [timeFilter, setTime] = useState(null)
  const visible = search(rows, query, dateFilter, timeFilter)
  return <ScrollView style={{backgroundColor:'#eef4fa'}} contentContainerStyle={{padding:20, paddingVertical:60}}
    keyboardShouldPersistTaps="handled">
    <Text style={heading}>Рабочие заметки</Text>
    {!store ? <>
      <Text style={field}>Выберите хранилище. У каждого свой список заметок.</Text>
      <Button disabled={busy} title="SQLite" onPress={() => open(true)}/>
      <Button disabled={busy} title="Файл на устройстве" onPress={() => open(false)}/>
    </> : draft ? <>
      <TextInput style={field} placeholder="Заголовок" value={draft.title}
        onChangeText={title => edit({...draft,title})}/>
      <TextInput multiline style={[field,{minHeight:160,textAlignVertical:'top'}]} placeholder="Содержание"
        value={draft.body} onChangeText={body => edit({...draft,body})}/>
      <Text>Встреча · местное время</Text>
      <Button title={draft.meeting == null ? 'Назначить встречу' : day(draft.meeting)}
        onPress={() => pick('date', draft.meeting, meeting => edit({...draft,meeting}))}/>
      {draft.meeting != null && <>
        <Button title={time(draft.meeting)} onPress={() => pick('time', draft.meeting, meeting => edit({...draft,meeting}))}/>
        <Button title="Убрать встречу" onPress={() => edit({...draft,meeting:null})}/>
      </>}
      <Button disabled={busy} title="Сохранить" onPress={() => commit(() => save(rows,draft.id,draft.title,draft.body,draft.meeting))}/>
      <Button disabled={busy} title="Отмена" onPress={() => edit(null)}/>
      {draft.id != null && <Button disabled={busy} color="#b42639" title="Удалить"
        onPress={() => Alert.alert('Удалить заметку?', draft.title, [
          {text:'Отмена'}, {text:'Удалить', onPress:() => commit(() => remove(rows,draft.id))}
        ])}/>}
    </> : <>
      <Button title={store.name + ' · Сменить хранилище'} onPress={() => setStore(null)}/>
      <TextInput style={field} placeholder="Поиск по тексту, дате или времени" value={query} onChangeText={filter}/>
      <Button title={dateFilter == null ? 'Дата встречи' : day(dateFilter)} onPress={() => pick('date',dateFilter,setDate)}/>
      <Button title={timeFilter == null ? 'Время встречи' : time(timeFilter)} onPress={() => pick('time',timeFilter,setTime)}/>
      <Button title="Сбросить поиск и фильтры" onPress={() => {filter(''); setDate(null); setTime(null)}}/>
      <Button title="+ Новая заметка" onPress={() => edit({title:'',body:''})}/>
      {!visible.length && <Text style={field}>{query || dateFilter != null || timeFilter != null ? 'Ничего не найдено' : 'Заметок пока нет'}</Text>}
      {visible.map(row => <Pressable key={row.id} style={field} onPress={() => edit(row)}>
        <Text style={heading}>{row.title}</Text>
        <Text>{row.meeting == null ? 'Без встречи' : 'Встреча: ' + day(row.meeting) + ' ' + time(row.meeting)}</Text>
        <Text>Создано: {row.created == null ? 'неизвестно' : new Date(row.created).toLocaleString('ru-RU')}</Text>
        <Text>Изменено: {new Date(row.updated).toLocaleString('ru-RU')}</Text>
        <Text numberOfLines={3}>{row.body}</Text>
      </Pressable>)}
    </>}
  </ScrollView>
}

