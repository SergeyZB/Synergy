from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs
import clips

ROOT = Path(__file__).parent
TOPICS = dict(code="Программирование", data="Данные", art="Дизайн")
LEVELS = dict(basic="Начинаю с нуля", advanced="Есть опыт")


def choose(topic, level):
    if topic not in TOPICS or level not in LEVELS:
        raise ValueError
    env = clips.Environment()
    env.load(str(ROOT / "rules.clp"))
    env.reset()
    env.assert_string(f"(interest {topic})")
    env.assert_string(f"(experience {level})")
    env.run()
    return next(tuple(f) for f in env.facts() if f.template.name == "result")


def options(items, selected):
    return "".join(f'<option value="{key}" {"selected" if key == selected else ""}>{label}</option>'
                   for key, label in items.items())


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] != "/":
            return self.send_error(404)
        args = parse_qs(self.path.partition("?")[2], keep_blank_values=True)
        topic = args.get("topic", [""])[0]
        level = args.get("level", [""])[0]
        result = ""
        status = 200
        if args:
            try:
                name, reason = choose(topic, level)
                result = f"<article>Рекомендуем<h2>{name}</h2>{TOPICS[topic]} · {LEVELS[level]}<p>{reason}</p></article>"
            except ValueError:
                status = 400
                result = "<p>Выберите направление и уровень из списка.</p>"
        body = f"""<!doctype html><html lang="ru"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Подбор программы</title><style>
        body{{background:#edf3f7;color:#152d45;font:17px/1.5 system-ui;margin:6vh auto;padding:16px;max-width:530px}}
        main{{background:white;padding:7%;border-radius:24px}}
        select,button{{font:inherit;width:100%;padding:12px;border:1px solid #bbcbd5;border-radius:10px;margin:6px 0 20px}}
        button{{background:#155bc0;color:white;cursor:pointer}}
        article{{background:#ddf6ee;padding:20px;border-radius:14px}}h2{{margin:6px 0}}
        </style><main>Демонстрационный каталог образовательных программ<h1>Подбор программы</h1>
        <form><label>Что вам интересно?<select name="topic">{options(TOPICS, topic)}</select></label>
        <label>Ваш уровень<select name="level">{options(LEVELS, level)}</select></label>
        <button>Подобрать программу</button></form>{result}</main></html>""".encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()

