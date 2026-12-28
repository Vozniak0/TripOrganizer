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
    rows: [
      { id: 'row_1', item: 'Kawa + herbata', qty: 2, cost: 48, owner: '', status: 'Do kupienia', packed: false },
      { id: 'row_2', item: 'Woda i napoje', qty: 6, cost: 65, owner: '', status: 'Do kupienia', packed: false },
    ],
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
    rows: [
      { id: 'car_1', car: 'Auto #1', driver: '', seats: 4, passengers: '', date: '', status: 'Planowane' },
    ],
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
    rows: [
      { id: 'room_1', room: 'Sypialnia 1', beds: 2, who: '', balcony: false, status: 'Propozycja' },
    ],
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
    rows: [
      { id: 'b_1', item: 'Nocleg', est: 1800, actual: 0, owner: '', paid: false },
      { id: 'b_2', item: 'Jedzenie', est: 600, actual: 0, owner: '', paid: false },
    ],
  },
];
