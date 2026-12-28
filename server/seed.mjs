export function buildSeedData() {
  return {
    tripMeta: {
      title: 'Wyjazd ze znajomymi',
      location: '',
      start_date: '',
      end_date: '',
      description: '',
      accent_label: 'WYPAD',
    },
    participants: [],
    expenses: [],
    settlementMarks: [],
    notes: [],
    customTables: [],
    scheduleItems: [],
    polls: [],
    packingItems: [],
    activity: [],
  };
}
