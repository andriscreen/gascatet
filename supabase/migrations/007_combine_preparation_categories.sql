alter type public.activity_category
  rename value 'APD' to 'Penyiapan & Packing';

update public.activities
   set category = 'Penyiapan & Packing'
 where category::text in ('ATK', 'Consumables');

update public.activity_presets
   set category = 'Penyiapan & Packing'
 where category::text in ('ATK', 'Consumables');

alter table public.activities
  add constraint activities_category_current_values
  check (category::text in (
    'Penerimaan Barang',
    'Penyiapan & Packing',
    'Distribusi',
    'Stock Opname',
    'Lainnya'
  ));

alter table public.activity_presets
  add constraint presets_category_current_values
  check (category::text in (
    'Penerimaan Barang',
    'Penyiapan & Packing',
    'Distribusi',
    'Stock Opname',
    'Lainnya'
  ));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.activity_presets (user_id, title, category, default_area, default_unit, icon, sort_order)
  values
    (new.id, 'Penyiapan & Packing APD', 'Penyiapan & Packing', 'Line Produksi', 'paket', 'ShieldCheck', 1),
    (new.id, 'Penyiapan & Packing ATK', 'Penyiapan & Packing', 'Office & Produksi', 'set', 'PenTool', 2),
    (new.id, 'Penerimaan Barang Kedatangan', 'Penerimaan Barang', 'Gudang', 'box', 'Truck', 3),
    (new.id, 'Distribusi ke Area Produksi', 'Distribusi', 'Line Produksi', 'box', 'Send', 4),
    (new.id, 'Cek Stok / Stock Opname', 'Stock Opname', 'Gudang', 'item', 'ClipboardCheck', 5);

  return new;
end;
$$;

notify pgrst, 'reload schema';
