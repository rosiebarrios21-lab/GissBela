-- Fotos de productos: el navegador las optimiza a 300 KB como maximo antes de
-- subirlas (src/features/productos/optimizarFoto.ts). El bucket rechaza lo que
-- pase de ese tamano. Las fotos ya guardadas no se modifican.
update storage.buckets
set file_size_limit = 307200 -- 300 KB
where id = 'productos';
