# Mockups de referencia

Guía visual para las rondas de la app del club (src/club/). Cada archivo es un HTML autónomo: se abre en el navegador.

- Son una referencia, no código para copiar. Se implementan con los componentes reales de la app (SelectorFlechas, MontoGrande, useDinero, etc.) y respetando las reglas del prompt de cada ronda.
- Si el prompt y el mockup difieren, manda el prompt.

Archivos:
- `mockup-valor-orden.html`: sección Valor con el valor arriba, barras horizontales compactas y línea del plan.
- `mockup-selector-flechas.html`: selector de flechas (texto a la izquierda, dos botones ‹ › a la derecha).
- `mockup-admin-cuenta-corriente.html`: Panel Admin, ficha de la cava: tarjeta azul a todo el ancho con flechas y la cuenta del mes en pesos (Presupuesto · Saldo · Para comprar · Comprado · Pasa a / Queda), Cuotas en la cabecera de Socios y Configuración en la columna derecha.
- `mockup-mail-vino-escaso.html`: mail a los socios cuando la cava recibe un vino con 4,7 o más en Vivino (versión con dos etiquetas y 3 botellas). Usa el mismo marco que los mails de la juntada.
- `landing-v2/`: la landing de /club (versión 2), la que se aprobó: `index.html` con HTML, CSS y JS en un solo archivo, más sus imágenes, capturas, videos y tipografías. En la maqueta las pantallas de la app son HTML armado a mano; en el sitio van las capturas de `pantallas/`. La implementación está en `src/club/Club.tsx` y `src/club/landing.css`, y los archivos que usa el sitio, en `public/club/landing/`.
