(deffacts catalog
  (course code basic "Основы Python" "Вы научитесь писать простые программы с нуля.")
  (course code advanced "Веб-разработка" "Вы примените знания Python для создания API.")
  (course data basic "Аналитика в таблицах" "Вы освоите формулы и построение диаграмм.")
  (course data advanced "Анализ данных" "Вы сможете перейти от таблиц к SQL и pandas.")
  (course art basic "Основы дизайна" "Вы освоите композицию и цвет.")
  (course art advanced "Проектирование интерфейсов" "Вы примените навыки дизайна в интерактивных прототипах."))

(defrule shortlist
  (interest ?topic)
  (course ?topic ?level ?name ?reason)
  =>
  (assert (candidate ?level ?name ?reason)))

(defrule recommend
  (experience ?level)
  (candidate ?level ?name ?reason)
  =>
  (assert (result ?name ?reason)))
