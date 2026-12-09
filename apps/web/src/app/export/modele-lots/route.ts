import { relayer } from '../proxy-fichier';

export function GET() {
  return relayer('/import/modele-lots.xlsx');
}
