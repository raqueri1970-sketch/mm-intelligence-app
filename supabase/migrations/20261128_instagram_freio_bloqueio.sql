-- Freio do Instagram: quando a Meta bloqueia a conta por excesso de posts, a função mm-instagram grava aqui
-- até quando nada (manual ou automático) deve ser publicado. Aplicado em produção em 28/11/2026,
-- já com o bloqueio de 28/11 (30 posts em 1 hora): pausa de 48 h.
alter table public.mm_ig_config add column if not exists blocked_until timestamptz;
