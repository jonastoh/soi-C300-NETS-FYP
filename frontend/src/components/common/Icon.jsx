const paths = {
  analytics: 'M3 3v18h18M8 16v-4m5 4V8m5 8V5',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
  bot: 'M12 7V3m-2 0h4M5 10h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm3 4v2m8-2v2',
  check: 'm9 12 2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  close: 'm6 6 12 12M6 18 18 6',
  download: 'M12 3v12m-4-4 4 4 4-4M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  file: 'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Zm0 0v7h7m-12 4h8m-8 3h5',
  filter: 'M4 7h16M7 12h10m-7 5h4',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-12-2a3 3 0 1 1 4 3c-.7.3-1 .7-1 1m0 3h.01',
  home: 'm3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm6 11v-7h6v7',
  lock: 'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a4 4 0 1 1 8 0v3m-4 5v2',
  menu: 'M4 6h16M4 12h16M4 18h16',
  payments: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 5h20M6 15h4',
  profile: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2m11-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  settlement: 'M3 9h18M3 20h18M5 9v8m5-8v8m4-8v8m5-8v8M3 6l9-3 9 3',
  settings: 'M10 3h4l.5 2.2 1.5.9 2.2-.7 2 3.4-1.7 1.5v1.8l1.7 1.5-2 3.4-2.2-.7-1.5.9L14 20h-4l-.5-2.3-1.5-.9-2.2.7-2-3.4 1.7-1.5v-1.8L3.8 9.3l2-3.4 2.2.7 1.5-.9L10 3Zm5 8.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  shortcut: 'M7 17 17 7M7 7h10v10',
  sparkles: 'M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Zm6 12 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z',
  store: 'M4 10v10h16V10M3 10l2-6h14l2 6M3 10c0 2.4 3 3.3 4.5 1.5 1.2 1.6 3.3 1.6 4.5 0 1.2 1.6 3.3 1.6 4.5 0C18 13.3 21 12.4 21 10M10 20v-5h4v5',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  transactions: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  upload: 'M12 16V4m-4 4 4-4 4 4M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
}

export default function Icon({ name, size = 20 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
