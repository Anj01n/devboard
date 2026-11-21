import { useOutletContext } from 'react-router';
import type { BoardDetail } from '../../api/types';

/** The board loaded by BoardPage, for the routes nested under it. */
export const useBoard = (): BoardDetail => useOutletContext<BoardDetail>();
