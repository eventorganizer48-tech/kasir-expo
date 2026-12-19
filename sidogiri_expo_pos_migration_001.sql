-- Sidogiri Expo POS — Supabase PostgreSQL migration
-- Version: 001
-- Apply in Supabase SQL Editor on a fresh project.
-- IMPORTANT: After creating the first Auth user, promote that user to admin
-- using the bootstrap SQL at the end of this file.

begin;

create extension if not exists pgcrypto;

-- 1. ENUMS
do $$ begin
  create type public.app_role as enum ('admin', 'cashier');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transaction_status as enum ('pending_payment', 'completed', 'cancelled', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('cash', 'qris', 'bank_transfer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_movement_type as enum ('in', 'out', 'adjustment', 'return');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.cash_movement_type as enum ('sale', 'expense', 'deposit', 'withdrawal', 'refund', 'adjustment');
exception when duplicate_object then null; end $$;

-- 2. TABLES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null,
  username text unique,
  role public.app_role not null default 'cashier',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  sku text not null unique,
  name text not null,
  description text,
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(14,2) not null check (selling_price >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  idempotency_key uuid not null unique,
  cashier_id uuid not null references public.profiles(id) on delete restrict,
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  status public.transaction_status not null default 'pending_payment',
  notes text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_at timestamptz
);

create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  sku text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  subtotal numeric(14,2) not null check (subtotal >= 0)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  payment_method public.payment_method not null,
  amount numeric(14,2) not null check (amount > 0),
  cash_received numeric(14,2) check (cash_received is null or cash_received >= 0),
  change_amount numeric(14,2) not null default 0 check (change_amount >= 0),
  payment_status public.payment_status not null default 'pending',
  reference_number text,
  verified_by uuid references public.profiles(id) on delete restrict,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  transaction_id uuid references public.transactions(id) on delete restrict,
  user_id uuid references public.profiles(id) on delete restrict,
  movement_type public.stock_movement_type not null,
  quantity integer not null check (quantity > 0),
  stock_before integer not null,
  stock_after integer not null,
  notes text,
  created_at timestamptz not null default now()
);

-- Central cash ledger: one shared cash/accounting record, not per-cashier tills.
create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id) on delete restrict,
  payment_id uuid references public.payments(id) on delete restrict,
  user_id uuid references public.profiles(id) on delete restrict,
  movement_type public.cash_movement_type not null,
  payment_method public.payment_method,
  amount numeric(14,2) not null check (amount > 0),
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.expense_records (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  user_id uuid not null references public.profiles(id) on delete restrict,
  expense_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id smallint primary key default 1 check (id = 1),
  store_name text not null default 'SIDOGIRI EXPO',
  address text,
  phone text,
  receipt_footer text default 'Terima kasih telah mendukung Sidogiri Expo.',
  logo_url text,
  currency text not null default 'IDR',
  updated_at timestamptz not null default now()
);

insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- 3. INDEXES
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_active on public.products(is_active);
create index if not exists idx_transactions_cashier_date on public.transactions(cashier_id, created_at desc);
create index if not exists idx_transactions_status_date on public.transactions(status, created_at desc);
create index if not exists idx_items_transaction on public.transaction_items(transaction_id);
create index if not exists idx_payments_transaction on public.payments(transaction_id);
create index if not exists idx_stock_product_date on public.stock_movements(product_id, created_at desc);
create index if not exists idx_cash_movements_date on public.cash_movements(created_at desc);
create index if not exists idx_expenses_date on public.expense_records(expense_date desc);
create index if not exists idx_audit_logs_date on public.audit_logs(created_at desc);

-- 4. HELPERS AND AUTH PROFILE PROVISIONING
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, username, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1), 'Kasir'),
    nullif(new.raw_user_meta_data->>'username',''),
    'cashier'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists categories_updated_at on public.categories;
create trigger categories_updated_at before update on public.categories
for each row execute function public.set_updated_at();

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
for each row execute function public.set_updated_at();

-- 5. AUDIT TRIGGER FOR IMPORTANT MASTER-DATA CHANGES
create or replace function public.write_audit_log()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_id uuid;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_id := (v_new->>'id')::uuid;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_id := (v_new->>'id')::uuid;
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_id := (v_old->>'id')::uuid;
  end if;

  insert into public.audit_logs(user_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_old, v_new);

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists audit_products on public.products;
create trigger audit_products after insert or update or delete on public.products
for each row execute function public.write_audit_log();

drop trigger if exists audit_categories on public.categories;
create trigger audit_categories after insert or update or delete on public.categories
for each row execute function public.write_audit_log();

-- 6. CENTRALIZED CHECKOUT RPC
-- items JSON format:
-- [{"product_id":"UUID","quantity":2,"discount":0}, ...]
-- Cash is completed immediately. QRIS/transfer remains pending until admin verifies.
create or replace function public.create_sale(
  p_items jsonb,
  p_payment_method public.payment_method,
  p_cash_received numeric default null,
  p_discount numeric default 0,
  p_notes text default null,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_transaction_id uuid;
  v_invoice text;
  v_subtotal numeric(14,2) := 0;
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_line_discount numeric(14,2);
  v_line_total numeric(14,2);
  v_existing public.transactions%rowtype;
  v_payment_id uuid;
  v_before integer;
begin
  if v_user is null or not public.is_active_user() then
    raise exception 'Akun tidak aktif atau belum login';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang transaksi kosong';
  end if;

  if p_discount is null or p_discount < 0 then
    raise exception 'Diskon tidak valid';
  end if;

  select * into v_existing
  from public.transactions
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.cashier_id <> v_user then
      raise exception 'Idempotency key sudah digunakan';
    end if;
    return jsonb_build_object(
      'transaction_id', v_existing.id,
      'invoice_number', v_existing.invoice_number,
      'status', v_existing.status,
      'total_amount', v_existing.total_amount,
      'duplicate_request', true
    );
  end if;

  -- Validate and lock products in deterministic order to avoid overselling.
  for v_item in
    select value from jsonb_array_elements(p_items)
    order by (value->>'product_id')
  loop
    if coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]*$' then
      raise exception 'Kuantitas produk tidak valid';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid and is_active = true
    for update;
    if not found then raise exception 'Produk tidak ditemukan atau tidak aktif'; end if;
    if v_product.stock < v_qty then
      raise exception 'Stok tidak cukup untuk produk: %', v_product.name;
    end if;
    v_line_discount := coalesce((v_item->>'discount')::numeric, 0);
    if v_line_discount < 0 or v_line_discount > v_product.selling_price * v_qty then
      raise exception 'Diskon item tidak valid';
    end if;
    v_subtotal := v_subtotal + (v_product.selling_price * v_qty) - v_line_discount;
  end loop;

  v_total := v_subtotal - p_discount;
  if v_total < 0 then raise exception 'Diskon melebihi subtotal'; end if;

  if p_payment_method = 'cash' then
    if p_cash_received is null or p_cash_received < v_total then
      raise exception 'Uang tunai yang diterima kurang';
    end if;
    v_paid := v_total;
  else
    v_paid := v_total;
  end if;

  v_invoice := 'SE27-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') ||
               '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.transactions (
    invoice_number, idempotency_key, cashier_id, subtotal, discount,
    total_amount, status, notes, completed_at
  ) values (
    v_invoice, p_idempotency_key, v_user, v_subtotal, p_discount,
    v_total,
    case when p_payment_method = 'cash' then 'completed'::public.transaction_status
         else 'pending_payment'::public.transaction_status end,
    p_notes,
    case when p_payment_method = 'cash' then now() else null end
  ) returning id into v_transaction_id;

  -- Save trusted price/cost snapshots from database, never from client payload.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid;
    v_line_discount := coalesce((v_item->>'discount')::numeric, 0);
    v_line_total := (v_product.selling_price * v_qty) - v_line_discount;

    insert into public.transaction_items (
      transaction_id, product_id, product_name, sku, quantity,
      unit_price, unit_cost, discount, subtotal
    ) values (
      v_transaction_id, v_product.id, v_product.name, v_product.sku, v_qty,
      v_product.selling_price, v_product.purchase_price, v_line_discount, v_line_total
    );
  end loop;

  insert into public.payments (
    transaction_id, payment_method, amount, cash_received, change_amount,
    payment_status, paid_at
  ) values (
    v_transaction_id, p_payment_method, v_total,
    case when p_payment_method = 'cash' then p_cash_received else null end,
    case when p_payment_method = 'cash' then p_cash_received - v_total else 0 end,
    case when p_payment_method = 'cash' then 'paid'::public.payment_status
         else 'pending'::public.payment_status end,
    case when p_payment_method = 'cash' then now() else null end
  ) returning id into v_payment_id;

  if p_payment_method = 'cash' then
    -- Deduct stock only once payment is confirmed.
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      v_qty := (v_item->>'quantity')::integer;
      update public.products set stock = stock - v_qty
      where id = (v_item->>'product_id')::uuid
      returning stock + v_qty into v_before;

      insert into public.stock_movements (
        product_id, transaction_id, user_id, movement_type,
        quantity, stock_before, stock_after, notes
      )
      select p.id, v_transaction_id, v_user, 'out', v_qty,
             v_before, p.stock, 'Penjualan ' || v_invoice
      from public.products p where p.id = (v_item->>'product_id')::uuid;
    end loop;

    insert into public.cash_movements (
      transaction_id, payment_id, user_id, movement_type,
      payment_method, amount, description
    ) values (
      v_transaction_id, v_payment_id, v_user, 'sale', 'cash',
      v_total, 'Penjualan ' || v_invoice
    );
  end if;

  return jsonb_build_object(
    'transaction_id', v_transaction_id,
    'invoice_number', v_invoice,
    'status', case when p_payment_method = 'cash' then 'completed' else 'pending_payment' end,
    'total_amount', v_total,
    'cash_received', p_cash_received,
    'change_amount', case when p_payment_method = 'cash' then p_cash_received - v_total else 0 end
  );
end;
$$;

-- 7. ADMIN VERIFIES QRIS / BANK TRANSFER PAYMENT
create or replace function public.confirm_payment(p_payment_id uuid, p_reference_number text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_transaction public.transactions%rowtype;
  v_item record;
  v_before integer;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang dapat memverifikasi pembayaran'; end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  if v_payment.payment_status = 'paid' then
    return jsonb_build_object('status','already_paid','transaction_id',v_payment.transaction_id);
  end if;
  if v_payment.payment_status <> 'pending' then raise exception 'Status pembayaran bukan pending'; end if;

  select * into v_transaction from public.transactions
  where id = v_payment.transaction_id for update;
  if v_transaction.status <> 'pending_payment' then raise exception 'Transaksi tidak menunggu pembayaran'; end if;

  -- Lock and validate all stock before changing any stock.
  for v_item in
    select product_id, quantity, product_name
    from public.transaction_items
    where transaction_id = v_transaction.id
    order by product_id
  loop
    perform 1 from public.products where id = v_item.product_id for update;
    if not found then raise exception 'Produk % tidak tersedia', v_item.product_name; end if;
    if (select stock from public.products where id = v_item.product_id) < v_item.quantity then
      raise exception 'Stok tidak cukup untuk produk %', v_item.product_name;
    end if;
  end loop;

  update public.payments
  set payment_status = 'paid', paid_at = now(),
      verified_by = auth.uid(),
      reference_number = coalesce(p_reference_number, reference_number)
  where id = p_payment_id;

  update public.transactions
  set status = 'completed', completed_at = now()
  where id = v_transaction.id;

  for v_item in
    select product_id, quantity from public.transaction_items
    where transaction_id = v_transaction.id
  loop
    update public.products set stock = stock - v_item.quantity
    where id = v_item.product_id
    returning stock + v_item.quantity into v_before;

    insert into public.stock_movements (
      product_id, transaction_id, user_id, movement_type,
      quantity, stock_before, stock_after, notes
    )
    select p.id, v_transaction.id, auth.uid(), 'out',
           v_item.quantity, v_before, p.stock,
           'Pembayaran terverifikasi ' || v_transaction.invoice_number
    from public.products p where p.id = v_item.product_id;
  end loop;

  insert into public.cash_movements (
    transaction_id, payment_id, user_id, movement_type,
    payment_method, amount, description
  ) values (
    v_transaction.id, p_payment_id, auth.uid(), 'sale',
    v_payment.payment_method, v_payment.amount,
    'Pembayaran terverifikasi ' || v_transaction.invoice_number
  );

  return jsonb_build_object('status','completed','transaction_id',v_transaction.id);
end;
$$;

-- 8. CANCEL UNPAID TRANSACTION (ADMIN ONLY)
create or replace function public.cancel_unpaid_transaction(p_transaction_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Hanya admin yang dapat membatalkan transaksi'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan pembatalan wajib diisi'; end if;

  update public.transactions
  set status = 'cancelled', cancelled_at = now(), notes = concat_ws(E'\n', notes, 'Pembatalan: ' || p_reason)
  where id = p_transaction_id and status = 'pending_payment';

  if not found then raise exception 'Transaksi tidak ditemukan atau bukan transaksi pending'; end if;

  update public.payments set payment_status = 'failed'
  where transaction_id = p_transaction_id and payment_status = 'pending';

  insert into public.audit_logs(user_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'cancel_unpaid', 'transactions', p_transaction_id,
          jsonb_build_object('reason',p_reason));
end;
$$;

-- 9. ADMIN STOCK ADJUSTMENT
create or replace function public.adjust_stock(
  p_product_id uuid, p_movement public.stock_movement_type,
  p_quantity integer, p_notes text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_before integer;
  v_after integer;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang dapat mengubah stok'; end if;
  if p_quantity <= 0 then raise exception 'Jumlah harus lebih dari nol'; end if;
  if p_movement not in ('in','out','adjustment','return') then raise exception 'Jenis pergerakan tidak valid'; end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then raise exception 'Produk tidak ditemukan'; end if;

  v_before := v_product.stock;
  if p_movement in ('in','return') then
    v_after := v_before + p_quantity;
  elsif p_movement = 'out' then
    v_after := v_before - p_quantity;
  else
    v_after := p_quantity; -- adjustment sets stock to the supplied absolute value
  end if;
  if v_after < 0 then raise exception 'Stok tidak boleh negatif'; end if;

  update public.products set stock = v_after where id = p_product_id;
  insert into public.stock_movements (
    product_id, user_id, movement_type, quantity,
    stock_before, stock_after, notes
  ) values (
    p_product_id, auth.uid(), p_movement, abs(v_after-v_before),
    v_before, v_after, p_notes
  );

  return jsonb_build_object('stock_before',v_before,'stock_after',v_after);
end;
$$;

-- 10. RECORD CENTRAL EXPENSE
create or replace function public.record_expense(
  p_description text, p_category text, p_amount numeric,
  p_expense_date date default current_date, p_notes text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang dapat mencatat pengeluaran'; end if;
  if p_amount <= 0 then raise exception 'Nominal harus lebih dari nol'; end if;

  insert into public.expense_records(description, category, amount, user_id, expense_date, notes)
  values (p_description, p_category, p_amount, auth.uid(), p_expense_date, p_notes)
  returning id into v_id;

  insert into public.cash_movements (
    user_id, movement_type, amount, description
  ) values (auth.uid(), 'expense', p_amount, p_description);

  return v_id;
end;
$$;

-- 11. ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;
alter table public.payments enable row level security;
alter table public.stock_movements enable row level security;
alter table public.cash_movements enable row level security;
alter table public.expense_records enable row level security;
alter table public.audit_logs enable row level security;
alter table public.store_settings enable row level security;

-- Profiles: users can read own profile; admin can read/update all.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
using (public.is_admin()) with check (public.is_admin());

-- No client insert/delete on profiles; provisioning trigger creates cashier profiles.
-- Admins manage categories and products.
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to authenticated
using (public.is_active_user());
drop policy if exists categories_admin_all on public.categories;
create policy categories_admin_all on public.categories for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists products_read on public.products;
create policy products_read on public.products for select to authenticated
using (public.is_active_user());
drop policy if exists products_admin_all on public.products;
create policy products_admin_all on public.products for all to authenticated
using (public.is_admin()) with check (public.is_admin());

-- Transactions: cashier sees own; admin sees all. No direct client writes.
drop policy if exists transactions_read on public.transactions;
create policy transactions_read on public.transactions for select to authenticated
using (public.is_active_user() and (cashier_id = (select auth.uid()) or public.is_admin()));

drop policy if exists items_read on public.transaction_items;
create policy items_read on public.transaction_items for select to authenticated
using (exists (
  select 1 from public.transactions t
  where t.id = transaction_id
    and (t.cashier_id = (select auth.uid()) or public.is_admin())
));

drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated
using (exists (
  select 1 from public.transactions t
  where t.id = transaction_id
    and (t.cashier_id = (select auth.uid()) or public.is_admin())
));

drop policy if exists stock_movements_admin_read on public.stock_movements;
create policy stock_movements_admin_read on public.stock_movements for select to authenticated
using (public.is_admin());

drop policy if exists cash_movements_admin_read on public.cash_movements;
create policy cash_movements_admin_read on public.cash_movements for select to authenticated
using (public.is_admin());

drop policy if exists expenses_admin_all on public.expense_records;
create policy expenses_admin_all on public.expense_records for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select to authenticated
using (public.is_admin());

drop policy if exists settings_read on public.store_settings;
create policy settings_read on public.store_settings for select to authenticated
using (public.is_active_user());

drop policy if exists settings_admin_update on public.store_settings;
create policy settings_admin_update on public.store_settings for update to authenticated
using (public.is_admin()) with check (public.is_admin());

-- 12. PRIVILEGES: RPCs are the only transaction write path.
revoke all on function public.create_sale(jsonb, public.payment_method, numeric, numeric, text, uuid) from public;
grant execute on function public.create_sale(jsonb, public.payment_method, numeric, numeric, text, uuid) to authenticated;

revoke all on function public.confirm_payment(uuid, text) from public;
grant execute on function public.confirm_payment(uuid, text) to authenticated;

revoke all on function public.cancel_unpaid_transaction(uuid, text) from public;
grant execute on function public.cancel_unpaid_transaction(uuid, text) to authenticated;

revoke all on function public.adjust_stock(uuid, public.stock_movement_type, integer, text) from public;
grant execute on function public.adjust_stock(uuid, public.stock_movement_type, integer, text) to authenticated;

revoke all on function public.record_expense(text, text, numeric, date, text) from public;
grant execute on function public.record_expense(text, text, numeric, date, text) to authenticated;

commit;

-- 13. BOOTSTRAP FIRST ADMIN
-- 1) Create the first user through Supabase Auth (Dashboard > Authentication > Users).
-- 2) Replace the email below with that user's actual email, then run separately:
--
-- update public.profiles p
-- set role = 'admin', is_active = true
-- from auth.users u
-- where p.id = u.id and u.email = 'ADMIN_EMAIL_ANDA';
--
-- Never allow public signup to choose its own role. Create additional cashier
-- accounts through Supabase Auth, then their profiles default to cashier.
--
-- IMPORTANT PRODUCTION NOTES:
-- * Configure Supabase Auth email/password and disable public signup after provisioning users.
-- * Do not expose the service_role key in the React app.
-- * This migration treats QRIS/bank transfer as manually verified by an admin.
-- * For production, add a payment-provider webhook if automatic QRIS confirmation is required.
-- * Cancelled paid transactions/refunds need a separate audited refund workflow; do not edit/delete rows.
