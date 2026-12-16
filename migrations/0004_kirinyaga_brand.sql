insert into institutions (id, name, code)
values ('inst-kyu', 'Kirinyaga University', 'KYU')
on conflict (id) do update
set name = excluded.name,
    code = excluded.code;

update institutions
set name = 'Kirinyaga University',
    code = 'KYU'
where id = 'inst-ashmere';
