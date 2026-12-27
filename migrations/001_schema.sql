create table if not exists app_kv (
  key text primary key,
  value text not null
);

create table if not exists media (
  id text primary key,
  mime_type text not null,
  bytes_base64 text not null,
  created_at timestamptz not null default now()
);

create table if not exists conversations (
  id text primary key,
  phone text not null,
  customer_name text,
  channel text not null,
  step text not null,
  brief jsonb not null,
  open boolean not null default true,
  order_id text,
  unclear_deadline_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_phone_open_idx on conversations (phone, open);

create table if not exists messages (
  id text primary key,
  conversation_id text not null references conversations (id),
  direction text not null,
  body text not null,
  media_id text references media (id),
  whatsapp_message_id text,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_idx on messages (conversation_id, created_at);

create table if not exists processed_messages (
  whatsapp_message_id text primary key,
  processed_at timestamptz not null default now()
);

create table if not exists order_counter (
  id integer primary key,
  next_value integer not null
);

insert into order_counter (id, next_value)
values (1, 1100)
on conflict (id) do nothing;

create table if not exists orders (
  id text primary key,
  code text not null unique,
  conversation_id text references conversations (id),
  customer_name text not null,
  customer_phone text not null,
  lane text not null,
  description text not null,
  dimensions text not null,
  quantity text not null,
  material text not null,
  specs_raw text not null,
  urgency text not null,
  requested_date date not null,
  deadline_raw text not null,
  photo_status text not null,
  photo_media_id text references media (id),
  status text not null,
  priority_override text,
  date_override date,
  workshop_notes text not null default '',
  source text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists google_sync (
  order_id text primary key references orders (id),
  mode text not null,
  status text not null,
  folder_id text,
  folder_url text,
  photo_file_id text,
  photo_url text,
  doc_id text,
  doc_url text,
  event_id text,
  event_url text,
  brief_preview text not null default '',
  last_error text,
  synced_at timestamptz
);
