-- Sfida puzzle a tempo: tutto ciò che serve sul server.
-- Da incollare una volta in Supabase > SQL Editor > New query > Run.
-- Si può rilanciare: ricrea le funzioni senza toccare i dati già salvati.
--
-- Perché sul server: il tempo lo misura il database (inizio e fine con il suo orologio),
-- i pezzi li mescola il database, e alla fine il database rifà tutte le mosse
-- per controllare che il puzzle sia davvero finito. Dal browser non si può barare sul tempo.

-- 1) I giri della sfida: Marco ne aggiunge uno dalla tabella "giri" (Table Editor) per ogni giveaway.
create table if not exists public.giri (
  id        bigint generated always as identity primary key,
  titolo    text not null,                                   -- es. "Giveaway di Natale"
  premio    text not null,                                   -- es. "Opera VIII, 40×40 cm"
  opera     int  not null default 5 check (opera between 1 and 13),  -- la tela del puzzle: img/operaN-grande
  pezzi     int  not null default 4 check (pezzi between 3 and 6),   -- 4 = 4×4
  inizio    timestamptz not null,
  fine      timestamptz not null,
  check (fine > inizio)
);

-- 2) Ogni partita giocata. Il contatto resta qui: non esce mai verso il sito.
create table if not exists public.tentativi (
  id        uuid primary key default gen_random_uuid(),
  giro      bigint not null references public.giri(id) on delete cascade,
  nome      text not null,
  contatto  text not null,
  partenza  int[] not null,          -- come il server ha mescolato: cella -> pezzo
  inizio    timestamptz not null default clock_timestamp(),
  fine      timestamptz,
  ms        int,
  mosse     int
);
create index if not exists tentativi_classifica on public.tentativi (giro, ms) where ms is not null;
create index if not exists tentativi_contatto on public.tentativi (giro, lower(contatto), inizio desc);

-- Nessuno legge o scrive le tabelle direttamente dal sito: solo le funzioni qui sotto.
alter table public.giri enable row level security;
alter table public.tentativi enable row level security;
revoke all on public.giri, public.tentativi from anon, authenticated;

-- Il giro da mostrare: quello aperto, altrimenti il prossimo, altrimenti l'ultimo chiuso.
create or replace function public.sfida_giro()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', g.id, 'titolo', g.titolo, 'premio', g.premio, 'opera', g.opera, 'pezzi', g.pezzi,
    'inizio', g.inizio, 'fine', g.fine, 'adesso', now(),
    'stato', case when now() < g.inizio then 'presto' when now() < g.fine then 'aperto' else 'chiuso' end)
  from public.giri g
  order by (now() between g.inizio and g.fine) desc,
           (g.inizio > now()) desc,
           case when g.inizio > now() then g.inizio end asc,
           g.fine desc
  limit 1;
$$;

-- Si parte: il server mescola e fa partire il cronometro.
create or replace function public.sfida_inizia(p_giro bigint, p_nome text, p_contatto text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  g public.giri; n int; p int[]; i int; j int; t int; fissi int; nuovo uuid;
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_contatto text := lower(btrim(coalesce(p_contatto, '')));
begin
  select * into g from public.giri where id = p_giro;
  if not found or now() < g.inizio or now() >= g.fine then raise exception 'giro_chiuso'; end if;
  if char_length(v_nome) not between 2 and 24 then raise exception 'nome'; end if;
  if v_contatto !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' and v_contatto !~ '^@[a-z0-9._]{1,30}$' then raise exception 'contatto'; end if;
  -- un nome in classifica appartiene a un solo contatto
  if exists (select 1 from public.tentativi where giro = g.id and lower(tentativi.nome) = lower(v_nome) and tentativi.contatto <> v_contatto) then
    raise exception 'nome_preso'; end if;
  -- freno contro chi martella: al massimo 40 partenze all'ora per contatto
  if (select count(*) from public.tentativi where giro = g.id and tentativi.contatto = v_contatto and inizio > now() - interval '1 hour') >= 40 then
    raise exception 'piano'; end if;

  n := g.pezzi * g.pezzi;
  loop
    p := array(select generate_series(0, n - 1));
    for i in reverse n .. 2 loop
      j := 1 + floor(random() * i)::int; t := p[i]; p[i] := p[j]; p[j] := t;
    end loop;
    select count(*) into fissi from generate_series(1, n) k where p[k] = k - 1;
    exit when fissi <= n / 8;
  end loop;

  insert into public.tentativi (giro, nome, contatto, partenza) values (g.id, v_nome, v_contatto, p) returning id into nuovo;
  return json_build_object('id', nuovo, 'partenza', p, 'pezzi', g.pezzi);
end $$;

-- Fine: il browser manda la lista degli scambi [a1,b1,a2,b2,...] (celle da 0),
-- il server li rifà sul mescolamento suo e controlla. Il tempo è il suo.
create or replace function public.sfida_finisci(p_id uuid, p_scambi int[])
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  t public.tentativi; g public.giri; adesso timestamptz := clock_timestamp();
  b int[]; n int; k int; a int; c int; x int; m int; durata int; pos int; meglio int;
begin
  select * into t from public.tentativi where id = p_id for update;
  if not found then raise exception 'tentativo'; end if;
  if t.fine is not null then raise exception 'gia_finito'; end if;
  select * into g from public.giri where id = t.giro;
  if adesso > t.inizio + interval '30 minutes' then raise exception 'scaduto'; end if;
  if t.inizio >= g.fine then raise exception 'giro_chiuso'; end if;   -- chi è partito prima della chiusura può finire

  b := t.partenza; n := array_length(b, 1);
  m := coalesce(array_length(p_scambi, 1), 0);
  if m % 2 = 1 or m / 2 > 2000 then raise exception 'mosse'; end if;
  k := 1;
  while k < m loop
    a := p_scambi[k]; c := p_scambi[k + 1];
    if a is null or c is null or a < 0 or c < 0 or a >= n or c >= n or a = c then raise exception 'mosse'; end if;
    x := b[a + 1]; b[a + 1] := b[c + 1]; b[c + 1] := x;
    k := k + 2;
  end loop;
  for k in 1 .. n loop
    if b[k] <> k - 1 then raise exception 'non_finito'; end if;
  end loop;

  durata := floor(extract(epoch from (adesso - t.inizio)) * 1000)::int;
  m := m / 2;
  -- un umano non sposta un pezzo in meno di un quarto di secondo
  if durata < 1500 + m * 250 then raise exception 'troppo_veloce'; end if;

  update public.tentativi set fine = adesso, ms = durata, mosse = m where id = t.id;

  select min(ms) into meglio from public.tentativi where giro = t.giro and contatto = t.contatto and ms is not null;
  select count(*) + 1 into pos from (
    select contatto, min(ms) best from public.tentativi where giro = t.giro and ms is not null group by contatto
  ) s where s.best < meglio;
  return json_build_object('ms', durata, 'mosse', m, 'migliore', meglio, 'posizione', pos);
end $$;

-- La classifica pubblica: il miglior tempo di ogni partecipante, senza contatti.
create or replace function public.sfida_classifica(p_giro bigint, p_quanti int default 20)
returns table (posizione bigint, nome text, ms int, mosse int)
language sql stable security definer set search_path = public as $$
  with migliori as (
    select distinct on (contatto) contatto, tentativi.nome, tentativi.ms, tentativi.mosse, tentativi.fine
    from public.tentativi
    where giro = p_giro and tentativi.ms is not null
    order by contatto, tentativi.ms, tentativi.fine
  )
  select row_number() over (order by ms, fine), nome, ms, mosse
  from migliori order by ms, fine limit least(greatest(p_quanti, 1), 100);
$$;

revoke all on function public.sfida_giro(), public.sfida_inizia(bigint, text, text),
  public.sfida_finisci(uuid, int[]), public.sfida_classifica(bigint, int) from public;
grant execute on function public.sfida_giro(), public.sfida_inizia(bigint, text, text),
  public.sfida_finisci(uuid, int[]), public.sfida_classifica(bigint, int) to anon, authenticated;

-- Per Marco, a giro chiuso: il vincitore con il contatto (da lanciare nel SQL Editor).
--   select nome, contatto, ms / 1000.0 as secondi, mosse, fine
--   from tentativi where giro = (select max(id) from giri) and ms is not null
--   order by ms, fine limit 5;
