/*
  workshops.js - the three workshops with their dates, written as data.
  js/story/workshops-section.js turns this list into the rows in the workshops section
  and fills the date menu of the booking form. Every workshop has room for six people;
  "spotsLeft" is how many places are still free on that date.
*/

export const maxSpots = 6;

export const workshops = [
  {
    id: 'first-time',
    title: 'First time on the wheel',
    text: 'For people who have never touched clay, or not since primary school. You centre, open and pull, and go home with two or three pots of your own.',
    duration: '3 hours',
    price: 85,
    level: 'No experience',
    sessions: [
      { date: '2026-12-12', label: 'Sat 12 Dec', time: '10:00–13:00', spotsLeft: 2 },
      { date: '2027-01-09', label: 'Sat 9 Jan', time: '10:00–13:00', spotsLeft: 5 },
      { date: '2027-01-30', label: 'Sat 30 Jan', time: '10:00–13:00', spotsLeft: 6 }
    ]
  },
  {
    id: 'bowls-and-cups',
    title: 'Two evenings: bowls & cups',
    text: 'Evening one, you throw. Evening two, a week later, you trim the feet and add handles if you want them. For people who have done a first workshop.',
    duration: '2 × 3 hours',
    price: 165,
    level: 'Some experience',
    sessions: [
      { date: '2027-01-13', label: 'Wed 13 + 20 Jan', time: '19:00–22:00', spotsLeft: 4 },
      { date: '2027-02-10', label: 'Wed 10 + 17 Feb', time: '19:00–22:00', spotsLeft: 6 }
    ]
  },
  {
    id: 'glaze-day',
    title: 'Glaze day',
    text: 'A day in the back room. Mixing, test tiles, dipping and pouring, and why Shino never looks the same twice. Bring your own bisque pots or use ours.',
    duration: '5 hours',
    price: 120,
    level: 'Everyone',
    sessions: [
      { date: '2026-12-19', label: 'Sat 19 Dec', time: '11:00–16:00', spotsLeft: 0 },
      { date: '2027-02-20', label: 'Sat 20 Feb', time: '11:00–16:00', spotsLeft: 3 }
    ]
  }
];
