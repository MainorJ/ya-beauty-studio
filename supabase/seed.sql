insert into salon(id,name,description,phone,address,instagram,map_url) values
('11111111-1111-4111-8111-111111111111','YA Beauty Studio','Un espacio dedicado a resaltar tu belleza natural mediante servicios personalizados de pestañas y cuidado de labios.','50689610060','Barrio Costa Rica, 250 sur de las oficinas del ICE, Matina, Batán, Limón','https://www.instagram.com/ya.beauty.studio/','https://www.google.com/maps/search/?api=1&query=Barrio+Costa+Rica+250+sur+ICE+Matina+Batan+Limon');
insert into salon_settings(salon_id) values('11111111-1111-4111-8111-111111111111');
insert into staff(id,salon_id,name) values('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Yacjzeel Zamora Avila');
insert into service_category(id,salon_id,name) values
('33333333-3333-4333-8333-333333333331','11111111-1111-4111-8111-111111111111','Pestañas'),
('33333333-3333-4333-8333-333333333332','11111111-1111-4111-8111-111111111111','Retoques'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','Labios');
insert into business_hours(staff_id,weekday,opens,closes)
select '22222222-2222-4222-8222-222222222222',d,case when d in (0,6) then '10:00'::time else '18:00'::time end,case when d in (0,6) then '19:00'::time else '22:00'::time end from generate_series(0,6) d;
-- Names, prices and durations transcribed from the public Setmore catalog.
-- Categories and short descriptions are editorial organization, not additional salon claims.
insert into service(id,salon_id,category_id,name,description,price,duration_minutes,image_url) values
('44444444-4444-4444-8444-444444444401','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Técnica Clásica','Extensiones de pestañas con técnica clásica.',13000,180,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444402','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Técnica Híbrida','Extensiones de pestañas con técnica híbrida.',14000,180,'/images/trabajo-3.webp'),
('44444444-4444-4444-8444-444444444403','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Técnica Volumen Medio','Extensiones de pestañas con volumen medio.',15000,180,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444404','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Técnica Mega Volumen','Extensiones de pestañas con mega volumen.',18000,180,'/images/trabajo-3.webp'),
('44444444-4444-4444-8444-444444444405','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Lifting de Pestañas','Servicio de lifting de pestañas.',8000,60,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444406','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','Hydra Lips 💋 Sesión','Sesión de cuidado de labios Hydra Lips.',12000,40,'/images/trabajo-2.webp'),
('44444444-4444-4444-8444-444444444407','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333332','Retoque técnica clásica','Retoque de extensiones de técnica clásica.',9000,120,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444408','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333332','Retoque Técnica Híbrida','Retoque de extensiones de técnica híbrida.',10000,120,'/images/trabajo-3.webp'),
('44444444-4444-4444-8444-444444444409','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333332','Retoque Volumen Medio','Retoque de extensiones de volumen medio.',11000,120,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444410','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333332','Retoque Mega Volumen','Retoque de extensiones de mega volumen.',14000,120,'/images/trabajo-3.webp'),
('44444444-4444-4444-8444-444444444411','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Retiro de extensiones de Pestañas','Retiro de extensiones de pestañas.',5000,40,'/images/trabajo-1.webp'),
('44444444-4444-4444-8444-444444444412','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333331','Pestañas de Punto o Grupo + Regalía Henna de Labios','Pestañas de punto o grupo con regalía de henna de labios.',5000,20,'/images/trabajo-3.webp');
insert into portfolio_image(salon_id,service_id,category_id,url,title,description,featured,consent_confirmed) values
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444401','33333333-3333-4333-8333-333333333331','/images/trabajo-1.webp','Una mirada que enamora','Referencia del portafolio público de Setmore.',true,false),
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444406','33333333-3333-4333-8333-333333333333','/images/trabajo-2.webp','El cuidado está en los detalles','Referencia del portafolio público de Setmore.',true,false),
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444402','33333333-3333-4333-8333-333333333331','/images/trabajo-3.webp','Tu momento de belleza','Referencia del portafolio público de Setmore.',true,false),
('11111111-1111-4111-8111-111111111111',null,'33333333-3333-4333-8333-333333333331','/images/trabajo-4.webp','Belleza que resalta tu esencia','Referencia del portafolio público de Setmore.',false,false),
('11111111-1111-4111-8111-111111111111',null,'33333333-3333-4333-8333-333333333331','/images/trabajo-5.webp','Hecho con dedicación','Referencia del portafolio público de Setmore.',false,false);
