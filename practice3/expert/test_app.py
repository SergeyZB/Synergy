from threading import Thread
from urllib.request import urlopen
from urllib.error import HTTPError
from app import Handler, ThreadingHTTPServer

with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    assert "Подбор программы" in urlopen(url).read().decode()
    for topic, names in [
        ("code", ("Основы Python", "Веб-разработка")),
        ("data", ("Аналитика в таблицах", "Анализ данных")),
        ("art", ("Основы дизайна", "Проектирование интерфейсов")),
    ]:
        for level, name in zip(("basic", "advanced"), names):
            page = urlopen(f"{url}?topic={topic}&level={level}").read().decode()
            assert f"<h2>{name}</h2>" in page and "<p>Вы " in page
    for query in ("topic=data", "topic=bad&level=basic", "topic=art&level=bad"):
        try:
            urlopen(url + "?" + query)
            raise AssertionError(query)
        except HTTPError as error:
            assert error.code == 400
    server.shutdown()
    print("10 HTTP checks passed")
