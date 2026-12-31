-- Una línea por tabla: cantidad de filas y resumen de su contenido, mirando solo las columnas que existían al empezar (:cols).
select format('select %L, count(*), md5(coalesce(string_agg(x::text, ''|'' order by x::text), '''')) from (select %s from %I.%I) x;', s || '.' || t, (select string_agg(value, ', ') from json_array_elements_text(c)), s, t)
from json_to_recordset(:'cols') as r(s text, t text, c json) order by s, t \gexec
