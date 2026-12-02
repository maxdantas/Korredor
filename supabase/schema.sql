-- MercadoFácil — esquema para sincronização opcional (Supabase)
-- Execute no SQL Editor do seu projeto Supabase.

create table if not exists public.mf_items (
  list_code  text   not null check (char_length(list_code) >= 8),
  id         text   not null,
  data       jsonb  not null,
  updated_at bigint not null,          -- epoch ms vindo do cliente (LWW)
  primary key (list_code, id)
);

-- Last-Write-Wins no servidor: ignora gravações mais antigas que a versão atual
create or replace function public.mf_items_lww()
returns trigger language plpgsql as $$
begin
  if new.updated_at < old.updated_at then
    return null;            -- descarta o UPDATE silenciosamente
  end if;
  return new;
end $$;

drop trigger if exists mf_items_lww on public.mf_items;
create trigger mf_items_lww before update on public.mf_items
  for each row execute function public.mf_items_lww();

-- RLS: a chave anônima só acessa linhas cujo list_code == header "x-list-code" da requisição.
-- O código da lista funciona como segredo compartilhado (gere códigos longos e aleatórios).
alter table public.mf_items enable row level security;

create or replace function public.mf_request_code()
returns text language sql stable as $$
  select coalesce(current_setting('request.headers', true)::json ->> 'x-list-code', '')
$$;

drop policy if exists mf_select on public.mf_items;
drop policy if exists mf_insert on public.mf_items;
drop policy if exists mf_update on public.mf_items;

create policy mf_select on public.mf_items for select to anon, authenticated
  using (list_code = public.mf_request_code());
create policy mf_insert on public.mf_items for insert to anon, authenticated
  with check (list_code = public.mf_request_code());
create policy mf_update on public.mf_items for update to anon, authenticated
  using (list_code = public.mf_request_code())
  with check (list_code = public.mf_request_code());
-- Sem política de DELETE: exclusões são tombstones (data.deleted = true), propagadas via LWW.

create index if not exists mf_items_code_idx on public.mf_items (list_code);
