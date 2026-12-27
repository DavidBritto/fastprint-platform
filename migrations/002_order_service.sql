alter table orders add column if not exists service text not null default 'calcos';

update orders set service = 'impresion_3d' where lane = 'impresion_3d';
update orders set service = 'vinilos' where code = 'CAL-1105';
update orders set service = 'calcos' where lane = 'calcomanias' and code <> 'CAL-1105';
