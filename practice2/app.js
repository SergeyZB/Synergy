const pages = {blog:'Блог', shop:'Книжный магазин', trips:'Дневник путешествий'};
const STORAGE = 'web-practice-v1';
function stored(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
const state = stored(STORAGE) || {
  members:[], current:'', subscriptions:{}, posts:[
    {id:'welcome', author:'Редакция', title:'Как начать вести блог', body:'Поделитесь первой идеей и добавьте тему записи.', tags:['советы'], hidden:false, access:[], requests:[], comments:[]}
  ], books:[
    {id:'master', title:'Мастер и Маргарита', author:'Михаил Булгаков', category:'Роман', year:1940, price:450, available:true},
    {id:'hobbit', title:'Хоббит', author:'Джон Толкин', category:'Фэнтези', year:1937, price:620, available:true},
    {id:'ocean', title:'Остров сокровищ', author:'Роберт Стивенсон', category:'Приключения', year:1883, price:390, available:true}
  ], orders:[], trips:[
    {id:'kazan', author:'Редакция', title:'Выходные в Казани', location:'Казань', cost:6500, places:'Казанский кремль, набережная'},
  ],
};
// The launcher and the individual pages use one data set on the same origin.
const dedicated = document.body.dataset.app || '';
let page = dedicated || (pages[location.hash.slice(1)] ? location.hash.slice(1) : 'blog');
state.credentials ||= {};
state.subscriptions ||= {};
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
const blockedName = name => ['Редакция','__proto__','constructor','prototype'].includes(name) || name.includes('|');
let bookDB = null;
function openBooks() {
  return new Promise(resolve => {
    if (!window.indexedDB) { resolve(null); return; }
    let request;
    try { request = indexedDB.open('web-practice-library', 1); } catch { resolve(null); return; }
    request.onupgradeneeded = () => request.result.createObjectStore('books', {keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => resolve(null);
  });
}
function readBooks(db) {
  return new Promise(resolve => {
    const request = db.transaction('books','readonly').objectStore('books').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}
function writeBooks() {
  if (!bookDB) return Promise.resolve(false);
  return new Promise(resolve => {
    try {
      const tx = bookDB.transaction('books','readwrite');
      const store = tx.objectStore('books');
      store.clear(); state.books.forEach(b => store.put(b));
      tx.oncomplete = () => resolve(true);
      tx.onerror = tx.onabort = () => resolve(false);
    } catch { resolve(false); }
  });
}
async function openApp() {
  bookDB = await openBooks();
  if (bookDB) {
    const books = await readBooks(bookDB);
    if (books && (books.length || state.books.length===0 || localStorage.getItem('web-practice-db-ready'))) state.books = books;
    else if (await writeBooks()) localStorage.setItem('web-practice-db-ready','1');
  }
  render();
}
async function digest(password,salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);
  return [...new Uint8Array(bits)].map(n=>n.toString(16).padStart(2,'0')).join('');
}

let feed = 'all', tag = '', tagOrder = 'recent', sort = 'title', admin = false;
let postEdit = '', bookEdit = '';
const view = document.querySelector('#view');
const message = document.querySelector('#message');
const nav = document.querySelector('nav');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (label, action, key='') => '<button type="button" data-action="'+action+'" data-key="'+safe(key)+'">'+safe(label)+'</button>';
const input = (label, name, value='', type='text', extra='') => '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+safe(value)+'" '+extra+' required></label>';
const save = (notice, booksChanged=false) => {
  localStorage.setItem(STORAGE, JSON.stringify(state));
  if (booksChanged) writeBooks().then(ok=>{if(ok)localStorage.setItem('web-practice-db-ready','1');});
  render();
  message.textContent = notice || '';
};
const active = () => state.current;
const subscriptions = () => own(state.subscriptions,active()) ? state.subscriptions[active()] : [];
const tags = value => [...new Set(value.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))];
const currency = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:2});
const date = new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short'});
const status = o => {
  if (!o.end) return 'Куплено';
  const remaining = o.end - Date.now();
  if (remaining <= 0) return 'Срок аренды истёк';
  return remaining <= 86400000 * 3 ? 'Напоминание: аренда скоро закончится' : 'Аренда действует';
};
function account() {
  if (active()) return '<section>Пользователь: <strong>'+safe(active())+'</strong> '+button('Выйти','logout')+'</section>';
  return '<section><h3>Вход в демонстрационный профиль</h3><form data-form="account">'+input('Имя','name','','text','maxlength="30" autocomplete="username"')+input('Пароль','password','','password','minlength="6" autocomplete="current-password"')+'<button name="mode" value="login">Войти</button><button name="mode" value="register">Регистрация</button></form><small>Демонстрационные профили хранятся на этом устройстве. Используйте отдельный учебный пароль, не пароль от реального сервиса.</small></section>';
}
function postCard(post) {
  const owns = active() === post.author;
  const canRead = !post.hidden || owns || post.access.includes(active());
  let controls = '';
  if (active() && !owns) controls += button(subscriptions().includes(post.author) ? 'Отписаться' : 'Подписаться','follow',post.author);
  if (owns) {
    controls += button('Редактировать','post-edit',post.id)+button('Удалить','post-delete',post.id);
    controls += post.requests.map(name=>button('Одобрить запрос: '+name,'approve',post.id+'|'+name)).join('');
  }
  if (!canRead && active()) controls += post.requests.includes(active()) ? '<small>Запрос ожидает решения автора.</small>' : button('Запросить доступ','request',post.id);
  return '<article><h3>'+safe(post.title)+'</h3><small>'+safe(post.author)+' · '+(post.hidden?'По запросу':'Публичный пост')+' · '+safe(post.tags.join(', '))+'</small>'
    +(canRead?'<p>'+safe(post.body)+'</p>':'<p>Текст доступен после одобрения автора.</p>')+'<div class="actions">'+controls+'</div>'
    +(canRead?post.comments.map(c=>'<p><strong>'+safe(c.author)+'</strong> '+safe(c.text)+'</p>').join(''):'')
    +(canRead && active()?'<form data-form="comment" data-key="'+post.id+'">'+input('Комментарий','comment')+'<button>Добавить</button></form>':'')+'</article>';
}
function blog() {
  const editing = state.posts.find(p=>p.id===postEdit && p.author===active());
  const allTags = [...new Set(state.posts.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,'ru'));
  if (tag && !allTags.includes(tag)) tag='';
  const listed = state.posts.filter(p=>(feed!=='following'||subscriptions().includes(p.author))&&(!tag||p.tags.includes(tag)));
  if (tagOrder==='tags') listed.sort((a,b)=>a.tags.join(', ').localeCompare(b.tags.join(', '),'ru'));
  return '<h2>Блог</h2>'+account()+(active()?'<section><h3>'+(editing?'Редактировать пост':'Новый пост')+'</h3><form data-form="post">'+input('Заголовок','title',editing?.title)+input('Теги через запятую','tags',editing?.tags.join(', '),'text').replace(' required','')+'<textarea name="body" aria-label="Текст поста" required>'+safe(editing?.body)+'</textarea><label><span><input type="checkbox" name="hidden" '+(editing?.hidden?'checked':'')+'> Только по запросу</span></label><button>Сохранить</button>'+(editing?button('Отмена','post-cancel'):'')+'</form></section>':'')
    +'<section class="actions"><label>Лента<select id="feed"><option value="all">Все записи</option><option value="following">Подписки</option></select></label><label>Тег<select id="tag"><option value="">Все теги</option>'+allTags.map(t=>'<option>'+safe(t)+'</option>').join('')+'</select></label><label>Сортировка<select id="tagOrder"><option value="recent">Последние</option><option value="tags">По тегам</option></select></label></section>'
    +(listed.map(postCard).join('')||'<p>В этой ленте пока нет записей.</p>');
}
function shop() {
  const editing = state.books.find(b=>b.id===bookEdit);
  const books = [...state.books].sort((a,b)=>sort==='year'?a.year-b.year:String(a[sort]).localeCompare(String(b[sort]),'ru'));
  const orders = admin ? state.orders : state.orders.filter(o=>o.user===active());
  return '<h2>Книжный магазин</h2>'+account()+'<section class="actions">'+button(admin?'В режим читателя':'В режим администратора','admin')+'<small>Оформление демонстрационное. Оплата отсутствует.</small></section>'
    +(admin?'<section><h3>'+(editing?'Изменить книгу':'Добавить книгу')+'</h3><form data-form="book">'+input('Название','title',editing?.title)+input('Автор','author',editing?.author)+input('Категория','category',editing?.category)+input('Год написания','year',editing?.year,'number','min="1" max="'+new Date().getFullYear()+'" step="1"')+input('Цена','price',editing?.price,'number','min="0" step="0.01"')+'<label><span><input name="available" type="checkbox" '+(editing?.available!==false?'checked':'')+'> Доступна</span></label><button>Сохранить</button>'+(editing?button('Отмена','book-cancel'):'')+'</form></section>':'')
    +'<label>Сортировка<select id="sort"><option value="title">Название</option><option value="category">Категория</option><option value="author">Автор</option><option value="year">Год написания</option></select></label>'
    +books.map(b=>'<article><h3>'+safe(b.title)+'</h3><p>'+safe(b.author)+' · '+safe(b.category)+' · '+safe(b.year)+'</p><p>'+currency.format(b.price)+' · '+(b.available?'Доступна':'Недоступна')+'</p>'
      +(admin?button('Изменить','book-edit',b.id)+button('Удалить','book-delete',b.id):active()&&b.available?'<form data-form="order" data-key="'+b.id+'"><label>Оформление<select name="term"><option value="buy">Покупка</option><option value="14">На две недели</option><option value="1m">На месяц</option><option value="3m">На три месяца</option></select></label><button>Оформить</button></form>':'')+'</article>').join('')
    +'<section><h3>Покупки и аренда</h3>'+(orders.map(o=>'<p>'+safe(o.title)+' · '+safe(o.user)+' · <span data-order-end="'+(o.end||'')+'">'+status(o)+'</span>'+(o.end?' · до '+date.format(o.end):'')+'</p>').join('')||'<p>Записей пока нет.</p>')+'</section>';
}
function mapURL(t) { return Number.isFinite(t.latitude)&&Number.isFinite(t.longitude) ? 'https://www.openstreetmap.org/?mlat='+t.latitude+'&mlon='+t.longitude+'#map=12/'+t.latitude+'/'+t.longitude : 'https://www.openstreetmap.org/search?query='+encodeURIComponent(t.location); }
function trips() {
  return '<h2>Дневник путешествий</h2>'+account()+(active()?'<section><h3>Добавить путешествие</h3><form data-form="trip">'+input('Название','title')+input('Местоположение','location')+input('Широта','latitude','','number','min="-90" max="90" step="any"').replace(' required','')+input('Долгота','longitude','','number','min="-180" max="180" step="any"').replace(' required','')+button('Моя геопозиция','geo')+input('Стоимость в рублях','cost','','number','min="0"')+'<textarea name="places" aria-label="Места для посещения" placeholder="Места для посещения" required></textarea><button>Опубликовать</button></form></section>':'')
    +'<h3>Путешествия участников</h3>'+state.trips.map(t=>'<article><h3>'+safe(t.title)+'</h3><small>'+safe(t.author)+'</small><p>Местоположение: <a target="_blank" rel="noopener noreferrer" href="'+safe(mapURL(t))+'">'+safe(t.location)+'</a></p><p>Стоимость: '+currency.format(t.cost)+'</p><p>Места для посещения: '+safe(t.places)+'</p></article>').join('');
}
function render() {
  if(nav) nav.innerHTML = Object.entries(pages).map(([key,title])=>'<button type="button" data-action="page" data-key="'+key+'"'+(key===page?' aria-current="page"':'')+'>'+title+'</button>').join('');
  view.innerHTML = ({blog,shop,trips})[page]();
  for (const [key,value] of Object.entries({feed,tag,tagOrder,sort})) {
    const field = document.getElementById(key);
    if (field) field.value = value;
  }
}
document.addEventListener('change', e=>{
  if (e.target.id==='feed') feed=e.target.value;
  else if (e.target.id==='tag') tag=e.target.value;
  else if (e.target.id==='tagOrder') tagOrder=e.target.value;
  else if (e.target.id==='sort') sort=e.target.value;
  else return;
  render();
});
window.addEventListener('hashchange',()=>{
  if(dedicated) return;
  postEdit='';bookEdit='';admin=false;
  page = pages[location.hash.slice(1)] ? location.hash.slice(1) : 'blog';
  render();
});
document.addEventListener('click', e=>{
  const control = e.target.closest('button[data-action]');
  if (!control) return;
  const {action,key}=control.dataset;
  if (action==='page') { location.hash=key; return; }
  if (action==='logout') {state.current='';postEdit='';bookEdit='';admin=false;feed='all';tag='';return save('Вы вышли из профиля.');}
  if (action==='admin') {admin=!admin;bookEdit='';return render();}
  if (action==='book-cancel') {bookEdit='';return render();}
  if (action==='geo') {
    const form=document.querySelector('[data-form=trip]');
    if(!navigator.geolocation){message.textContent='Геопозиция недоступна, введите координаты вручную.';return;}
    navigator.geolocation.getCurrentPosition(pos=>{if(form.isConnected){form.elements.latitude.value=pos.coords.latitude;form.elements.longitude.value=pos.coords.longitude;message.textContent='Координаты добавлены.';}},()=>{message.textContent='Не удалось определить геопозицию. Введите координаты вручную.';},{timeout:10000});
    return;
  }
  if (admin && action==='book-edit') {bookEdit=key;render();return document.querySelector('[data-form="book"]').scrollIntoView();}
  if (admin && action==='book-delete') {state.books=state.books.filter(b=>b.id!==key);bookEdit='';return save('Книга удалена из каталога.',true);}
  if (!active()) return;
  if (action==='follow') {state.subscriptions[active()]=subscriptions().includes(key)?subscriptions().filter(a=>a!==key):[...subscriptions(),key];return save();}
  if (action==='post-cancel') {postEdit='';return render();}
  const [postKey,requester]=key.split('|');
  const p=state.posts.find(post=>post.id===postKey);
  if (!p) return;
  if (action==='request' && p.hidden && p.author!==active() && !p.access.includes(active()) && !p.requests.includes(active())) {p.requests.push(active());return save('Запрос отправлен.');}
  if (p.author!==active()) return;
  if (action==='approve' && p.requests.includes(requester)) {p.access.push(requester);p.requests=p.requests.filter(name=>name!==requester);return save('Доступ открыт.');}
  if (action==='post-edit') {postEdit=key;render();return document.querySelector('[data-form="post"]').scrollIntoView();}
  if (action==='post-delete') {postEdit='';state.posts=state.posts.filter(post=>post.id!==key);return save('Пост удалён.');}
});
document.addEventListener('submit',async e=>{
  const form=e.target;
  const {form:kind,key}=form.dataset;
  if (!kind) return;
  e.preventDefault();
  const data=new FormData(form);
  const get=name=>String(data.get(name)??'').trim();
  if (kind==='account') {
    const name=get('name');
    const password=String(data.get('password')??'');
    if (!name || blockedName(name) || password.length<6) {message.textContent='Укажите допустимое имя и пароль от 6 символов.';return;}
    if(!globalThis.crypto?.subtle){message.textContent='Для входа откройте приложение через HTTPS или localhost.';return;}
    const exists=state.members.includes(name);
    const mode=e.submitter?.value || 'login';
    if (mode==='register' && exists) {message.textContent='Такое имя уже занято.';return;}
    if (mode!=='register' && !exists) {message.textContent='Сначала зарегистрируйте профиль.';return;}
    try {
      if(mode==='register') {
        const salt=[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
        const hash=await digest(password,salt);
        if(state.members.includes(name)) {message.textContent='Такое имя уже занято.';return;}
        state.members.push(name);state.credentials[name]={salt,hash};
      } else {
        const cred=own(state.credentials,name)?state.credentials[name]:null;
        if(!cred || await digest(password,cred.salt)!==cred.hash){message.textContent='Неверный пароль или профиль старой версии. Для старого профиля зарегистрируйте новое имя.';return;}
      }
    } catch {message.textContent='Не удалось войти. Повторите попытку.';return;}
    state.current=name;
    return save('Профиль открыт.');
  }
  if (kind==='book' && admin) {
    const b={id:bookEdit||id(),title:get('title'),author:get('author'),category:get('category'),year:Number(get('year')),price:Number(get('price')),available:data.has('available')};
    if (!b.title||!b.author||!b.category||!Number.isInteger(b.year)||b.year<1||b.year>new Date().getFullYear()||!Number.isFinite(b.price)||b.price<0) {message.textContent='Проверьте данные книги.';return;}
    state.books=[...state.books.filter(item=>item.id!==b.id),b];
    bookEdit='';
    return save('Каталог обновлён.',true);
  }
  if (!active()) return;
  if (kind==='post') {
    const old=state.posts.find(p=>p.id===postEdit && p.author===active());
    if (!get('title')||!get('body')) return;
    const post={...(old||{id:id(),author:active(),access:[],requests:[],comments:[]}),title:get('title'),body:get('body'),tags:tags(get('tags')),hidden:data.has('hidden')};
    state.posts=[post,...state.posts.filter(p=>p.id!==post.id)];
    postEdit='';tag='';feed='all';
    return save('Пост сохранён.');
  }
  if (kind==='comment') {
    const p=state.posts.find(p=>p.id===key);
    if (p && get('comment') && (!p.hidden||p.author===active()||p.access.includes(active()))) {
      p.comments.push({author:active(),text:get('comment')});
      return save('Комментарий добавлен.');
    }
  }
  if (kind==='order') {
    const book=state.books.find(b=>b.id===key && b.available);
    if (!book) return;
    const term=get('term'), until=new Date();
    if (!['buy','14','1m','3m'].includes(term)) return;
    if (term==='14') until.setDate(until.getDate()+14);
    else if (term==='1m'||term==='3m') {
      const day=until.getDate();
      until.setDate(1);
      until.setMonth(until.getMonth()+Number(term[0]));
      const last=new Date(until.getFullYear(),until.getMonth()+1,0).getDate();
      until.setDate(Math.min(day,last));
    }
    state.orders.unshift({title:book.title,user:active(),end:term==='buy'?null:until.getTime()});
    return save(term==='buy'?'Демо-покупка оформлена.':'Аренда оформлена.');
  }
  if (kind==='trip' && get('title') && get('location') && get('places')) {
    const lat=get('latitude'),lon=get('longitude'),cost=Number(get('cost'));
    if(!Number.isFinite(cost)||cost<0||!!lat!==!!lon||(lat&&(!Number.isFinite(Number(lat))||Math.abs(Number(lat))>90||!Number.isFinite(Number(lon))||Math.abs(Number(lon))>180))){message.textContent='Проверьте стоимость и обе координаты.';return;}
    state.trips.unshift({id:id(),author:active(),title:get('title'),location:get('location'),cost,places:get('places'),...(lat?{latitude:Number(lat),longitude:Number(lon)}:{})});
    return save('Путешествие опубликовано.');
  }
});
render();
openApp();
setInterval(()=>{if(page==='shop') document.querySelectorAll('[data-order-end]').forEach(el=>{el.textContent=status({end:Number(el.dataset.orderEnd)||null});});},60000);

/* Russian validation for dynamically rendered forms, on every entry page. */
function russianValidation(e) {
  const f=e.target;
  if (!f.validity || !f.setCustomValidity) return;
  f.setCustomValidity('');
  const v=f.validity;
  const msg=v.valueMissing?'Заполните это поле.':v.tooShort?'Введите не менее '+f.minLength+' символов.':v.tooLong?'Введите не более '+f.maxLength+' символов.':v.rangeUnderflow?'Минимальное значение: '+f.min+'.':v.rangeOverflow?'Максимальное значение: '+f.max+'.':!v.valid?'Введите корректное значение.':'';
  f.setCustomValidity(msg);
}
document.addEventListener('invalid',russianValidation,true);
document.addEventListener('input',russianValidation,true);
document.addEventListener('change',russianValidation,true);
