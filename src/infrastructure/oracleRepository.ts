import { IGameRepository, GameRecord } from '../domain/interfaces/iGameRepository.ts';

const API_LINK =
  'https://gfda41abec40a4d-f7hkz0kh2e11jang.adb.eu-madrid-1.oraclecloudapps.com/ords/admin/chess';

interface OracleGameRow {
  game_id: number;
  white_player: string;
  black_player: string;
  white_elo: number | null;
  black_elo: number | null;
  played_date: string | null;
  event?: string | null;
  pgn: string;
}

interface OrdsFeedResponse<T> {
  items: T[];
  hasMore: boolean;
}

export class OracleGameRepository implements IGameRepository {
  private mapRowToRecord(row: OracleGameRow): GameRecord {
    return {
      id: String(row.game_id),
      white: row.white_player || 'Unknown',
      black: row.black_player || 'Unknown',
      whiteElo: row.white_elo != null ? String(row.white_elo) : 'N/A',
      blackElo: row.black_elo != null ? String(row.black_elo) : 'N/A',
      date: row.played_date || 'Unknown',
      pgn: sanitizePgn(row.pgn ?? ''),
    };
  }

  async searchGames(query: string): Promise<GameRecord[]> {
    const trimmed = query.trim();
    const url = trimmed
      ? `${API_LINK}/games?search=${encodeURIComponent(trimmed)}`
      : `${API_LINK}/games`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to search games (${response.status})`);
    }

    const data: OrdsFeedResponse<OracleGameRow> = await response.json();
    return data.items.map((row) => this.mapRowToRecord(row));
  }

  async getRandomGame(): Promise<GameRecord> {
    const response = await fetch(`${API_LINK}/games/random`);
    if (!response.ok) {
      throw new Error(`Failed to load random game (${response.status})`);
    }

    const row: OracleGameRow = await response.json();
    return this.mapRowToRecord(row);
  }
  async getGameById(id: string): Promise<GameRecord> {
    const response = await fetch(`${API_LINK}/games/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error(`Failed to load game ${id} (${response.status})`);
    }

    const row: OracleGameRow = await response.json();
    return this.mapRowToRecord(row);
  }
}

export const oracleGameRepo = new OracleGameRepository();
export const lichessRepo = oracleGameRepo;


function sanitizePgn(rawPgn: string): string {
  if (typeof rawPgn !== 'string') return '';

  const lines = rawPgn.replace(/\r\n/g, '\n').split('\n');
  const headers: string[] = [];
  const moveLines: string[] = [];
  let inMoves = false;

  for (const line of lines) {
    if (!inMoves && /^\s*\[.*\]\s*$/.test(line)) {
      headers.push(line.trim());
    } else if (line.trim() !== '' || inMoves) {
      inMoves = true;
      moveLines.push(line);
    }
  }

  let moves = moveLines
    .map((line) => line.replace(/;.*$/, ''))
    .join(' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\{[^}]*$/g, ' ')
    .replace(/\$\d+/g, ' ');

  let prev = '';
  while (moves !== prev) {
    prev = moves;
    moves = moves.replace(/\([^()]*\)/g, ' ');
  }

  moves = moves
    .replace(/\b0-0-0\b/g, 'O-O-O')
    .replace(/\b0-0\b/g, 'O-O')
    .replace(/[!?]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return headers.length > 0 ? `${headers.join('\n')}\n\n${moves}` : moves;
}