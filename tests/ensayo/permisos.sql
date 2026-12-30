-- Qué puede hacer el público y una cuenta con sesión en cada tabla que ya existía (:cols).
select r.s || '.' || r.t, rol, string_agg(p, ',' order by p) from json_to_recordset(:'cols') as r(s text, t text, c json)
cross join unnest(array['anon', 'authenticated']) rol cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
where r.s = 'public' and has_table_privilege(rol, format('%I.%I', r.s, r.t), p) group by 1, 2 order by 1, 2;
