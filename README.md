# Phinance

<img src="icons/logo.svg" width="96" alt="Ícono de Phinance">

Parte de las apps de matinavea-lab, nombradas por tipos de porfiroclasto. El símbolo es un porfiroclasto tipo delta: como la letra Δ, representa el cambio, en este caso cuánto entra y cuánto sale.

Paleta: Charcoal Blue #202833 y Pearl #EAE0C8, con modo oscuro y claro.

App web instalable (PWA) para controlar gastos de forma simple. Los datos se guardan en el teléfono y, con cuenta, también en la nube.

- **Inicio**: disponible del mes según tu sueldo y día de pago, cuánto puedes gastar al día, límites diario/semanal/mensual, gasto por día y por categoría.
- **Presupuestos**: un monto mensual por categoría (supermercado, ocio, transporte…) con lo que queda disponible en cada una, avisos al 80 % y 100 %, y un análisis del mes con proyección al cierre, dónde gastas más, comparación con tu promedio y sugerencias para ajustar cada presupuesto (aplicables con un toque).
- **Movimientos**: lista por día con buscador; editar o borrar con opción de deshacer. Incluye tu parte de los gastos de grupos.
- **Bienvenida**: primero crear cuenta o entrar (o seguir sin cuenta); después sueldo, día de pago y límite. Si la cuenta ya tenía datos, no se repite.
- **Compartidos**: grupos (pareja, casa/roomies, familia, viaje, amigos) sincronizados entre teléfonos. El creador nombra a los integrantes y comparte un link o código; quien se une elige su nombre de la lista. cada gasto se divide en partes iguales, por porcentaje o por montos específicos; Phinance calcula quién le debe a quién y propone cómo quedar a mano. Tu parte de cada gasto se suma a tus movimientos.
- **Negocio**: asistente de inicio (nombre, rubro, productos o servicios con precio, costos habituales, meta mensual y si la plata va separada o junto a la tuya). Venta rápida con un toque, costos, ganancia del mes, ticket promedio, lo más vendido y retiros hacia tus finanzas personales.
- **Cuenta**: correo y contraseña. Respaldo en la nube y sincronización entre teléfonos que une los datos sin perder movimientos.
- **Ajustes**: sueldo, día de pago, límites, avisos, categorías con color, gastos fijos (también compartidos en un grupo), tema y respaldo en archivo.

## Tus datos están a salvo en cada actualización

- Los datos viven en el teléfono (`localStorage`, clave `delta-finance-v1`) y, si tienes cuenta, también en la nube.
- Las actualizaciones solo agregan campos (`DATA_VERSION`); antes de migrar se guarda una copia del formato anterior y nada se reinicia.
- Si un dato no se puede leer, se guarda aparte en vez de borrarse.

## Servidor

Supabase (Postgres con reglas de seguridad por fila). El esquema está en [`supabase/schema.sql`](supabase/schema.sql) y la conexión en `config.js`.

## Registro automático

- **Pegar notificación o correo**: Phinance lee el monto, el comercio, la fecha y si es gasto o abono, aunque pegues varios movimientos juntos. Clasifica por comercio y aprende de tus correcciones.
- **Apple Pay con Atajos**: una automatización de *Transacción* copia `Phinance: $[Importe] en [Comerciante]` al portapapeles; al abrir Phinance se pega con un toque.
- **Enlace**: `?monto=12990&comercio=Lider` o `?texto=...` registra el movimiento al abrir la página.
- **Avisos** al llegar al 80 % y al 100 % de cada límite.

## Próximo

Reporte semanal por correo y registro de gastos de Apple Pay directo a la cuenta, sin pegar.
