alter table conversations add column if not exists bot_paused boolean not null default false;
