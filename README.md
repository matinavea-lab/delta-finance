# Delta Finance

<img src="icons/logo.svg" width="96" alt="Ícono de Delta Finance">

Parte de las apps de matinavea-lab, nombradas por tipos de porfiroclasto. El símbolo es un porfiroclasto tipo delta: como la letra Δ, representa el cambio, en este caso cuánto entra y cuánto sale.

Paleta: Charcoal Blue #202833 y Pearl #EAE0C8, con modo oscuro y claro.

App web instalable (PWA) para controlar gastos de forma simple. **Prototipo**: los datos se guardan solo en el teléfono.

- **Inicio**: disponible del mes según tu sueldo y día de pago, cuánto puedes gastar al día, límites diario/semanal/mensual, gasto por día y por categoría.
- **Movimientos**: lista por día con buscador; editar o borrar con opción de deshacer.
- **Pareja**: gastos en conjunto con porcentaje propio, quién pagó, saldo entre ambos y "marcar como saldado".
- **Ajustes**: sueldo, día de pago, límites, avisos, categorías con color, gastos fijos que se registran solos cada mes, respaldo.

## Registro automático

- **Pegar notificación o correo**: Delta lee el monto, el comercio, la fecha y si es gasto o abono, aunque pegues varios movimientos juntos. Clasifica por comercio y aprende de tus correcciones.
- **Apple Pay con Atajos**: una automatización de *Transacción* copia `Delta: $[Importe] en [Comerciante]` al portapapeles; al abrir Delta se pega con un toque.
- **Enlace**: `?monto=12990&comercio=Lider` o `?texto=...` registra el movimiento al abrir la página.
- **Avisos** al llegar al 80 % y al 100 % de cada límite.

## Próximo

Cuentas con sincronización (para registrar sin pegar y compartir con tu pareja en tiempo real) y reporte semanal por correo.
