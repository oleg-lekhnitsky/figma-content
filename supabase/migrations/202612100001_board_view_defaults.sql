alter table public.public_collections
  alter column view_settings set default '{"showText":false,"radius":"large","gap":"default","columns":"auto"}'::jsonb;
