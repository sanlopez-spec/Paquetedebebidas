// Los dos locales: datos para la home (mosaico Locales) y para /locales.
// Horarios, excepciones (feriados) y links de PedidosYa se cambian acá. Las funciones que los leen están en ./horarios.ts.
import type { Horario, Semana } from './horarios';

export type LocalId = 'barracas' | 'flores';

export type Local = {
  id: LocalId;
  nombre: 'Barracas' | 'Flores';
  infoSide: 'left' | 'right';
  nameWhite: string;
  nameGold: string;
  rating: number;      // puntaje de Google
  reviews: number;     // cantidad de opiniones en Google
  reviewsUrl: string;
  address: string;
  mapsUrl: string;
  embedUrl: string;
  // de domingo (0) a sábado (6): [abre, cierra] en horas (10.5 = 10:30) o null si ese día está cerrado
  horarios: Semana;
  // por fecha AAAA-MM-DD, pisa el horario de ese día (null = cerrado). Ejemplo: { '2026-12-25': null, '2026-12-24': [10, 20] }
  excepciones: Record<string, Horario>;
  // link del local en PedidosYa; vacío = el botón no se muestra
  pedidosYa: string;
  contacts: { label: string; href: string }[];
  photos: string[];
  banner: string;
  review: { author: string; initials: string; text: string };
};

export const LOCALES: Record<LocalId, Local> = {
  barracas: {
    id:         'barracas',
    nombre:     'Barracas',
    infoSide:   'left',
    nameWhite:  'Local ',
    nameGold:   'Barracas.',
    rating:     4.7,   // Google, al 19/12/2026
    reviews:    298,
    reviewsUrl: 'https://share.google/ntjR00CQERzW4tjtv',
    address:    'Av. Martín García 695, CABA',
    mapsUrl:    'https://www.google.com/maps/search/?api=1&query=Av.+Martin+Garcia+695+CABA',
    embedUrl:   'https://www.google.com/maps?q=Av+Martin+Garcia+695+CABA&output=embed',
    horarios:   [[11, 20], [10, 22], [10, 22], [10, 22], [10, 22], [10, 22], [10, 22]],
    // Fiestas 2026: 24 y 31 de diciembre de 10 a 19; 25 de diciembre y 1 de enero, cerrado
    excepciones: { '2026-12-24': [10, 19], '2026-12-25': null, '2026-12-31': [10, 19], '2027-01-01': null },
    pedidosYa:  '',
    contacts: [
      { label: '011 4307-0938',       href: 'tel:+541143070938'  },
      { label: '+54 9 11 2883-3566',  href: 'tel:+5491128833566' },
    ],
    photos: [1,2,3,4,5,6].map(n => `/local-barracas-${n}.jpg`),
    banner: '/local-barracas-banner.jpg',
    review: {
      author:   'Matías De Santis',
      initials: 'MD',
      text: 'He comprado varias veces bebidas de distintos tipos (whiskies, licores, brandy y vermú). La atención es muy buena y hay mucha variedad que van cambiando/rotando de forma permanente. Es ideal para ir a buscar aquellas botellas que ya sabemos que nos gustan, así como para "explorar" un poco y dejarse recomendar por los chicos que atienden. ¡Recomendable!',
    },
  },
  flores: {
    id:         'flores',
    nombre:     'Flores',
    infoSide:   'left',
    nameWhite:  'Local ',
    nameGold:   'Flores.',
    rating:     4.8,   // Google, al 19/12/2026
    reviews:    39,
    reviewsUrl: 'https://share.google/NvQmLb84ll3PoiAX2',
    address:    'Av. Carabobo 338, CABA',
    mapsUrl:    'https://www.google.com/maps/search/?api=1&query=Av.+Carabobo+338+CABA',
    embedUrl:   'https://www.google.com/maps?q=Av+Carabobo+338+CABA&output=embed',
    horarios:   [null, [12, 21], [12, 22], [12, 22], [12, 22], [12, 22], [10, 22]],
    // Fiestas 2026: 24 y 31 de diciembre de 10 a 19; 25 de diciembre y 1 de enero, cerrado
    excepciones: { '2026-12-24': [10, 19], '2026-12-25': null, '2026-12-31': [10, 19], '2027-01-01': null },
    pedidosYa:  '',
    contacts: [
      { label: '011 15-3685-5540',    href: 'tel:+5491136855540' },
    ],
    photos: [1,2,3,4,5,6].map(n => `/local-flores-${n}.jpg`),
    banner: '/local-flores-banner.jpg',
    review: {
      author:   'Juan Manuel Chidini',
      initials: 'JC',
      text: 'Fui a comprar un regalo para un cumpleaños y me supieron asesorar de manera excelente sobre cada uno de los vinos, el muchacho se tomó su tiempo para explicar de manera clara las diferencias entre cada uno. Impecable atención al cliente.',
    },
  },
};

// en el orden en que se muestran
export const LISTA_LOCALES: Local[] = [LOCALES.barracas, LOCALES.flores];
