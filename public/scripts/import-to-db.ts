import fs from 'node:fs'

const ORDS_GAMES_URL =  'https://gfda41abec40a4d-f7hkz0kh2e11jang.adb.eu-madrid-1.oraclecloudapps.com/ords/admin/chess/games';
//const PGN_PATH = '../data/lichess_db_broadcast_2026-11.pgn';

interface Row {
  whitePlayer: string | null;
  blackPlayer: string | null;
  whiteElo: number | null;
  blackElo: number | null;
  round: string | null;
  event: string | null;
  playedDate: string | null;
  pgn: string;
}


function extractGames(rawFile: string) {
  const chunks = rawFile
    .replace(/\r\n/g, '\n')
    .split(/\n(?=\[Event\s+")/)
    .map((g) => g.trim())
    .filter(Boolean);
  const games: Row[] = [];

  for (const pgn of chunks) {
    const getTag = (tag: string): string | null => {
      const match = pgn.match(new RegExp(`^\\[${tag}\\s+"(.*)"\\]$`, 'm'));
      return match ? match[1] : null;
    };
    const parseElo = (val: string | null): number | null => {
      const num = Number(val);
      return Number.isFinite(num) && num > 0 ? num : null;
    };

    const whitePlayer = getTag('White');
    const blackPlayer = getTag('Black');
    if (!whitePlayer || !blackPlayer) continue;

    games.push({
      whitePlayer,
      blackPlayer,
      whiteElo: parseElo(getTag('WhiteElo')),
      blackElo: parseElo(getTag('BlackElo')),
      event: getTag('Event'),
      playedDate: getTag('Date'),
      round: getTag('Round'),
      pgn,
    });
  }
  return games;
}

async function importToDb() {
  const raw = fs.readFileSync(PGN_PATH, 'utf-8');
  const allGames = extractGames(raw);

  let inserted = 0;
  for (const game of allGames) {
    const res = await fetch(ORDS_GAMES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(game),
    });
    if (!res.ok) {
      console.error(
        `Failed (${res.status}) on ${game.whitePlayer} vs ${game.blackPlayer}`,
      );
      continue;
    }
    inserted++;
  }
  console.log('Inserted ${inserted} games into Oracle DB.');
}

importToDb();