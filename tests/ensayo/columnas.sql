-- Columnas de todas las tablas de una base, para comparar después solo lo que ya existía.
select coalesce(json_agg(x), '[]') from (select table_schema s, table_name t, json_agg(quote_ident(column_name) order by ordinal_position) c
  from information_schema.columns join information_schema.tables using (table_schema, table_name)
  where table_type = 'BASE TABLE' and table_schema in ('public', 'private', 'auth', 'storage') and table_name <> 'buckets' group by 1, 2 order by 1, 2) x;
