-- Contacto público de YA Beauty Studio: +506 8961 0060.
-- Alternativa a editar el teléfono desde el panel de la anfitriona.
-- No requiere publicar código. No modifica teléfonos de clientas ni citas.
begin;
do $$
begin
  update public.salon
  set phone='50689610060'
  where id='11111111-1111-4111-8111-111111111111'::uuid;
  if not found then
    raise exception 'No se encontró la configuración de YA Beauty Studio. Actualiza el teléfono desde el panel de la anfitriona.';
  end if;
end $$;
select name,phone from public.salon where id='11111111-1111-4111-8111-111111111111'::uuid;
commit;
