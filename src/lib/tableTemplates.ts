import type { TableColumn, TableRowData } from '../types';

export interface TableTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  columns: TableColumn[];
  rows: TableRowData[];
}

export const TABLE_TEMPLATES: TableTemplate[] = [
  {
    id: 'blank',
    name: 'Pusta tabela',
    description: 'Zacznij od zera i dopasuj własne kolumny',
    icon: 'table',
    columns: [
      { id: 'name', label: 'Nazwa', type: 'text' },
      { id: 'owner', label: 'Osoba', type: 'person' },
      { id: 'status', label: 'Status', type: 'status', options: ['Do zrobienia', 'W trakcie', 'Gotowe'] },
      { id: 'done', label: 'OK', type: 'checkbox' },
    ],
    rows: [],
  },
  {
    id: 'shopping',
    name: 'Zakupy na wyjazd',
    description: 'Lista produktów, ilości, szacowane koszty i status',
    icon: 'shopping',
    columns: [
      { id: 'item', label: 'Produkt', type: 'text' },
      { id: 'qty', label: 'Ilość', type: 'number' },
      { id: 'cost', label: 'Szac. koszt', type: 'currency' },
      { id: 'owner', label: 'Kto kupuje', type: 'person' },
      { id: 'status', label: 'Status', type: 'status', options: ['Do kupienia', 'W koszyku', 'Kupione'] },
      { id: 'packed', label: 'Spakowane', type: 'checkbox' },
    ],
    rows: [],
  },
  {
    id: 'cars',
    name: 'Samochody i miejsca',
    description: 'Podział kierowców, pasażerów i wolnych miejsc',
    icon: 'car',
    columns: [
      { id: 'car', label: 'Auto', type: 'text' },
      { id: 'driver', label: 'Kierowca', type: 'person' },
      { id: 'seats', label: 'Wolne miejsca', type: 'number' },
      { id: 'passengers', label: 'Pasażerowie', type: 'text' },
      { id: 'date', label: 'Wyjazd', type: 'date' },
      { id: 'status', label: 'Status', type: 'status', options: ['Planowane', 'Komplet', 'W trasie'] },
    ],
    rows: [],
  },
  {
    id: 'rooms',
    name: 'Podział pokoi',
    description: 'Rozkład łóżek, kto gdzie śpi i dodatkowe uwagi',
    icon: 'bed',
    columns: [
      { id: 'room', label: 'Pokój', type: 'text' },
      { id: 'beds', label: 'Łóżka', type: 'number' },
      { id: 'who', label: 'Kto śpi', type: 'text' },
      { id: 'balcony', label: 'Balkon', type: 'checkbox' },
      { id: 'status', label: 'Potwierdzenie', type: 'status', options: ['Propozycja', 'Zaklepane'] },
    ],
    rows: [],
  },
  {
    id: 'budget',
    name: 'Planowany budżet',
    description: 'Porównanie planu i realnych kosztów atrakcji',
    icon: 'wallet',
    columns: [
      { id: 'item', label: 'Pozycja', type: 'text' },
      { id: 'est', label: 'Szacunek', type: 'currency' },
      { id: 'actual', label: 'Realnie', type: 'currency' },
      { id: 'owner', label: 'Ogarnia', type: 'person' },
      { id: 'paid', label: 'Opłacone', type: 'checkbox' },
    ],
    rows: [],
  },
];
