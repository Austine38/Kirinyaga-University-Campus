create table if not exists campus_data_edit_locks (
  lock_id text primary key check (lock_id = 'global'),
  owner_user_id text not null,
  owner_role text not null check (owner_role in ('registry', 'administrator')),
  lease_token text not null,
  expires_at timestamptz not null
);
